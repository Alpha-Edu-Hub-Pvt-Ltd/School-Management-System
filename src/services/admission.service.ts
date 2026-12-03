import { query, getDbPool, fallbackOnOptionalError } from '@/lib/db';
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
}

let admissionTableReady = false;
async function ensureAdmissionTable() {
  if (admissionTableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_admissions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL,
      application_number VARCHAR(60) NOT NULL,
      class_grade VARCHAR(80),
      student_first_name VARCHAR(100) NOT NULL,
      student_last_name VARCHAR(100),
      date_of_birth DATE,
      gender VARCHAR(20),
      blood_group VARCHAR(20),
      parent_name VARCHAR(255) NOT NULL,
      parent_phone VARCHAR(50) NOT NULL,
      parent_email VARCHAR(255),
      address TEXT,
      status VARCHAR(40) DEFAULT 'SUBMITTED',
      admin_remarks TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `).catch(fallbackOnOptionalError([]));
  admissionTableReady = true;
}

/**
 * Ingests an online admission application scoped to the resolved institution.
 */
export async function submitAdmissionApplication(
  tenantId: string,
  rawInput: CreateAdmissionApplicationInput
) {
  const input = CreateAdmissionApplicationSchema.parse(rawInput);
  await ensureAdmissionTable();

  const currentYear = new Date().getFullYear();
  const countRows = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM institutional_admissions WHERE institution_id::text = $1;`,
    [tenantId]
  ).catch(fallbackOnOptionalError([{ cnt: 0 }]));

  const nextSeq = Number(countRows[0]?.cnt || 0) + 1;
  const applicationNumber = `ADM-${currentYear}-${String(nextSeq).padStart(4, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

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
 * Updates the status of an admission application.
 */
export async function updateAdmissionStatus(
  tenantId: string,
  applicationId: string,
  rawInput: UpdateAdmissionStatusInput
) {
  const input = UpdateAdmissionStatusSchema.parse(rawInput);
  await ensureAdmissionTable();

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
 * Enrolls an approved admission application into institutional_students inside a transaction.
 */
export async function enrollStudentFromApplication(
  tenantId: string,
  applicationId: string,
  rawInput: EnrollStudentFromApplicationInput
): Promise<EnrollmentResult> {
  const input = EnrollStudentFromApplicationSchema.parse(rawInput);
  await ensureAdmissionTable();

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const appRows = await client.query(
      `SELECT id::text, student_first_name, student_last_name, date_of_birth, gender, blood_group,
              parent_name, parent_phone, parent_email, class_grade
       FROM institutional_admissions
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [applicationId, tenantId]
    );

    const app = appRows.rows[0] as
      | {
          id: string;
          student_first_name: string;
          student_last_name: string | null;
          date_of_birth: Date | string | null;
          gender: string | null;
          blood_group: string | null;
          parent_name: string;
          parent_phone: string;
          parent_email: string | null;
          class_grade: string | null;
        }
      | undefined;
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
        input.admissionNumber,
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
      admissionNumber: input.admissionNumber,
      fullName,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
