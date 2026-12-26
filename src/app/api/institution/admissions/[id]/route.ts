import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const VALID_STAGES = new Set([
  'enquiry',
  'applied',
  'under_review',
  'docs_verified',
  'approved',
  'rejected',
  'withdrawn',
]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:view',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  try {
    const [appRows, followups] = await Promise.all([
      query(
        `SELECT * FROM admission_applications
         WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
        [id, auth.tenantId]
      ),
      query(
        `SELECT * FROM admission_followups
         WHERE application_id = $1::uuid AND institution_id = $2::uuid
         ORDER BY created_at DESC;`,
        [id, auth.tenantId]
      ),
    ]);
    if (!appRows.length) {
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, application: appRows[0], followups });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load application' }, { status: getHttpErrorStatus(error) });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: ['admissions:edit', 'admissions:approve'],
    mode: 'any',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const nextStage = typeof body.stage === 'string' && VALID_STAGES.has(body.stage) ? body.stage : null;
    if (nextStage === 'approved' && !auth.actor.isInstitutionAdmin && !auth.actor.isSuperAdmin) {
      if (!auth.context.permissions.includes('admissions:approve') && !auth.context.permissions.includes('admissions:*') && !auth.context.permissions.includes('*')) {
        return NextResponse.json({ success: false, error: 'Forbidden: admissions:approve permission required.' }, { status: 403 });
      }
    }

    const updated = await query(
      `UPDATE admission_applications
       SET stage = COALESCE($1, stage),
           target_class_grade = COALESCE($2, target_class_grade),
           documents = COALESCE($3::jsonb, documents),
           notes = COALESCE($4, notes),
           updated_at = NOW()
       WHERE id = $5::uuid AND institution_id = $6::uuid AND deleted_at IS NULL
       RETURNING *;`,
      [
        nextStage,
        body.target_class_grade ? String(body.target_class_grade).trim() : null,
        Array.isArray(body.documents) ? JSON.stringify(body.documents) : null,
        body.notes !== undefined ? String(body.notes) : null,
        id,
        auth.tenantId,
      ]
    );
    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'admissions',
      action: 'ADMISSION_APPLICATION_UPDATED',
      entity: 'admission_applications',
      entityId: id,
      details: `Updated application ${updated[0].application_number} stage=${updated[0].stage}`,
    });

    return NextResponse.json({ success: true, application: updated[0] });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to update application' }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:archive',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  try {
    const archived = await query(
      `UPDATE admission_applications
       SET deleted_at = NOW(), stage = 'withdrawn', updated_at = NOW()
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL
       RETURNING id, application_number;`,
      [id, auth.tenantId]
    );
    if (!archived.length) {
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, archived: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to archive application' }, { status: getHttpErrorStatus(error) });
  }
}
