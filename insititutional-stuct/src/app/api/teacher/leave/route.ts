import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');

    let teacher: any = null;
    if (staffId) {
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, leave_details
         FROM institutional_staff
         WHERE id::text = $1 OR staff_code = $1
         LIMIT 1;`,
        [staffId]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      const tenant = await resolveTenant(request);
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, leave_details
         FROM institutional_staff
         WHERE ($1::uuid IS NULL OR institution_id = $1) AND staff_type = 'Teacher'
         ORDER BY full_name ASC
         LIMIT 1;`,
        [tenant.id || null]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    const ld = typeof teacher.leave_details === 'string'
      ? JSON.parse(teacher.leave_details)
      : (teacher.leave_details || {});

    const casualQuota = ld.casual_leave_quota ?? 12;
    const casualTaken = ld.casual_leave_taken ?? 0;
    const casualBalance = ld.casual_leave_balance ?? Math.max(0, casualQuota - casualTaken);

    const earnedQuota = ld.earned_leave_quota ?? 15;
    const earnedTaken = ld.earned_leave_taken ?? 0;
    const earnedBalance = ld.earned_leave_balance ?? Math.max(0, earnedQuota - earnedTaken);

    const medicalQuota = ld.medical_leave_quota ?? 10;
    const medicalTaken = ld.medical_leave_taken ?? 0;
    const medicalBalance = ld.medical_leave_balance ?? Math.max(0, medicalQuota - medicalTaken);

    const totalBalance = casualBalance + earnedBalance + medicalBalance;

    const applications = Array.isArray(ld.applications) ? ld.applications : [];

    return NextResponse.json({
      success: true,
      teacher: {
        id: teacher.id,
        staff_code: teacher.staff_code,
        full_name: teacher.full_name,
        designation: teacher.designation,
        department: teacher.department,
      },
      quota: {
        casual_leave_quota: casualQuota,
        casual_leave_taken: casualTaken,
        casual_leave_balance: casualBalance,
        earned_leave_quota: earnedQuota,
        earned_leave_taken: earnedTaken,
        earned_leave_balance: earnedBalance,
        medical_leave_quota: medicalQuota,
        medical_leave_taken: medicalTaken,
        medical_leave_balance: medicalBalance,
        total_remaining_days: totalBalance,
      },
      leave_balance: casualBalance,
      applications: applications.sort(
        (a: any, b: any) => new Date(b.applied_at || 0).getTime() - new Date(a.applied_at || 0).getTime()
      ),
    });
  } catch (error: any) {
    console.error('Error fetching teacher leave details:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch leave details.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      staff_id,
      teacher_id,
      leave_type, // 'casual' | 'sick' | 'earned'
      start_date,
      end_date,
      days_count,
      reason,
    } = body;

    const targetStaffId = staff_id || teacher_id;
    if (!targetStaffId) {
      return NextResponse.json(
        { success: false, error: 'Staff ID is required.' },
        { status: 400 }
      );
    }

    if (!start_date || !end_date) {
      return NextResponse.json(
        { success: false, error: 'Start date and end date are required.' },
        { status: 400 }
      );
    }

    // Fetch existing teacher
    const existing = await query(
      `SELECT id, institution_id, full_name, email, leave_details
       FROM institutional_staff
       WHERE id::text = $1 OR staff_code = $1
       LIMIT 1;`,
      [targetStaffId]
    );

    if (!existing.length) {
      return NextResponse.json(
        { success: false, error: 'Teacher not found.' },
        { status: 404 }
      );
    }

    const teacher = existing[0];
    let ld = typeof teacher.leave_details === 'string'
      ? JSON.parse(teacher.leave_details)
      : (teacher.leave_details || {});

    const existingApps: any[] = Array.isArray(ld.applications) ? ld.applications : [];

    // Calculate days count if not explicitly passed
    let computedDays = Number(days_count);
    if (!computedDays || isNaN(computedDays) || computedDays <= 0) {
      const start = new Date(start_date).getTime();
      const end = new Date(end_date).getTime();
      const diffMs = Math.max(0, end - start);
      computedDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)) + 1);
    }

    const newApplication = {
      id: `leave-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      leave_type: leave_type || 'casual',
      start_date,
      end_date,
      days_count: computedDays,
      reason: reason || 'Not specified',
      status: 'PENDING',
      applied_at: new Date().toISOString(),
    };

    const updatedApplications = [newApplication, ...existingApps];
    const updatedLeaveDetails = {
      ...ld,
      applications: updatedApplications,
    };

    await query(
      `UPDATE institutional_staff
       SET leave_details = $1, updated_at = NOW()
       WHERE id = $2;`,
      [JSON.stringify(updatedLeaveDetails), teacher.id]
    );

    // Record audit event
    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'LEAVE_APPLICATION_SUBMITTED', 'institutional_staff', $3, $4, 'info', NOW());`,
        [
          teacher.full_name,
          teacher.email,
          teacher.id,
          `${teacher.full_name} submitted ${newApplication.leave_type} leave request for ${newApplication.days_count} day(s)`,
        ]
      );
    } catch {}

    return NextResponse.json({
      success: true,
      message: 'Leave application submitted successfully and queued for administrative review.',
      application: newApplication,
    });
  } catch (error: any) {
    console.error('Error submitting leave application:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to submit leave application.' },
      { status: 500 }
    );
  }
}
