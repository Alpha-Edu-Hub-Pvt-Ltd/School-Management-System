import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Student ID is required' }, { status: 400 });
    }

    const students = await query(
      `
      SELECT 
        id, student_code, full_name, student_email, class_grade, section, roll_number,
        to_char(dob, 'YYYY-MM-DD') as dob, gender, blood_group,
        parent_name, parent_phone, parent_email, emergency_contact, address,
        attendance_percentage, fee_status,
        COALESCE(fee_amount_due, 0) as fee_amount_due,
        COALESCE(fee_amount_paid, 0) as fee_amount_paid,
        COALESCE(fee_history, '[]'::jsonb) as fee_history,
        COALESCE(grievances, '[]'::jsonb) as grievances,
        COALESCE(remarks, '[]'::jsonb) as remarks,
        status, created_at, updated_at
      FROM institutional_students
      WHERE id = $1;
      `,
      [id]
    );

    if (students.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, student: students[0] });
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
    const { id } = params;
    const body = await request.json();

    const existing = await query("SELECT * FROM institutional_students WHERE id = $1;", [id]);
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    const current = existing[0];

    const fullName = body.full_name !== undefined ? body.full_name : current.full_name;
    const studentEmail = body.student_email !== undefined ? body.student_email : current.student_email;
    const studentCode = body.student_code !== undefined ? body.student_code : current.student_code;
    const classGrade = body.class_grade !== undefined ? body.class_grade : current.class_grade;
    const section = body.section !== undefined ? body.section : current.section;
    const rollNumber = body.roll_number !== undefined ? body.roll_number : current.roll_number;
    const dob = body.dob !== undefined ? body.dob : current.dob;
    const gender = body.gender !== undefined ? body.gender : current.gender;
    const bloodGroup = body.blood_group !== undefined ? body.blood_group : current.blood_group;
    const parentName = body.parent_name !== undefined ? body.parent_name : current.parent_name;
    const parentPhone = body.parent_phone !== undefined ? body.parent_phone : current.parent_phone;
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
        updated_at = NOW()
      WHERE id = $23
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
        id,
      ]
    );

    invalidateCache('api_institution_students');
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');

    await logSecurityEvent({
      actorName: 'Institutional Administrator',
      actorEmail: 'admin@apex-international-academy.edu.in',
      action: 'UPDATE_STUDENT_DOSSIER',
      entity: 'institutional_students',
      entityId: id,
      details: `Updated administrative dossier records for ${fullName} (${studentCode})`,
      ciaPillar: 'INTEGRITY',
    });

    return NextResponse.json({ success: true, student: updated[0] });
  } catch (error: any) {
    console.error('Error updating student by ID:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
