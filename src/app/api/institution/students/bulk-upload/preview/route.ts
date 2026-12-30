import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { StudentImportPreviewPayloadSchema } from '@/lib/validations/student-import';
import { previewStudentImportBatch } from '@/services/student-import.service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const rl = await rateLimit({
      prefix: 'rl:students-bulk-preview',
      key: `${instId}:${extractClientIp(request)}`,
      maxRequests: 30,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many preview requests. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const rawBody: unknown = await request.json();
    const parsed = StudentImportPreviewPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid student import preview payload',
        },
        { status: 400 }
      );
    }

    const preview = await previewStudentImportBatch(instId, parsed.data.rows);
    return NextResponse.json({
      success: true,
      ...preview,
    });
  } catch (error: unknown) {
    console.error('Error previewing bulk student import:', error);
    const message = error instanceof Error ? error.message : 'Failed to validate import preview';
    return NextResponse.json(
      { success: false, error: message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
