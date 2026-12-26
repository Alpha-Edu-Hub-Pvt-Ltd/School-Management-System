import { query, getDbPool, fallbackOnOptionalError } from '@/lib/db';
import { nextInstitutionCounter } from '@/lib/db/counters';
import {
  CreateAdmissionApplicationSchema,
  CreateAdmissionApplicationInput,
  UpdateAdmissionStatusSchema,
  UpdateAdmissionStatusInput,
  EnrollStudentFromApplicationSchema,
  EnrollStudentFromApplicationInput,
} from '@/lib/validations/admission';

export interface AdmissionApplicationSummary {
  id: string;
  applicationNumber: string;
  studentName: string;
  classGradeName: string;
  parentName: string;
  parentPhone: string;
  status: string;
  isFeePaid: boolean;
  createdAt: Date;
}

export interface EnrollmentResult {
  applicationId: string;
  studentId: string;
  admissionNumber: string;
  fullName: string;
  financeFeeDue?: number;
}

/**
 * Ingests an online admission application scoped to the resolved institution
 * using atomic per-institution sequence counters (no runtime DDL).
 */
export async function submitAdmissionApplication(
  tenantId: string,
  rawInput: CreateAdmissionApplicationInput
) {
  const input = CreateAdmissionApplicationSchema.parse(rawInput);
  const currentYear = String(new Date().getFullYear());
  const { formatted: applicationNumber } = await nextInstitutionCounter(tenantId, 'admission_app', {
    academicYear: currentYear,
    prefix: `APP-${currentYear}-`,
  });

  const classRows = await query<{ class_grade: string }>(
    `SELECT class_grade FROM institutional_classes WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
    [input.classGradeId, tenantId]
  ).catch(fallbackOnOptionalError([]));

  const inserted = await query(
    `INSERT INTO institutional_admissions (
       institution_id, application_number, class_grade, student_first_name, student_last_name,
       date_of_birth, gender, blood_group, parent_name, parent_phone, parent_email, address, status
     )
     VALUES ($1::uuid, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11, $12, 'SUBMITTED')
     RETURNING *;`,
    [
      tenantId,
      applicationNumber,
      classRows[0]?.class_grade || 'Grade 1',
      input.studentFirstName,
      input.studentLastName,
      input.dateOfBirth,
      input.gender,
      input.bloodGroup || null,
      input.parentName,
      input.parentPhone,
      input.parentEmail || null,
      input.address,
    ]
  );

  return inserted[0];
}

/**
 * Updates the status of an admission application (tenant-scoped).
 */
export async function updateAdmissionStatus(
  tenantId: string,
  applicationId: string,
  rawInput: UpdateAdmissionStatusInput
) {
  const input = UpdateAdmissionStatusSchema.parse(rawInput);

  const updated = await query(
    `UPDATE institutional_admissions
     SET status = $1,
         admin_remarks = COALESCE($2, admin_remarks),
         updated_at = NOW()
     WHERE id::text = $3 AND institution_id::text = $4
     RETURNING *;`,
    [input.status, input.adminRemarks || null, applicationId, tenantId]
  );

  if (!updated[0]) {
    throw new Error('Admission application not found for this institution.');
  }
  return updated[0];
}

/**
 * Enrolls an approved admission application into institutional_students inside a transaction,
 * checking max_student_capacity before insert and generating an atomic admission number if omitted.
 */
export async function enrollStudentFromApplication(
  tenantId: string,
  applicationId: string,
  rawInput: EnrollStudentFromApplicationInput
): Promise<EnrollmentResult> {
  const input = EnrollStudentFromApplicationSchema.parse(rawInput);
  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Enforce institution capacity limit before admitting a new student
    const capRes = await client.query(
      `SELECT i.max_student_capacity,
              (SELECT COUNT(*)::int FROM institutional_students s
                WHERE s.institution_id = i.id AND s.deleted_at IS NULL) AS active_count
         FROM institutions i
        WHERE i.id = $1::uuid
        LIMIT 1 FOR UPDATE;`,
      [tenantId]
    );
    const maxCap = Number(capRes.rows[0]?.max_student_capacity || 0);
    const activeCount = Number(capRes.rows[0]?.active_count || 0);
    if (maxCap > 0 && activeCount >= maxCap) {
      throw new Error(`Institution student capacity limit (${maxCap}) reached.`);
    }

    const appRows = await client.query(
      `SELECT id::text, student_first_name, student_last_name, date_of_birth, gender, blood_group,
              parent_name, parent_phone, parent_email, class_grade
       FROM institutional_admissions
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [applicationId, tenantId]
    );
    const app = appRows.rows[0];
    if (!app) {
      throw new Error('Admission application not found.');
    }

    const secRows = await client.query(
      `SELECT class_grade, section FROM institutional_classes WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
      [input.sectionId, tenantId]
    );
    const secRow = secRows.rows[0] as { class_grade?: string; section?: string } | undefined;
    const grade = secRow?.class_grade || app.class_grade || 'Grade 1';
    const section = secRow?.section || 'A';
    const fullName = [app.student_first_name, app.student_last_name].filter(Boolean).join(' ').trim();

    const admissionNumber =
      input.admissionNumber?.trim() ||
      (
        await nextInstitutionCounter(tenantId, 'admission_number', {
          prefix: `ADM-${new Date().getFullYear()}-`,
          client,
        })
      ).formatted;

    const studentRes = await client.query(
      `INSERT INTO institutional_students (
         institution_id, student_code, admission_number, full_name, first_name, last_name,
         date_of_birth, gender, blood_group, class_id, class_grade, section, roll_number,
         parent_name, parent_phone, parent_email, status
       )
       VALUES ($1::uuid, $2, $2, $3, $4, $5, $6, $7, $8, $9::uuid, $10, $11, $12, $13, $14, $15, 'active')
       RETURNING id::text;`,
      [
        tenantId,
        admissionNumber,
        fullName,
        app.student_first_name,
        app.student_last_name || '',
        app.date_of_birth,
        app.gender,
        app.blood_group,
        input.sectionId,
        grade,
        section,
        input.rollNumber ? String(input.rollNumber) : null,
        app.parent_name,
        app.parent_phone,
        app.parent_email,
      ]
    );

    await client.query(
      `UPDATE institutional_admissions SET status = 'ENROLLED', updated_at = NOW() WHERE id::text = $1;`,
      [applicationId]
    );

    await client.query('COMMIT');
    return {
      applicationId,
      studentId: studentRes.rows[0]?.id || '',
      admissionNumber,
      fullName,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
