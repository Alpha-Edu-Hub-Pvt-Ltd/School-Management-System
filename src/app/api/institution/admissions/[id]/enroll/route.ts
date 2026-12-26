import { NextResponse } from 'next/server';
import { getDbPool, getHttpErrorStatus } from '@/lib/db';
import { nextInstitutionCounter } from '@/lib/db/counters';
import { invalidateCache } from '@/lib/cache';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

/**
 * Atomically enrolls an approved admission application into institutional_students,
 * generates an admission number via institution_counters, checks institution capacity,
 * and hands off expected fee balance to Finance (finance_handoff_status = 'queued').
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:approve',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const body = await request.json().catch(() => ({}));
    const classId = body.class_id && isValidUUID(String(body.class_id)) ? String(body.class_id) : null;

    await client.query('BEGIN');

    // Lock institution row to serialize student capacity checks
    const capRes = await client.query(
      `SELECT i.max_student_capacity,
              (SELECT COUNT(*)::int FROM institutional_students s
                WHERE s.institution_id = i.id AND s.deleted_at IS NULL) AS active_count
         FROM institutions i
        WHERE i.id = $1::uuid
        LIMIT 1 FOR UPDATE;`,
      [auth.tenantId]
    );
    const maxCap = Number(capRes.rows[0]?.max_student_capacity || 0);
    const activeCount = Number(capRes.rows[0]?.active_count || 0);
    if (maxCap > 0 && activeCount >= maxCap) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: `Student capacity limit (${maxCap}) reached. Upgrade capacity before enrolling.` },
        { status: 409 }
      );
    }

    const appRes = await client.query(
      `SELECT * FROM admission_applications
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL
       LIMIT 1 FOR UPDATE;`,
      [id, auth.tenantId]
    );
    const app = appRes.rows[0];
    if (!app) {
      await client.query('ROLLBACK');
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }
    if (app.stage === 'enrolled' && app.enrolled_student_id) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'Application is already enrolled', studentId: app.enrolled_student_id },
        { status: 409 }
      );
    }

    const targetClassId = classId || app.target_class_id || null;
    let classGrade = app.target_class_grade || 'Grade 1';
    let section = 'A';
    if (targetClassId) {
      const clsRes = await client.query(
        `SELECT class_grade, section FROM institutional_classes
         WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
        [targetClassId, auth.tenantId]
      );
      if (clsRes.rows[0]) {
        classGrade = clsRes.rows[0].class_grade || classGrade;
        section = clsRes.rows[0].section || section;
      }
    }

    // Lookup fee structure for seamless Admission -> Finance handoff
    const feeRes = await client.query(
      `SELECT COALESCE(total_annual_fee, 0) AS total_annual_fee
         FROM institutional_fee_structures
        WHERE institution_id = $1::uuid
          AND (
            ($2::uuid IS NOT NULL AND class_id = $2::uuid)
            OR LOWER(TRIM(class_grade)) = LOWER(TRIM($3))
          )
        ORDER BY CASE WHEN class_id = $2::uuid THEN 0 ELSE 1 END, created_at DESC
        LIMIT 1;`,
      [auth.tenantId, targetClassId, classGrade]
    );
    const feeDue = Number(feeRes.rows[0]?.total_annual_fee || 0);

    const { formatted: admissionNumber } = await nextInstitutionCounter(auth.tenantId, 'admission_number', {
      academicYear: app.academic_year || String(new Date().getFullYear()),
      prefix: `ADM-${new Date().getFullYear()}-`,
      client,
    });

    const studentRes = await client.query(
      `INSERT INTO institutional_students (
         institution_id, student_code, full_name, student_email, class_id, class_grade, section,
         dob, gender, parent_name, parent_phone, parent_email, address,
         fee_amount_due, fee_amount_paid, fee_status, status
       )
       VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, $15, 'active')
       RETURNING id, student_code, full_name, class_grade, section, fee_amount_due;`,
      [
        auth.tenantId,
        admissionNumber,
        app.student_name,
        app.student_email || null,
        targetClassId,
        classGrade,
        section,
        app.dob || null,
        app.gender || null,
        app.parent_name,
        app.parent_phone,
        app.parent_email || null,
        app.address || null,
        feeDue,
        feeDue > 0 ? 'pending' : 'paid',
      ]
    );
    const newStudent = studentRes.rows[0];

    await client.query(
      `UPDATE admission_applications
       SET stage = 'enrolled',
           admission_number = $1,
           enrolled_student_id = $2::uuid,
           finance_handoff_status = $3,
           finance_fee_due = $4,
           updated_at = NOW()
       WHERE id = $5::uuid AND institution_id = $6::uuid;`,
      [admissionNumber, newStudent.id, feeDue > 0 ? 'queued' : 'not_applicable', feeDue, id, auth.tenantId]
    );

    await client.query('COMMIT');

    invalidateCache(`api_institution_data_${auth.tenantId}`);
    invalidateCache('api_institution_students');

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'admissions',
      action: 'ADMISSION_ENROLLED_FINANCE_HANDOFF',
      entity: 'admission_applications',
      entityId: id,
      metadata: { studentId: newStudent.id, admissionNumber, financeFeeDue: feeDue },
      details: `Enrolled ${app.student_name} as ${admissionNumber}; finance handoff fee=${feeDue}`,
    });

    return NextResponse.json({
      success: true,
      student: newStudent,
      admissionNumber,
      financeHandoffStatus: feeDue > 0 ? 'queued' : 'not_applicable',
      financeFeeDue: feeDue,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return NextResponse.json(
      { success: false, error: 'Failed to enroll student from application' },
      { status: getHttpErrorStatus(error) }
    );
  } finally {
    client.release();
  }
}
