import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { BulkStaffImportPayloadSchema } from '@/lib/validations/staff-import';
import { bulkImportStaff } from '@/services/staff-import.service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId, actor } = auth;

    const rl = await rateLimit({
      prefix: 'rl:staff-bulk-upload',
      key: `${instId}:${extractClientIp(request)}`,
      maxRequests: 15,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many bulk import requests. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const rawBody: unknown = await request.json();
    const parsedBody = BulkStaffImportPayloadSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsedBody.error.issues[0]?.message || 'Invalid faculty import payload.',
        },
        { status: 400 }
      );
    }

    const result = await bulkImportStaff({
      instId,
      tenant: {
        id: tenant.id || instId,
        name: tenant.name,
        domain: tenant.domain,
        nickname: tenant.nickname,
        slug: tenant.slug,
      },
      actorName: actor.name,
      actorEmail: actor.email,
      staffMembers: parsedBody.data.staffMembers,
      onDuplicate: parsedBody.data.onDuplicate,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error: unknown) {
    console.error('Error during bulk staff onboarding:', error);
    const message = error instanceof Error ? error.message : 'Bulk onboarding failed';
    return NextResponse.json(
      { success: false, error: message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
