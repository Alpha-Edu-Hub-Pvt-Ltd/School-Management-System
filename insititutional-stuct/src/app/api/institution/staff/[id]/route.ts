import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    // Check by staff_code or UUID
    const staffMembers = await query(
      `
      SELECT 
        id, institution_id, staff_code, full_name, email, phone,
        designation, staff_type, department, employment_type,
        to_char(date_joined, 'YYYY-MM-DD') as date_joined_iso,
        to_char(date_joined, 'DD Month YYYY') as date_joined_formatted,
        reporting_to, status, avatar_url, monthly_salary,
        personal_details, employment_details, academic_duties,
        attendance_stats, leave_details, salary_payroll,
        documents, performance, account_access, career_history,
        created_at, updated_at
      FROM institutional_staff
      WHERE staff_code = $1 OR id::text = $1
      LIMIT 1;
      `,
      [id]
    );

    if (!staffMembers || staffMembers.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Staff member not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      staff: staffMembers[0]
    });
  } catch (error: any) {
    console.error('Error fetching staff member profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch staff profile' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const {
      full_name,
      phone,
      email,
      designation,
      department,
      reporting_to,
      monthly_salary,
      status,
    } = body;

    const updated = await query(
      `
      UPDATE institutional_staff
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        email = COALESCE($3, email),
        designation = COALESCE($4, designation),
        department = COALESCE($5, department),
        reporting_to = COALESCE($6, reporting_to),
        monthly_salary = COALESCE($7, monthly_salary),
        status = COALESCE($8, status),
        updated_at = NOW()
      WHERE staff_code = $9 OR id::text = $9
      RETURNING *;
      `,
      [
        full_name,
        phone,
        email,
        designation,
        department,
        reporting_to,
        monthly_salary ? parseFloat(monthly_salary.toString()) : null,
        status,
        id,
      ]
    );

    if (!updated || updated.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Staff member not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      staff: updated[0],
    });
  } catch (error: any) {
    console.error('Error updating staff member:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update staff member' },
      { status: 500 }
    );
  }
}
