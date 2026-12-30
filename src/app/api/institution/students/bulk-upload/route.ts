import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { BulkStudentImportPayloadSchema } from '@/lib/validations/student-import';
import { bulkImportStudents } from '@/services/student-import.service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { tenant, instId, actor } = auth;

    const rl = await rateLimit({
      prefix: 'rl:students-bulk-upload',
      key: `${instId}:${extractClientIp(request)}`,
      maxRequests: 30,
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
    const parsed = BulkStudentImportPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid student import payload',
        },
        { status: 400 }
      );
    }

    const result = await bulkImportStudents({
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
      students: parsed.data.students,
      onDuplicate: parsed.data.onDuplicate,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error: unknown) {
    console.error('Error in bulk student upload:', error);
    const message = error instanceof Error ? error.message : 'Failed to process bulk student upload';
    return NextResponse.json(
      { success: false, error: message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
