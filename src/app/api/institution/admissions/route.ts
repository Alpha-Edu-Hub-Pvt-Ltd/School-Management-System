import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { nextInstitutionCounter } from '@/lib/db/counters';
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
  'enrolled',
  'rejected',
  'withdrawn',
]);

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const stage = searchParams.get('stage') || '';
    const search = (searchParams.get('search') || '').trim();
    const stageFilter = VALID_STAGES.has(stage) ? stage : null;
    const searchParam = search ? `%${search}%` : null;

    const applications = await query(
      `SELECT a.id, a.application_number, a.academic_year, a.student_name, a.student_email,
              to_char(a.dob, 'YYYY-MM-DD') AS dob, a.gender, a.target_class_id, a.target_class_grade,
              a.parent_name, a.parent_phone, a.parent_email, a.source, a.stage, a.documents,
              a.admission_number, a.enrolled_student_id, a.finance_handoff_status,
              a.finance_fee_due, a.notes, a.created_at, a.updated_at,
              (SELECT COUNT(*)::int FROM admission_followups f WHERE f.application_id = a.id) AS followup_count
       FROM admission_applications a
       WHERE a.institution_id = $1::uuid
         AND a.deleted_at IS NULL
         AND ($2::text IS NULL OR a.stage = $2)
         AND ($3::text IS NULL OR a.student_name ILIKE $3 OR a.application_number ILIKE $3 OR a.parent_phone ILIKE $3)
       ORDER BY a.created_at DESC
       LIMIT 200;`,
      [auth.tenantId, stageFilter, searchParam]
    );

    return NextResponse.json({ success: true, applications });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load admission applications' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:create',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const studentName = String(body.student_name || '').trim();
    const parentName = String(body.parent_name || '').trim();
    const parentPhone = String(body.parent_phone || '').trim();
    if (!studentName || !parentName || !parentPhone) {
      return NextResponse.json(
        { success: false, error: 'student_name, parent_name, and parent_phone are required' },
        { status: 400 }
      );
    }

    const stage = VALID_STAGES.has(String(body.stage || 'enquiry')) ? String(body.stage || 'enquiry') : 'enquiry';
    const targetClassId = body.target_class_id && isValidUUID(String(body.target_class_id))
      ? String(body.target_class_id)
      : null;
    const academicYear = String(body.academic_year || `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`);

    const { formatted: appNumber } = await nextInstitutionCounter(auth.tenantId, 'admission_app', {
      academicYear,
      prefix: `APP-${new Date().getFullYear()}-`,
    });

    const inserted = await query(
      `INSERT INTO admission_applications (
         institution_id, application_number, academic_year, student_name, student_email,
         dob, gender, target_class_id, target_class_grade, parent_name, parent_phone,
         parent_email, address, previous_school, source, stage, notes, created_by
       )
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::uuid, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING *;`,
      [
        auth.tenantId,
        appNumber,
        academicYear,
        studentName,
        body.student_email ? String(body.student_email).trim() : null,
        body.dob || null,
        body.gender || null,
        targetClassId,
        body.target_class_grade ? String(body.target_class_grade).trim() : null,
        parentName,
        parentPhone,
        body.parent_email ? String(body.parent_email).trim() : null,
        body.address ? String(body.address).trim() : null,
        body.previous_school ? String(body.previous_school).trim() : null,
        String(body.source || 'walk_in'),
        stage,
        body.notes ? String(body.notes).trim() : null,
        auth.actor.userId,
      ]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'admissions',
      action: 'ADMISSION_APPLICATION_CREATED',
      entity: 'admission_applications',
      entityId: inserted[0]?.id,
      details: `Created admission ${appNumber} for ${studentName}`,
    });

    return NextResponse.json({ success: true, application: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to create admission application' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
