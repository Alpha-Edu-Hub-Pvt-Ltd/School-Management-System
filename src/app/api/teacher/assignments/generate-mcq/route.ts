import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionFeature } from '@/lib/auth/features';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { authenticateRequest, getServerGroqCredentials } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const FALLBACK_GROQ_MODEL = 'qwen/qwen3.8-27b';

interface RawQuestion {
  question?: string;
  options?: unknown[];
  correctOptionIndex?: number;
  marks?: number;
  explanation?: string;
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required.' },
        { status: 401 }
      );
    }

    if (!['TEACHER', 'ADMIN', 'SUPER_ADMIN'].includes(auth.role)) {
      return NextResponse.json(
        { success: false, error: 'Only faculty or administration can generate quizzes.' },
        { status: 403 }
      );
    }

    if (auth.role === 'SUPER_ADMIN') {
      const { getPlatformUserAccess } = await import('@/lib/auth/account-status');
      const { hasPlatformPermissionValue } = await import('@/lib/auth/platform-users');
      const access = await getPlatformUserAccess(auth.userId, auth.email);
      if (!access.allowed || !hasPlatformPermissionValue(access.permissions, 'institutions:manage', access.isRootOwner)) {
        return NextResponse.json(
          { success: false, error: 'Forbidden' },
          { status: 403 }
        );
      }
    }

    const featureBlocked = await requireInstitutionFeature(
      auth.tenantId,
      'ai_mcq',
      'AI MCQ generator'
    );
    if (featureBlocked) return featureBlocked;

    const rl = await rateLimit({
      prefix: 'rl:ai-mcq',
      key: `${auth.userId}:${extractClientIp(request)}`,
      maxRequests: 20,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many quiz generation requests. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const topic = String(body.topic || '').trim();
    const subject = String(body.subject || 'General Academic').trim();
    const difficulty = String(body.difficulty || 'Medium').trim();
    const classGrade = String(body.classGrade || 'Secondary Education').trim();

    if (!topic) {
      return NextResponse.json(
        { success: false, error: 'Topic is required.' },
        { status: 400 }
      );
    }

    const { apiKey, model } = await getServerGroqCredentials();
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'AI generator is not configured on the server.' },
        { status: 503 }
      );
    }

    const systemPrompt = `You are an expert institutional academic curriculum examiner.
Generate exactly 10 rigorous, high-quality Multiple Choice Questions (MCQs) based on topic, subject, and difficulty.
Rules:
1. Generate exactly 10 questions.
2. Each question must have exactly 4 plausible, unambiguous options (A, B, C, D).
3. "correctOptionIndex" must be an integer 0..3.
4. "marks" must be 2.
5. "explanation" must clearly explain why the answer is correct.
6. Use plain text and Unicode math symbols (e.g. x², √, Δ, π, °, →). Do NOT wrap math in LaTeX $...$ delimiters.
7. Return strictly valid JSON matching:
{
  "questions": [
    {
      "question": "Question text?",
      "options": ["A", "B", "C", "D"],
      "correctOptionIndex": 0,
      "marks": 2,
      "explanation": "Explanation"
    }
  ]
}`;

    const userPrompt = `Topic: "${topic}"
Subject: "${subject}"
Difficulty Level: "${difficulty}"
Target Standard: "${classGrade}"

Generate exactly 10 educational MCQs now in JSON format.`;

    const modelsToTry = Array.from(new Set([model, DEFAULT_GROQ_MODEL, FALLBACK_GROQ_MODEL]));

    for (const candidateModel of modelsToTry) {
      try {
        const res = await fetch(GROQ_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: candidateModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            temperature: 0.4,
            max_tokens: 3500,
            response_format: { type: 'json_object' },
          }),
        });

        if (!res.ok) continue;
        const json = (await res.json().catch(() => ({}))) as {
          choices?: { message?: { content?: string } }[];
        };
        const rawContent = json?.choices?.[0]?.message?.content;
        if (!rawContent) continue;

        const cleaned = rawContent
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        const parsed = JSON.parse(cleaned) as { questions?: RawQuestion[] };
        if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
          const questions = parsed.questions.slice(0, 10).map((q, idx) => ({
            id: `groq_q_${Date.now()}_${idx}`,
            question: String(q.question || `Question ${idx + 1}`),
            options: Array.isArray(q.options)
              ? q.options.slice(0, 4).map((o) => String(o))
              : ['Option A', 'Option B', 'Option C', 'Option D'],
            correctOptionIndex:
              typeof q.correctOptionIndex === 'number' &&
              q.correctOptionIndex >= 0 &&
              q.correctOptionIndex <= 3
                ? q.correctOptionIndex
                : 0,
            marks: Number(q.marks) || 2,
            explanation: q.explanation ? String(q.explanation) : '',
          }));

          return NextResponse.json({
            success: true,
            questions,
            topic,
            difficulty,
            source: 'GROQ_AI',
          });
        }
      } catch {
        // Try fallback model
      }
    }

    return NextResponse.json(
      { success: false, error: 'AI service failed to generate valid MCQs.' },
      { status: 502 }
    );
  } catch (err: unknown) {
    console.error('[GROQ SERVER ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Internal server error generating MCQs.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
