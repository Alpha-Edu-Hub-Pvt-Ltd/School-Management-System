import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { computeFeeStatus, resolveClassFeeAmount } from '@/lib/feeSync';
import { generateRandomPassword, sendStudentOnboardingEmail } from '@/lib/emailjs';
import { isValidUUID } from '@/lib/tenant';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

const VALID_STAGES = new Set([
  'ENQUIRY',
  'COUNSELING',
  'DOCUMENT_VERIFICATION',
  'APPROVED',
  'ENROLLED',
  'WAITLISTED',
  'REJECTED',
]);

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const [leads, classes, enrolledCounts] = await Promise.all([
      query(
        `SELECT id, enquiry_number, applicant_name, TO_CHAR(dob, 'YYYY-MM-DD') AS dob, gender,
                parent_name, parent_phone, parent_email, target_grade, preferred_section,
                academic_year, source, stage, priority, previous_school, documents,
                counselor_name, TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                notes, converted_student_id, converted_at, created_at
         FROM institutional_admissions
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 300;`,
        [instId]
      ),
      query(
        `SELECT c.id, c.class_grade, c.section, c.class_label, COALESCE(c.max_capacity, 40) AS max_capacity,
                c.room_number, st.full_name AS homeroom_teacher_name
         FROM institutional_classes c
         LEFT JOIN institutional_staff st ON st.id = c.homeroom_teacher_id
         WHERE c.institution_id = $1 AND COALESCE(c.is_active, true) = true
         ORDER BY c.class_grade ASC, c.section ASC;`,
        [instId]
      ),
      query(
        `SELECT class_id, class_grade, section, COUNT(*)::int AS enrolled_count
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL
         GROUP BY class_id, class_grade, section;`,
        [instId]
      ),
    ]);

    const seatMatrix = classes.map((cls: any) => {
      const matched = enrolledCounts.reduce((acc: number, row: any) => {
        if (row.class_id && row.class_id === cls.id) return acc + Number(row.enrolled_count || 0);
        if (
          !row.class_id &&
          String(row.class_grade || '').trim().toLowerCase() === String(cls.class_grade || '').trim().toLowerCase() &&
          String(row.section || '').trim().toUpperCase() === String(cls.section || '').trim().toUpperCase()
        ) {
          return acc + Number(row.enrolled_count || 0);
        }
        return acc;
      }, 0);
      const cap = Math.max(1, Number(cls.max_capacity || 40));
      return {
        id: cls.id,
        class_grade: cls.class_grade,
        section: cls.section,
        class_label: cls.class_label || `${cls.class_grade}-${cls.section}`,
        room_number: cls.room_number || null,
        homeroom_teacher_name: cls.homeroom_teacher_name || null,
        max_capacity: cap,
        enrolled: matched,
        available: Math.max(0, cap - matched),
      };
    });

    const stageCounts: Record<string, number> = {
      ENQUIRY: 0,
      COUNSELING: 0,
      DOCUMENT_VERIFICATION: 0,
      APPROVED: 0,
      ENROLLED: 0,
      WAITLISTED: 0,
      REJECTED: 0,
    };
    for (const l of leads) {
      const st = String(l.stage || 'ENQUIRY').toUpperCase();
      stageCounts[st] = (stageCounts[st] || 0) + 1;
    }

    return NextResponse.json({
      success: true,
      leads,
      seatMatrix,
      stageCounts,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load admissions data' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { instId, tenant, actor } = auth;

    const body = await request.json();

    // Action: 1-click convert approved lead -> Student enrollment
    if (body.action === 'convert') {
      const leadId = String(body.lead_id || '').trim();
      const classId = body.class_id && isValidUUID(String(body.class_id)) ? String(body.class_id) : null;
      const studentEmailInput = String(body.student_email || '').trim().toLowerCase();

      if (!isValidUUID(leadId)) {
        return NextResponse.json({ success: false, error: 'Valid enquiry ID is required.' }, { status: 400 });
      }

      const client = await getDbPool().connect();
      let insertedStudent: any = null;
      let rawPassword = '';
      let studentCode = '';
      let deliveryEmail = '';

      try {
        await client.query('BEGIN');

        const leadRes = await client.query(
          `SELECT * FROM institutional_admissions WHERE id = $1 AND institution_id = $2 FOR UPDATE;`,
          [leadId, instId]
        );
        if (leadRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return NextResponse.json({ success: false, error: 'Admission enquiry not found.' }, { status: 404 });
        }

        const lead = leadRes.rows[0];
        if (lead.converted_student_id) {
          await client.query('ROLLBACK');
          return NextResponse.json({ success: false, error: 'This applicant is already enrolled as a student.' }, { status: 409 });
        }

        deliveryEmail = studentEmailInput || String(lead.parent_email || '').trim().toLowerCase();
        if (!deliveryEmail) {
          await client.query('ROLLBACK');
          return NextResponse.json(
            { success: false, error: 'An email address is required to dispatch student credentials.' },
            { status: 400 }
          );
        }

        let resolvedGrade = lead.target_grade || '';
        let resolvedSection = lead.preferred_section || 'A';
        if (classId) {
          const clsRes = await client.query(
            `SELECT id, class_grade, section FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
            [classId, instId]
          );
          if (clsRes.rows[0]) {
            resolvedGrade = clsRes.rows[0].class_grade;
            resolvedSection = clsRes.rows[0].section;
          }
        }

        const yearPrefix = new Date().getFullYear().toString().slice(-2);
        const seqRes = await client.query(
          `SELECT COUNT(*)::int AS cnt,
                  COALESCE(MAX(CASE WHEN student_code ~ $2 THEN SUBSTRING(student_code FROM LENGTH($3) + 1)::int ELSE NULL END), 100) AS max_num
           FROM institutional_students WHERE institution_id = $1;`,
          [instId, `^${yearPrefix}[0-9]+$`, yearPrefix]
        );
        const nextNum = Math.max(Number(seqRes.rows[0]?.cnt || 0) + 101, Number(seqRes.rows[0]?.max_num || 100) + 1);
        studentCode = `${yearPrefix}${nextNum}`;

        rawPassword = generateRandomPassword(10);
        const passwordHash = await bcrypt.hash(rawPassword, 12);
        const accountAccess = {
          login_username: studentCode,
          password_hash: passwordHash,
          must_change_password: true,
          credentials_dispatched: false,
          email_dispatched: false,
          created_at: new Date().toISOString(),
        };

        const resolvedFeeDue =
          (await resolveClassFeeAmount({
            instId,
            classId,
            classGrade: resolvedGrade,
          }).catch(() => 0)) ?? 0;

        const stuInsert = await client.query(
          `INSERT INTO institutional_students (
             institution_id, student_code, full_name, student_email, class_id, class_grade,
             section, dob, gender, parent_name, parent_phone, parent_email,
             fee_amount_paid, fee_amount_due, fee_status, account_access, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 0, $13, $14, $15::jsonb, 'active')
           RETURNING *;`,
          [
            instId,
            studentCode,
            lead.applicant_name,
            deliveryEmail,
            classId,
            resolvedGrade,
            resolvedSection,
            lead.dob || null,
            lead.gender || null,
            lead.parent_name,
            lead.parent_phone,
            lead.parent_email || deliveryEmail,
            resolvedFeeDue,
            computeFeeStatus({ feeAmountPaid: 0, feeAmountDue: resolvedFeeDue }),
            JSON.stringify(accountAccess),
          ]
        );
        insertedStudent = stuInsert.rows[0];

        await client.query(
          `UPDATE institutional_admissions
           SET stage = 'ENROLLED', converted_student_id = $1, converted_at = NOW(), updated_at = NOW()
           WHERE id = $2 AND institution_id = $3;`,
          [insertedStudent.id, leadId, instId]
        );

        await client.query(
          `UPDATE institutions
           SET student_count = (SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = $1)
           WHERE id = $1;`,
          [instId]
        );

        await client.query('COMMIT');
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }

      const emailRes = await sendStudentOnboardingEmail({
        toName: insertedStudent.full_name,
        toEmail: deliveryEmail,
        username: studentCode,
        password: rawPassword,
        registrationNumber: studentCode,
        institutionName: tenant.name,
        classGrade: insertedStudent.class_grade,
        section: insertedStudent.section,
        parentName: insertedStudent.parent_name,
      }).catch(() => ({ success: false, message: 'Email dispatch failed' }));

      invalidateCache('api_institution_students_');
      invalidateCache('api_institution_classes_');
      invalidateCache('api_institution_data_');

      return NextResponse.json({
        success: true,
        student: insertedStudent,
        credentials: {
          username: studentCode,
          temporary_password: rawPassword,
          email_dispatched: emailRes.success,
        },
      });
    }

    // Create new enquiry
    const applicantName = String(body.applicant_name || '').trim();
    const parentName = String(body.parent_name || '').trim();
    const parentPhone = String(body.parent_phone || '').trim();
    const targetGrade = String(body.target_grade || '').trim();

    if (!applicantName || !parentName || !parentPhone || !targetGrade) {
      return NextResponse.json(
        { success: false, error: 'Applicant name, guardian name, phone, and target class are required.' },
        { status: 400 }
      );
    }

    const cntRes = await query(
      `SELECT COUNT(*)::int AS cnt FROM institutional_admissions WHERE institution_id = $1;`,
      [instId]
    );
    const seq = Number(cntRes[0]?.cnt || 0) + 1;
    const yr = new Date().getFullYear();
    const enquiryNumber = `ENQ-${yr}-${String(seq).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const stage = VALID_STAGES.has(String(body.stage || 'ENQUIRY').toUpperCase())
      ? String(body.stage || 'ENQUIRY').toUpperCase()
      : 'ENQUIRY';

    const inserted = await query(
      `INSERT INTO institutional_admissions (
         institution_id, enquiry_number, applicant_name, dob, gender,
         parent_name, parent_phone, parent_email, target_grade, preferred_section,
         source, stage, priority, previous_school, follow_up_date, notes,
         counselor_id, counselor_name, created_by
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16,
         $17, $18, $17
       )
       RETURNING *, TO_CHAR(dob, 'YYYY-MM-DD') AS dob, TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date;`,
      [
        instId,
        enquiryNumber,
        applicantName,
        body.dob || null,
        body.gender || null,
        parentName,
        parentPhone,
        String(body.parent_email || '').trim().toLowerCase() || null,
        targetGrade,
        String(body.preferred_section || '').trim().toUpperCase() || null,
        String(body.source || 'Walk-In').trim(),
        stage,
        ['HIGH', 'NORMAL', 'LOW'].includes(String(body.priority || 'NORMAL').toUpperCase())
          ? String(body.priority || 'NORMAL').toUpperCase()
          : 'NORMAL',
        String(body.previous_school || '').trim() || null,
        body.follow_up_date || null,
        String(body.notes || '').trim() || null,
        isValidUUID(actor.userId) ? actor.userId : null,
        actor.name || actor.email,
      ]
    );

    return NextResponse.json({ success: true, lead: inserted[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save admission enquiry' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const body = await request.json();
    const id = String(body.id || '').trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid enquiry ID is required.' }, { status: 400 });
    }

    const nextStage =
      body.stage && VALID_STAGES.has(String(body.stage).toUpperCase())
        ? String(body.stage).toUpperCase()
        : null;
    const nextPriority =
      body.priority && ['HIGH', 'NORMAL', 'LOW'].includes(String(body.priority).toUpperCase())
        ? String(body.priority).toUpperCase()
        : null;

    const updated = await query(
      `UPDATE institutional_admissions
       SET
         stage = COALESCE($1, stage),
         priority = COALESCE($2, priority),
         preferred_section = COALESCE($3, preferred_section),
         follow_up_date = COALESCE($4::date, follow_up_date),
         notes = COALESCE($5, notes),
         documents = COALESCE($6::jsonb, documents),
         updated_at = NOW()
       WHERE id = $7 AND institution_id = $8
       RETURNING *, TO_CHAR(dob, 'YYYY-MM-DD') AS dob, TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date;`,
      [
        nextStage,
        nextPriority,
        body.preferred_section !== undefined ? String(body.preferred_section || '').trim().toUpperCase() || null : null,
        body.follow_up_date !== undefined ? body.follow_up_date || null : null,
        body.notes !== undefined ? String(body.notes || '') : null,
        body.documents ? JSON.stringify(body.documents) : null,
        id,
        instId,
      ]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, lead: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update enquiry' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid enquiry ID is required.' }, { status: 400 });
    }

    const deleted = await query(
      `DELETE FROM institutional_admissions WHERE id = $1 AND institution_id = $2 RETURNING id;`,
      [id, instId]
    );
    if (deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Enquiry not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete enquiry' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
