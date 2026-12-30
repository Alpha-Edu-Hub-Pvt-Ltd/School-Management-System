import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { StaffImportPreviewPayloadSchema } from '@/lib/validations/staff-import';
import { previewStaffImportBatch } from '@/services/staff-import.service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const rl = await rateLimit({
      prefix: 'rl:staff-bulk-preview',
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
    const parsed = StaffImportPreviewPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid staff import preview payload',
        },
        { status: 400 }
      );
    }

    const preview = await previewStaffImportBatch(instId, parsed.data.rows);
    return NextResponse.json({
      success: true,
      ...preview,
    });
  } catch (error: unknown) {
    console.error('Error previewing bulk staff import:', error);
    const message = error instanceof Error ? error.message : 'Failed to validate staff import preview';
    return NextResponse.json(
      { success: false, error: message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
