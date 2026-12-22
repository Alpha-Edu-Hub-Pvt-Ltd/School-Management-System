import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { ForgotPasswordSchema } from '@/lib/validations/auth';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { AuthService } from '@/services/auth.service';
import { resolveTenantByHostname } from '@/lib/tenant';
import { verifyTurnstileForRequest } from '@/lib/security/turnstile';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * POST /api/auth/forgot-password
 * Requests a password reset OTP with IP + email brute-force rate limiting.
 */
export async function POST(request: Request) {
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const validation = ForgotPasswordSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: validation.error.issues[0]?.message || 'Please provide a valid email address.' },
        { status: 400 }
      );
    }

    const ip = extractClientIp(request);
    const cleanEmail = validation.data.email.toLowerCase().trim();

    const turnstile = await verifyTurnstileForRequest(
      request,
      body?.turnstileToken || body?.['cf-turnstile-response']
    );
    if (!turnstile.ok) {
      return NextResponse.json(
        { success: false, error: turnstile.error || 'Security verification failed.' },
        { status: 403 }
      );
    }

    const rl = await rateLimit({
      prefix: 'rl:api-forgot-pw',
      key: `${ip}:${cleanEmail}`,
      maxRequests: 5,
      windowSeconds: 600,
      failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
    });

    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many password reset requests. Please wait ${rl.retryAfterSeconds} seconds.`,
          cooldownSeconds: rl.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rl.retryAfterSeconds),
            'X-RateLimit-Remaining': String(rl.remaining),
          },
        }
      );
    }

    const rawHost = request.headers.get('host') || '';
    let tenantId: string | null = request.headers.get('x-tenant-id');
    if (!tenantId && rawHost) {
      const ctx = await resolveTenantByHostname(rawHost);
      tenantId = ctx?.tenantId || null;
    }

    const res = await AuthService.requestPasswordResetOtp(cleanEmail, tenantId);
    const status = res.success ? 200 : res.cooldownSeconds ? 429 : 400;
    return NextResponse.json(res, {
      status,
      headers: res.cooldownSeconds ? { 'Retry-After': String(res.cooldownSeconds) } : undefined,
    });
  } catch (err) {
    console.error('[API_FORGOT_PASSWORD_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to process password reset request right now.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
