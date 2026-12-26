import { studentStatuses } from '@/lib/auth/account-status';
import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus } from '@/lib/db';
import { withCachedQuery, invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { computeFeeStatus, resolveClassFeeAmount } from '@/lib/feeSync';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  sendStudentOnboardingEmail,
} from '@/lib/emailjs';
import { buildCampusLoginId } from '@/lib/campus-login-id';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowFinance: true,
      allowAdmissions: true,
      allowExamController: true,
    });
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        institution: tenant,
        students: [],
        stats: {
          totalStudents: 0,
          boysCount: 0,
          girlsCount: 0,
          feePaidCount: 0,
          feeDueCount: 0,
          totalDueAmount: 0,
          totalGrievances: 0,
          openGrievances: 0,
          avgAttendance: '0.0%',
        },
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const cacheKey = `api_institution_students_${instId}`;
    const { data: responsePayload, hit } = await withCachedQuery(cacheKey, 30, async () => {
      const students = await query(
        `
        SELECT 
          id, student_code, full_name, student_email, class_id, class_grade, section, roll_number,
          to_char(dob, 'YYYY-MM-DD') as dob, gender, blood_group,
          parent_name, parent_phone, parent_email, emergency_contact, address,
          attendance_percentage, fee_status,
          COALESCE(fee_amount_due, 0) as fee_amount_due,
          COALESCE(fee_amount_paid, 0) as fee_amount_paid,
          COALESCE(fee_history, '[]'::jsonb) as fee_history,
          COALESCE(grievances, '[]'::jsonb) as grievances,
          COALESCE(remarks, '[]'::jsonb) as remarks,
          COALESCE(account_access, '{}'::jsonb) as account_access,
          status, created_at, updated_at
        FROM institutional_students
        WHERE institution_id = $1 AND deleted_at IS NULL
        ORDER BY created_at DESC, full_name ASC;
        `,
        [instId]
      );

      const totalStudents = students.length;
      const boysCount = students.filter(s => s.gender?.toLowerCase() === 'male').length;
      const girlsCount = students.filter(s => s.gender?.toLowerCase() === 'female').length;
      const feePaidCount = students.filter(s => s.fee_status === 'paid' && parseFloat(s.fee_amount_due || 0) <= 0).length;
      const feeDueCount = students.filter(s => s.fee_status !== 'paid' || parseFloat(s.fee_amount_due || 0) > 0).length;
      const totalDueAmount = students.reduce((acc, s) => acc + parseFloat(s.fee_amount_due || 0), 0);
      
      let totalGrievances = 0;
      let openGrievances = 0;
      students.forEach(s => {
        const gList = Array.isArray(s.grievances) ? s.grievances : [];
        totalGrievances += gList.length;
        openGrievances += gList.filter((g: any) => g.status !== 'Resolved').length;
      });

      const avgAttendance = totalStudents > 0 
        ? (students.reduce((acc, s) => acc + parseFloat(s.attendance_percentage || 0), 0) / totalStudents).toFixed(1)
        : '0.0';

      const safeStudents = students.map(sanitizeRecordAccountAccess);

      return {
        success: true,
        institution: tenant,
        students: safeStudents,
        stats: {
          totalStudents,
          boysCount,
          girlsCount,
          feePaidCount,
          feeDueCount,
          totalDueAmount,
          totalGrievances,
          openGrievances,
          avgAttendance: `${avgAttendance}%`,
        }
      };
    });

    return NextResponse.json(responsePayload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
        'Server-Timing': hit
          ? 'cache;desc="Distributed Redis / L1 Cache Hit"'
          : 'db;desc="Database Query Roundtrip"',
      },
    });
  } catch (error: any) {
    console.error('Error fetching students:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch students' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const body = await request.json();
    const {
      full_name,
      student_email,
      class_id = null,
      class_grade = null,
      section = null,
      roll_number = null,
      dob = null,
      gender = null,
      blood_group = null,
      parent_name,
      parent_phone,
      parent_email = null,
      emergency_contact = null,
      address = null,
      fee_status,
      fee_amount_due = 0,
      fee_amount_paid = 0,
    } = body;

    if (!full_name?.trim() || !student_email?.trim() || !parent_name?.trim() || !parent_phone?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Full name, email, guardian name, and guardian phone are required.' },
        { status: 400 }
      );
    }

    const cleanParentName = parent_name.trim();
    const cleanParentPhone = parent_phone.trim();

    const yearPrefix = new Date().getFullYear().toString().slice(-2);
    const seqRes = await query(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(
                MAX(
                  CASE
                    WHEN student_code ~ $2 THEN SUBSTRING(student_code FROM LENGTH($3) + 1)::int
                    ELSE NULL
                  END
                ),
                100
              ) AS max_num
       FROM institutional_students
       WHERE institution_id = $1;`,
      [instId, `^${yearPrefix}[0-9]+$`, yearPrefix]
    );
    const countBasedNext = parseInt(String(seqRes[0]?.cnt || 0), 10) + 101;
    const maxBasedNext = parseInt(String(seqRes[0]?.max_num || 100), 10) + 1;
    const nextNum = Math.max(countBasedNext, maxBasedNext);
    const student_code = body.student_code ? String(body.student_code).trim() : `${yearPrefix}${nextNum}`;

    const dupCodeCheck = await query(
      `SELECT id FROM institutional_students WHERE institution_id = $1 AND LOWER(student_code) = LOWER($2) LIMIT 1;`,
      [instId, student_code]
    );
    if (dupCodeCheck.length > 0) {
      return NextResponse.json(
        { success: false, error: `Registration ID "${student_code}" is already assigned to another student in this institution.` },
        { status: 409 }
      );
    }
    const assignedRoll = roll_number ? String(roll_number).trim() : null;
    const cleanPersonalEmail = student_email.trim().toLowerCase();
    const assignedEmail = cleanPersonalEmail;

    // Generate secure random temporary credentials for student
    const rawPassword = body.password || generateRandomPassword(10);
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const login_username = buildCampusLoginId(student_code, tenant);

    const account_access: Record<string, any> = {
      login_username,
      password_hash: passwordHash,
      must_change_password: true,
      credentials_dispatched: false,
      email_dispatched: false,
      email_dispatched_at: null,
      email_status: 'pending',
      created_at: new Date().toISOString(),
    };

    let resolvedClassId: string | null = class_id && isValidUUID(class_id) ? class_id : null;
    let resolvedGrade = class_grade ?? '';
    let resolvedSection = section ?? '';

    if (resolvedClassId) {
      const clsRows = await query(
        `SELECT id, class_grade, section FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [resolvedClassId, instId]
      );
      if (clsRows[0]) {
        resolvedGrade = clsRows[0].class_grade;
        resolvedSection = clsRows[0].section;
      } else {
        resolvedClassId = null;
      }
    }

    let resolvedFeePaid = Math.max(0, parseFloat(fee_amount_paid) || 0);
    let resolvedFeeDue = Math.max(0, parseFloat(fee_amount_due) || 0);
    if (resolvedFeeDue === 0 && resolvedFeePaid === 0 && (resolvedClassId || resolvedGrade)) {
      const classFee = await resolveClassFeeAmount({
        instId,
        classId: resolvedClassId,
        classGrade: resolvedGrade,
      });
      if (classFee && classFee > 0) {
        resolvedFeeDue = classFee;
      }
    }
    const resolvedFeeStatus = fee_status
      ? String(fee_status).toLowerCase()
      : computeFeeStatus({ feeAmountDue: resolvedFeeDue, feeAmountPaid: resolvedFeePaid });

    const client = await getDbPool().connect();
    let insertedStudent;
    try {
      await client.query('BEGIN');
      const res = await client.query(
        `
        INSERT INTO institutional_students (
          institution_id, student_code, full_name, student_email, class_id, class_grade, section, roll_number,
          dob, gender, blood_group, parent_name, parent_phone, parent_email, emergency_contact, address, fee_status,
          fee_amount_due, fee_amount_paid, fee_history, grievances, remarks,
          attendance_percentage, status, account_access, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 100.0, 'active', $20, NOW(), NOW())
        RETURNING *;
        `,
        [
          instId,
          student_code,
          full_name,
          assignedEmail,
          resolvedClassId,
          resolvedGrade,
          resolvedSection,
          assignedRoll,
          dob,
          gender,
          blood_group,
          cleanParentName,
          cleanParentPhone,
          parent_email,
          emergency_contact || parent_phone,
          address,
          resolvedFeeStatus,
          resolvedFeeDue,
          resolvedFeePaid,
          JSON.stringify(account_access),
        ]
      );
      insertedStudent = res.rows[0];
      // Update student_count in institutions table
      await client.query(
        `UPDATE institutions
         SET student_count = (SELECT COUNT(*) FROM institutional_students WHERE institution_id = $1 AND deleted_at IS NULL)
         WHERE id = $1;`,
        [instId]
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    // Determine target recipient Gmail for credentials
    // Priority: entered student personal Gmail -> parent email
    const candidateEmail = cleanPersonalEmail || (parent_email || '').trim();
    const hasValidDeliveryTarget = candidateEmail && candidateEmail.includes('@') && !candidateEmail.endsWith('@student.alphaeduhub.com') && !candidateEmail.includes('example.com');

    if (hasValidDeliveryTarget) {
      try {
        const emailResult = await sendStudentOnboardingEmail({
          toName: full_name,
          toEmail: candidateEmail,
          username: login_username,
          password: rawPassword,
          registrationNumber: student_code,
          institutionName: tenant.name,
          classGrade: class_grade || undefined,
          section: section || undefined,
          rollNumber: assignedRoll || undefined,
          parentName: parent_name,
        });

        if (emailResult.success) {
          account_access.credentials_dispatched = true;
          account_access.email_dispatched = true;
          account_access.email_dispatched_at = new Date().toISOString();
          account_access.email_status = 'delivered';
        } else {
          account_access.email_status = emailResult.message;
        }

        await query(
          `UPDATE institutional_students SET account_access = $1 WHERE id = $2;`,
          [JSON.stringify(account_access), insertedStudent.id]
        );
      } catch (emailErr: any) {
        console.error('Failed to dispatch student credentials email:', emailErr);
        account_access.email_status = `Failed: ${emailErr?.message || 'SMTP delivery issue'}`;
        await query(
          `UPDATE institutional_students SET account_access = $1 WHERE id = $2;`,
          [JSON.stringify(account_access), insertedStudent.id]
        );
      }
    }

    // Invalidate affected caches immediately
    invalidateCache(`api_institution_students_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache('api_institution_students');
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);

    await logSecurityEvent({
      actorName: 'Institutional Administrator',
      actorEmail: tenant.domain || 'admin@institution.edu.in',
      action: 'ENROLL_STUDENT',
      entity: 'institutional_students',
      details: `Enrolled new student ${full_name} (${student_code}) into class ${class_grade}-${section} with credentials`,
      ciaPillar: 'INTEGRITY',
      institutionId: instId,
    });

    return NextResponse.json({
      success: true,
      student: sanitizeRecordAccountAccess({
        ...insertedStudent,
        account_access,
      }),
      credentials: {
        username: login_username,
        temporary_password: rawPassword,
        registration_number: student_code,
        email_dispatched: account_access.email_dispatched,
        email_status: account_access.email_status,
        target_email: candidateEmail || '',
      },
      message: `Student ${full_name} successfully admitted.`,
    });
  } catch (error: any) {
    console.error('Error admitting student:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to admit student' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized institution tenant' }, { status: 401 });
    }

    const body = await request.json();
    const { action, student_ids = [] } = body;

    if (!Array.isArray(student_ids) || student_ids.length === 0) {
      return NextResponse.json({ success: false, error: 'student_ids array is required' }, { status: 400 });
    }

    const validIds = student_ids.filter((id: string) => isValidUUID(id));
    if (validIds.length === 0) {
      return NextResponse.json({ success: false, error: 'No valid student IDs provided' }, { status: 400 });
    }

    if (action === 'bulk_class_change') {
      let targetClassId: string | null = body.class_id && isValidUUID(body.class_id) ? body.class_id : null;
      let targetGrade: string | null = body.class_grade || null;
      let targetSection: string | null = body.section || null;

      if (targetClassId) {
        const clsRows = await query(
          `SELECT id, class_grade, section FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [targetClassId, instId]
        );
        if (clsRows.length === 0) {
          return NextResponse.json({ success: false, error: 'Selected class not found for this institution' }, { status: 404 });
        }
        targetGrade = clsRows[0].class_grade;
        targetSection = clsRows[0].section;
      }

      if (!targetGrade) {
        return NextResponse.json({ success: false, error: 'class_id or class_grade is required' }, { status: 400 });
      }
      await query(
        `UPDATE institutional_students 
         SET class_id = COALESCE($1::uuid, class_id),
             class_grade = $2,
             section = COALESCE($3, section),
             updated_at = NOW()
         WHERE institution_id = $4 AND id = ANY($5::uuid[]);`,
        [targetClassId, targetGrade, targetSection, instId, validIds]
      );
      if (targetClassId) {
        await query(
          `UPDATE institutional_class_enrollments
           SET status = 'ARCHIVED', updated_at = NOW()
           WHERE institution_id = $1 AND student_id = ANY($2::uuid[]) AND status = 'ACTIVE' AND class_id <> $3::uuid;`,
          [instId, validIds, targetClassId]
        ).catch(() => {});

        const instYearRes = await query<{ current_academic_year: string | null }>(
          `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
          [instId]
        );
        const activeYear = instYearRes[0]?.current_academic_year || '2026-2027';
        for (const sid of validIds) {
          await query(
            `INSERT INTO institutional_class_enrollments (
               institution_id, class_id, student_id, academic_year, status, accepted_at
             )
             VALUES ($1, $2, $3, $4, 'ACTIVE', NOW())
             ON CONFLICT (institution_id, class_id, student_id, academic_year)
             DO UPDATE SET status = 'ACTIVE', accepted_at = NOW(), updated_at = NOW();`,
            [instId, targetClassId, sid, activeYear]
          ).catch(() => {});
        }
      }
      const classFee = await resolveClassFeeAmount({
        instId,
        classId: targetClassId,
        classGrade: targetGrade,
      });
      if (classFee && classFee > 0) {
        await query(
          `UPDATE institutional_students
           SET fee_amount_due = $1,
               fee_status = 'due',
               updated_at = NOW()
           WHERE institution_id = $2
             AND id = ANY($3::uuid[])
             AND COALESCE(fee_amount_paid, 0) = 0
             AND COALESCE(fee_amount_due, 0) = 0;`,
          [classFee, instId, validIds]
        );
      }
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache('api_institution_students');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      invalidateCache(`api_institution_classes_${instId}`);
      invalidateCache('api_institution_classes');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      invalidateCache(`api_mobile_bundle_faculty_${instId}`);
      return NextResponse.json({ 
        success: true, 
        message: `Successfully transferred ${validIds.length} students to ${targetGrade}${targetSection ? ` - ${targetSection}` : ''}.` 
      });
    }

    if (action === 'bulk_group_assign') {
      const { group_tag } = body;
      if (!group_tag) {
        return NextResponse.json({ success: false, error: 'group_tag is required' }, { status: 400 });
      }
      await query(
        `UPDATE institutional_students 
         SET remarks = remarks || jsonb_build_array(jsonb_build_object('type', 'group_tag', 'tag', $1::text, 'assigned_at', NOW()::text)),
             updated_at = NOW()
         WHERE institution_id = $2 AND id = ANY($3::uuid[]) AND deleted_at IS NULL;`,
        [group_tag, instId, validIds]
      );
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache('api_institution_students');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      return NextResponse.json({ 
        success: true, 
        message: `Assigned House/Group "${group_tag}" to ${validIds.length} students.` 
      });
    }

    if (action === 'bulk_fee_update') {
      const { fee_status, fee_amount_due } = body;
      const cleanFeeStatus = fee_status || 'unpaid';
      const cleanDue = parseFloat(fee_amount_due ?? 0) || 0;
      await query(
        `UPDATE institutional_students 
         SET fee_status = $1, fee_amount_due = $2, updated_at = NOW()
         WHERE institution_id = $3 AND id = ANY($4::uuid[]);`,
        [cleanFeeStatus, cleanDue, instId, validIds]
      );
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache('api_institution_students');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      return NextResponse.json({ 
        success: true, 
        message: `Updated fee status to "${cleanFeeStatus}" for ${validIds.length} students.` 
      });
    }

    if (action === 'bulk_status_change') {
      const { status } = body;
      if (!studentStatuses.includes(status)) {
        return NextResponse.json({ success: false, error: 'Invalid student status' }, { status: 400 });
      }
      const cleanStatus = status;
      await query(
        `UPDATE institutional_students 
         SET status = $1, updated_at = NOW()
         WHERE institution_id = $2 AND id = ANY($3::uuid[]) AND deleted_at IS NULL;`,
        [cleanStatus, instId, validIds]
      );
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache('api_institution_students');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      return NextResponse.json({ 
        success: true, 
        message: `Updated status to "${cleanStatus}" for ${validIds.length} students.` 
      });
    }

    if (action === 'bulk_resend_credentials') {
      const targets = await query(
        `SELECT id, full_name, student_code, class_grade, section, roll_number, parent_name, student_email, parent_email, account_access
         FROM institutional_students
         WHERE institution_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL;`,
        [instId, validIds]
      );

      let dispatchedCount = 0;
      for (const stu of targets) {
        const destEmail = (stu.student_email || stu.parent_email || '').trim().toLowerCase();
        if (destEmail && destEmail.includes('@') && !destEmail.includes('example.com')) {
          const acc = { ...(stu.account_access || {}) };
          const rawPass = generateRandomPassword(10);
          const passwordHash = await bcrypt.hash(rawPass, 12);
          const username = buildCampusLoginId(stu.student_code, tenant);
          
          try {
            const emailResult = await sendStudentOnboardingEmail({
              toName: stu.full_name,
              toEmail: destEmail,
              username,
              password: rawPass,
              registrationNumber: stu.student_code,
              institutionName: tenant.name,
              classGrade: stu.class_grade,
              section: stu.section,
              rollNumber: stu.roll_number || '1',
              parentName: stu.parent_name,
            });

            if (emailResult.success) {
              dispatchedCount++;
              delete acc.temporary_password;
              acc.password_hash = passwordHash;
              acc.must_change_password = true;
              acc.credentials_dispatched = true;
              acc.email_dispatched = true;
              acc.email_dispatched_at = new Date().toISOString();
              acc.email_status = 'delivered';
              acc.login_username = username;
              await query(
                `UPDATE institutional_students SET account_access = $1 WHERE id = $2;`,
                [JSON.stringify(acc), stu.id]
              );
            }
          } catch (e) {
            console.error(`Error sending email to ${stu.full_name}:`, e);
          }
        }
      }

      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache('api_institution_students');
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      return NextResponse.json({ 
        success: true, 
        message: `Dispatched Gmail credentials to ${dispatchedCount} of ${validIds.length} students.` 
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown bulk action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error performing bulk student action:', error);
    return NextResponse.json({ success: false, error: error.message || 'Bulk operation failed' }, { status: getHttpErrorStatus(error) });
  }
}
