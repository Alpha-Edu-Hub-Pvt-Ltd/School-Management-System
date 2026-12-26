import { studentStatuses } from '@/lib/auth/account-status';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import { computeFeeStatus, resolveClassFeeAmount } from '@/lib/feeSync';
import { generateRandomPassword, sendStudentOnboardingEmail } from '@/lib/emailjs';
import {
  authenticateRequest as authenticateGuardRequest,
  requireSuperAdminOrInstitutionAdmin,
} from '@/lib/auth/guards';
import { authenticateRequest } from '@/lib/mobile-api';
import { isValidUUID } from '@/lib/tenant';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

const EDITABLE_STUDENT_ACCOUNT_ACCESS_KEYS = new Set([
  'portal_enabled',
  'app_enabled',
  'notes',
  'is_active',
  'status',
  'email_verified',
  'last_contacted_at',
]);

function isValidStrongPassword(value: string): boolean {
  return (
    value.length >= 8 &&
    value.length <= 128 &&
    /[A-Za-z]/.test(value) &&
    /[0-9]/.test(value)
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid student UUID is required' }, { status: 400 });
    }

    const adminAuth = await requireSuperAdminOrInstitutionAdmin(request);
    const guardActor = adminAuth.ok ? null : await authenticateGuardRequest(request);
    const mobileAuth = adminAuth.ok || guardActor ? null : await authenticateRequest(request);
    const isSelfStudent =
      (Boolean(guardActor) && guardActor?.role === 'student' && guardActor.userId === id) ||
      (Boolean(mobileAuth) && mobileAuth?.role === 'STUDENT' && mobileAuth.userId === id);

    if (!adminAuth.ok && !isSelfStudent) {
      return adminAuth.response;
    }
    const tenantScope = adminAuth.ok
      ? (adminAuth.actor.isSuperAdmin ? null : adminAuth.actor.tenantId)
      : (guardActor?.tenantId || mobileAuth?.tenantId || null);

    const students = await query(
      `
      SELECT 
        s.id, s.institution_id, s.student_code, s.full_name, s.student_email, s.class_id, s.class_grade, s.section, s.roll_number,
        to_char(s.dob, 'YYYY-MM-DD') as dob, s.gender, s.blood_group,
        s.parent_name, s.parent_phone, s.parent_email, s.emergency_contact, s.address,
        s.attendance_percentage, s.fee_status,
        COALESCE(s.fee_amount_due, 0) as fee_amount_due,
        COALESCE(s.fee_amount_paid, 0) as fee_amount_paid,
        COALESCE(s.fee_history, '[]'::jsonb) as fee_history,
        COALESCE(s.grievances, '[]'::jsonb) as grievances,
        COALESCE(s.remarks, '[]'::jsonb) as remarks,
        COALESCE(s.account_access, '{}'::jsonb) as account_access,
        s.status, s.created_at, s.updated_at,
        i.name as institution_name
      FROM institutional_students s
      LEFT JOIN institutions i ON s.institution_id = i.id
      WHERE s.id = $1 AND s.deleted_at IS NULL\n        AND ($2::text IS NULL OR s.institution_id::text = $2::text);
      `,
      [id, tenantScope]
    );

    if (students.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    const student = students[0];
    if (adminAuth.ok) {
      if (!adminAuth.actor.isSuperAdmin && student.institution_id !== adminAuth.actor.tenantId) {
        return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
      }
    } else if ((guardActor?.tenantId || mobileAuth?.tenantId) && student.institution_id !== (guardActor?.tenantId || mobileAuth?.tenantId)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const [feeReceipts, feeStructureRows] = await Promise.all([
      query(
        `SELECT id, receipt_number, title, term, payment_date, payment_mode,
                transaction_id, amount_paid, payment_status, breakdown, academic_year, created_at
         FROM institutional_fee_receipts
         WHERE institution_id = $1 AND student_id = $2
         ORDER BY payment_date DESC, created_at DESC;`,
        [student.institution_id, id]
      ),
      query(
        `SELECT fs.*, c.class_label, c.section
         FROM institutional_fee_structures fs
         LEFT JOIN institutional_classes c ON c.id = fs.class_id
         WHERE fs.institution_id = $1
           AND (
             ($2::uuid IS NOT NULL AND fs.class_id = $2::uuid)
             OR ($3::text IS NOT NULL AND LOWER(TRIM(fs.class_grade)) = LOWER(TRIM($3::text)))
           )
         ORDER BY CASE WHEN fs.class_id = $2::uuid THEN 0 ELSE 1 END, fs.created_at DESC
         LIMIT 1;`,
        [student.institution_id, student.class_id || null, student.class_grade || null]
      ),
    ]);

    const legacyHistory = Array.isArray(student.fee_history) ? student.fee_history : [];
    const seenKeys = new Set<string>();
    const mergedHistory: any[] = [];

    for (const r of feeReceipts || []) {
      const key = String(r.receipt_number || r.id || '');
      if (key) seenKeys.add(key);
      mergedHistory.push({
        id: r.id,
        receipt_number: r.receipt_number,
        title: r.title || 'Fee Payment',
        term: r.term || null,
        amount: Number(r.amount_paid || 0),
        amount_paid: Number(r.amount_paid || 0),
        payment_mode: r.payment_mode || 'Online',
        transaction_id: r.transaction_id || null,
        status: r.payment_status || 'PAID',
        date: r.payment_date || r.created_at,
        created_at: r.created_at,
        breakdown: r.breakdown || {},
      });
    }

    for (const h of legacyHistory) {
      const key = String(h?.receipt_number || h?.id || '');
      if (key && seenKeys.has(key)) continue;
      mergedHistory.push(h);
    }

    const receiptsPaidTotal = mergedHistory
      .filter((entry) => {
        const st = String(entry?.status || 'PAID').toUpperCase();
        return st !== 'FAILED' && st !== 'PENDING';
      })
      .reduce((sum, entry) => sum + Number(entry?.amount_paid ?? entry?.amount ?? 0), 0);

    const dbPaid = Number(student.fee_amount_paid || 0);
    const reconciledPaid = Math.max(dbPaid, receiptsPaidTotal);
    const classStructure = feeStructureRows[0] || null;
    const structureTotal = classStructure ? Number(classStructure.total_annual_fee || 0) : null;
    const reconciledDue =
      structureTotal !== null && structureTotal > 0
        ? Math.max(0, structureTotal - reconciledPaid)
        : Math.max(0, Number(student.fee_amount_due || 0) - Math.max(0, reconciledPaid - dbPaid));
    const reconciledStatus = computeFeeStatus({
      feeAmountDue: reconciledDue,
      feeAmountPaid: reconciledPaid,
    });

    return NextResponse.json({
      success: true,
      student: sanitizeRecordAccountAccess({
        ...student,
        fee_amount_paid: reconciledPaid,
        fee_amount_due: reconciledDue,
        fee_status: reconciledStatus,
        fee_history: mergedHistory,
        fee_receipts: feeReceipts || [],
        class_fee_structure: classStructure,
      }),
    });
  } catch (error: any) {
    console.error('Error fetching student by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid student UUID is required' }, { status: 400 });
    }

    const body = await request.json();
    if (body.status !== undefined && !studentStatuses.includes(body.status)) {
      return NextResponse.json({ success: false, error: 'Invalid student status' }, { status: 400 });
    }

    const tenantScope = auth.actor.isSuperAdmin ? null : auth.actor.tenantId;
    const existing = await query(
      `SELECT s.*, i.name as institution_name 
       FROM institutional_students s
       LEFT JOIN institutions i ON s.institution_id = i.id
       WHERE s.id = $1 AND s.deleted_at IS NULL
         AND ($2::text IS NULL OR s.institution_id::text = $2::text);`,
      [id, tenantScope]
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    const current = existing[0];
    if (!auth.actor.isSuperAdmin && current.institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    // Full name & registration code stay immutable; allow correcting student login/delivery Gmail
    const fullName = current.full_name || body.full_name;
    let studentEmail = current.student_email;
    if (body.student_email !== undefined) {
      const normalizedEmail = String(body.student_email || '').trim().toLowerCase();
      if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return NextResponse.json(
          { success: false, error: 'Please provide a valid student email address.' },
          { status: 400 }
        );
      }
      studentEmail = normalizedEmail;
    }
    const studentCode = current.student_code || body.student_code;
    let classId = current.class_id || null;
    let classGrade = body.class_grade !== undefined ? body.class_grade : current.class_grade;
    let section = body.section !== undefined ? body.section : current.section;

    if (body.class_id !== undefined) {
      if (body.class_id && isValidUUID(body.class_id)) {
        const clsRows = await query(
          `SELECT id, class_grade, section FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [body.class_id, current.institution_id]
        );
        if (clsRows[0]) {
          classId = clsRows[0].id;
          classGrade = clsRows[0].class_grade;
          section = clsRows[0].section;
        }
      } else if (body.class_id === null || body.class_id === '') {
        classId = null;
      }
    }
    const rollNumber = body.roll_number !== undefined ? body.roll_number : current.roll_number;
    const dob = body.dob !== undefined ? body.dob : current.dob;
    const gender = body.gender !== undefined ? body.gender : current.gender;
    const bloodGroup = body.blood_group !== undefined ? body.blood_group : current.blood_group;
    const parentName = current.parent_name || body.parent_name;
    const parentPhone = current.parent_phone || body.parent_phone;
    const parentEmail = body.parent_email !== undefined ? body.parent_email : current.parent_email;
    const emergencyContact = body.emergency_contact !== undefined ? body.emergency_contact : current.emergency_contact;
    const address = body.address !== undefined ? body.address : current.address;
    let feeAmountDue = body.fee_amount_due !== undefined ? Math.max(0, parseFloat(body.fee_amount_due) || 0) : Number(current.fee_amount_due || 0);
    const feeAmountPaid = body.fee_amount_paid !== undefined ? Math.max(0, parseFloat(body.fee_amount_paid) || 0) : Number(current.fee_amount_paid || 0);

    const classChanged = classId !== current.class_id || classGrade !== current.class_grade;
    if (classChanged && body.fee_amount_due === undefined && feeAmountDue === 0 && feeAmountPaid === 0 && (classId || classGrade)) {
      const classFee = await resolveClassFeeAmount({
        instId: current.institution_id,
        classId,
        classGrade,
      });
      if (classFee && classFee > 0) {
        feeAmountDue = classFee;
      }
    }

    const feeStatus = body.fee_status !== undefined
      ? body.fee_status
      : (body.fee_amount_due !== undefined || body.fee_amount_paid !== undefined || classChanged)
        ? computeFeeStatus({ feeAmountDue, feeAmountPaid })
        : current.fee_status;
    const status = body.status !== undefined ? body.status : current.status;
    const attendancePercentage = body.attendance_percentage !== undefined ? parseFloat(body.attendance_percentage) : current.attendance_percentage;

    const feeHistory = body.fee_history !== undefined ? JSON.stringify(body.fee_history) : JSON.stringify(current.fee_history || []);
    const grievances = body.grievances !== undefined ? JSON.stringify(body.grievances) : JSON.stringify(current.grievances || []);
    const remarks = body.remarks !== undefined ? JSON.stringify(body.remarks) : JSON.stringify(current.remarks || []);

    let accountAccess = { ...(current.account_access || {}) };
    if (body.account_access && typeof body.account_access === 'object' && !Array.isArray(body.account_access)) {
      for (const [key, value] of Object.entries(body.account_access)) {
        if (EDITABLE_STUDENT_ACCOUNT_ACCESS_KEYS.has(key)) {
          accountAccess[key] = value;
        }
      }
    }
    delete accountAccess.temporary_password;

    // Optional email credential resend trigger from drawer: always re-generate & re-hash
    if (body.resend_email) {
      if (body.new_password !== undefined && body.new_password !== null && body.new_password !== '') {
        if (typeof body.new_password !== 'string' || !isValidStrongPassword(body.new_password)) {
          return NextResponse.json(
            {
              success: false,
              error: 'Password must be 8–128 characters and include at least one letter and one number.',
            },
            { status: 400 }
          );
        }
      }
      const destEmail = (studentEmail || parentEmail || '').trim().toLowerCase();
      const rawPass = body.new_password || generateRandomPassword(12);
      const username = studentCode;
      const passwordHash = await bcrypt.hash(rawPass, 12);

      accountAccess.login_username = username;
      accountAccess.password_hash = passwordHash;
      accountAccess.must_change_password = true;
      delete accountAccess.temporary_password;

      if (destEmail && destEmail.includes('@') && !destEmail.includes('example.com')) {
        try {
          const emailRes = await sendStudentOnboardingEmail({
            toName: fullName,
            toEmail: destEmail,
            username,
            password: rawPass,
            registrationNumber: studentCode,
            institutionName: current.institution_name || 'Alpha Edu Hub',
            classGrade,
            section,
            rollNumber: rollNumber || '1',
            parentName,
          });

          if (emailRes.success) {
            accountAccess.credentials_dispatched = true;
            accountAccess.email_dispatched = true;
            accountAccess.email_dispatched_at = new Date().toISOString();
            accountAccess.email_status = 'delivered';
          } else {
            accountAccess.email_status = emailRes.message;
          }
        } catch (err: any) {
          accountAccess.email_status = `Failed: ${err.message}`;
        }
      }
    }

    const updated = await query(
      `
      UPDATE institutional_students
      SET
        full_name = $1,
        student_email = $2,
        student_code = $3,
        class_id = $4,
        class_grade = $5,
        section = $6,
        roll_number = $7,
        dob = $8,
        gender = $9,
        blood_group = $10,
        parent_name = $11,
        parent_phone = $12,
        parent_email = $13,
        emergency_contact = $14,
        address = $15,
        fee_status = $16,
        fee_amount_due = $17,
        fee_amount_paid = $18,
        fee_history = $19::jsonb,
        grievances = $20::jsonb,
        remarks = $21::jsonb,
        status = $22,
        attendance_percentage = $23,
        account_access = $24::jsonb,
        updated_at = NOW()
      WHERE id = $25 AND deleted_at IS NULL
      RETURNING *;
      `,
      [
        fullName,
        studentEmail,
        studentCode,
        classId,
        classGrade,
        section,
        rollNumber,
        dob,
        gender,
        bloodGroup,
        parentName,
        parentPhone,
        parentEmail,
        emergencyContact,
        address,
        feeStatus,
        feeAmountDue,
        feeAmountPaid,
        feeHistory,
        grievances,
        remarks,
        status,
        attendancePercentage,
        JSON.stringify(accountAccess),
        id,
      ]
    );

    if (classChanged) {
      await query(
        `UPDATE institutional_class_enrollments
         SET status = 'ARCHIVED', updated_at = NOW()
         WHERE student_id = $1 AND institution_id = $2 AND status = 'ACTIVE'
           AND ($3::uuid IS NULL OR class_id <> $3::uuid);`,
        [id, current.institution_id, classId || null]
      ).catch(() => {});

      if (classId) {
        const instYearRes = await query<{ current_academic_year: string | null }>(
          `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
          [current.institution_id]
        );
        const activeYear = instYearRes[0]?.current_academic_year || '2026-2027';
        await query(
          `INSERT INTO institutional_class_enrollments (
             institution_id, class_id, student_id, academic_year, roll_number, status,
             accepted_at, fee_amount_paid, fee_amount_due, fee_status
           )
           VALUES ($1, $2, $3, $4, $5, 'ACTIVE', NOW(), $6, $7, $8)
           ON CONFLICT (institution_id, class_id, student_id, academic_year)
           DO UPDATE SET
             status = 'ACTIVE',
             roll_number = COALESCE(EXCLUDED.roll_number, institutional_class_enrollments.roll_number),
             fee_amount_paid = EXCLUDED.fee_amount_paid,
             fee_amount_due = EXCLUDED.fee_amount_due,
             fee_status = EXCLUDED.fee_status,
             updated_at = NOW();`,
          [current.institution_id, classId, id, activeYear, rollNumber || null, feeAmountPaid, feeAmountDue, feeStatus]
        ).catch(() => {});
      }
    } else {
      await query(
        `UPDATE institutional_class_enrollments
         SET fee_amount_paid = $1, fee_amount_due = $2, fee_status = $3, updated_at = NOW()
         WHERE student_id = $4 AND institution_id = $5 AND status = 'ACTIVE';`,
        [feeAmountPaid, feeAmountDue, feeStatus, id, current.institution_id]
      );
    }

    invalidateCache('api_institution_students');
    invalidateCache(`api_institution_students_${current.institution_id}`);
    invalidateCache('api_institution_classes');
    invalidateCache(`api_institution_classes_${current.institution_id}`);
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');
    invalidateCache(`api_mobile_bundle_student_${current.institution_id}_${id}`);
    invalidateCache('api_mobile_bundle_faculty_');

    await logSecurityEvent({
      actorName: auth.actor.isSuperAdmin ? 'Super Administrator' : 'Institutional Administrator',
      actorEmail: auth.actor.email,
      action: 'UPDATE_STUDENT_DOSSIER',
      entity: 'institutional_students',
      entityId: id,
      details: `Updated administrative dossier records for ${fullName} (${studentCode})`,
      ciaPillar: 'INTEGRITY',
      institutionId: current.institution_id,
    });

    return NextResponse.json({ success: true, student: sanitizeRecordAccountAccess(updated[0]) });
  } catch (error: any) {
    console.error('Error updating student by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid student UUID is required' }, { status: 400 });
    }

    // Only an institution administrator can remove students from their directory.
    if (auth.actor.role !== 'institution_admin' || !auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const tenantId = auth.actor.tenantId;

    // Soft-delete student to preserve historical fee, attendance, and exam records
    const archived = await query(
      `UPDATE institutional_students
       SET deleted_at = NOW(),
           status = 'archived',
           updated_at = NOW()
       WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL
       RETURNING id, full_name, student_code;`,
      [id, tenantId]
    );
    if (archived.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    // Revoke active refresh and push tokens for the archived student account
    await query(
      `DELETE FROM refresh_tokens WHERE user_id::text = $1 AND tenant_id::text = $2;`,
      [id, tenantId]
    ).catch(fallbackOnOptionalError(undefined));
    await query(
      `DELETE FROM user_push_tokens WHERE user_id::text = $1 AND institution_id::text = $2;`,
      [id, tenantId]
    ).catch(fallbackOnOptionalError(undefined));

    await logSecurityEvent({
      action: 'STUDENT_ARCHIVED',
      actorName: auth.actor.name || 'Institution Admin',
      actorEmail: auth.actor.email || 'unknown',
      entity: 'institutional_students',
      entityId: id,
      institutionId: tenantId,
      ciaPillar: 'INTEGRITY',
      severity: 'info',
      details: `Archived student ${archived[0].student_code || id} (soft delete; history preserved)`,
    }).catch(() => {});

    for (const prefix of ['api_institution_', 'api_teacher_', 'api_dashboard', 'dashboard_', 'api_mobile_bundle_']) {
      invalidateCache(prefix);
    }
    return NextResponse.json({ success: true, deleted: true, archived: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Could not archive student' }, { status: getHttpErrorStatus(error) });
  }
}
