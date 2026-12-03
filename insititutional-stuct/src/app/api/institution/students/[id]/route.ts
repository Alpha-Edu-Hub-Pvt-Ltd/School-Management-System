import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { generateRandomPassword, sendStudentOnboardingEmail } from '@/lib/emailjs';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

function stripPasswordHash<T extends Record<string, any>>(record: T): T {
  if (!record || typeof record !== 'object' || !record.account_access) return record;
  let parsed = record.account_access;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return record;
    }
  }
  if (parsed && typeof parsed === 'object' && 'password_hash' in parsed) {
    const { password_hash: _omitted, ...safeAccess } = parsed;
    return { ...record, account_access: safeAccess };
  }
  return record;
}

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid student UUID is required' }, { status: 400 });
    }

    const students = await query(
      `
      SELECT 
        s.id, s.institution_id, s.student_code, s.full_name, s.student_email, s.class_grade, s.section, s.roll_number,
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
      WHERE s.id = $1;
      `,
      [id]
    );

    if (students.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    const student = students[0];
    if (!auth.actor.isSuperAdmin && student.institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ success: true, student: stripPasswordHash(student) });
  } catch (error: any) {
    console.error('Error fetching student by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid student UUID is required' }, { status: 400 });
    }

    const body = await request.json();

    const existing = await query(
      `SELECT s.*, i.name as institution_name 
       FROM institutional_students s
       LEFT JOIN institutions i ON s.institution_id = i.id
       WHERE s.id = $1;`, 
      [id]
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    const current = existing[0];
    if (!auth.actor.isSuperAdmin && current.institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    // Permanent identity fields are immutable once created
    const fullName = current.full_name || body.full_name;
    const studentEmail = current.student_email || body.student_email;
    const studentCode = current.student_code || body.student_code;
    const classGrade = body.class_grade !== undefined ? body.class_grade : current.class_grade;
    const section = body.section !== undefined ? body.section : current.section;
    const rollNumber = body.roll_number !== undefined ? body.roll_number : current.roll_number;
    const dob = body.dob !== undefined ? body.dob : current.dob;
    const gender = body.gender !== undefined ? body.gender : current.gender;
    const bloodGroup = body.blood_group !== undefined ? body.blood_group : current.blood_group;
    const parentName = current.parent_name || body.parent_name;
    const parentPhone = current.parent_phone || body.parent_phone;
    const parentEmail = body.parent_email !== undefined ? body.parent_email : current.parent_email;
    const emergencyContact = body.emergency_contact !== undefined ? body.emergency_contact : current.emergency_contact;
    const address = body.address !== undefined ? body.address : current.address;
    const feeStatus = body.fee_status !== undefined ? body.fee_status : current.fee_status;
    const feeAmountDue = body.fee_amount_due !== undefined ? parseFloat(body.fee_amount_due) : current.fee_amount_due;
    const feeAmountPaid = body.fee_amount_paid !== undefined ? parseFloat(body.fee_amount_paid) : current.fee_amount_paid;
    const status = body.status !== undefined ? body.status : current.status;
    const attendancePercentage = body.attendance_percentage !== undefined ? parseFloat(body.attendance_percentage) : current.attendance_percentage;

    const feeHistory = body.fee_history !== undefined ? JSON.stringify(body.fee_history) : JSON.stringify(current.fee_history || []);
    const grievances = body.grievances !== undefined ? JSON.stringify(body.grievances) : JSON.stringify(current.grievances || []);
    const remarks = body.remarks !== undefined ? JSON.stringify(body.remarks) : JSON.stringify(current.remarks || []);

    let accountAccess = current.account_access || {};
    if (body.account_access) {
      accountAccess = { ...accountAccess, ...body.account_access };
    }

    // Optional email credential resend trigger from drawer
    if (body.resend_email) {
      const destEmail = (studentEmail || parentEmail || '').trim();
      const rawPass = body.new_password || accountAccess.temporary_password || generateRandomPassword(10);
      const username = accountAccess.login_username || studentCode;
      const passwordHash = await bcrypt.hash(rawPass, 12);

      accountAccess.login_username = username;
      accountAccess.temporary_password = rawPass;
      accountAccess.password_hash = passwordHash;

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
        class_grade = $4,
        section = $5,
        roll_number = $6,
        dob = $7,
        gender = $8,
        blood_group = $9,
        parent_name = $10,
        parent_phone = $11,
        parent_email = $12,
        emergency_contact = $13,
        address = $14,
        fee_status = $15,
        fee_amount_due = $16,
        fee_amount_paid = $17,
        fee_history = $18::jsonb,
        grievances = $19::jsonb,
        remarks = $20::jsonb,
        status = $21,
        attendance_percentage = $22,
        account_access = $23::jsonb,
        updated_at = NOW()
      WHERE id = $24
      RETURNING *;
      `,
      [
        fullName,
        studentEmail,
        studentCode,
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

    invalidateCache('api_institution_students');
    invalidateCache(`api_institution_students_${current.institution_id}`);
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');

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

    return NextResponse.json({ success: true, student: stripPasswordHash(updated[0]) });
  } catch (error: any) {
    console.error('Error updating student by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
