import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
import { requireInstitutionFeature } from '@/lib/auth/features';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');

    const auth = await resolveAuthorizedTeacher(
      request,
      staffId,
      'id, institution_id, staff_code, full_name, designation, department, email, phone, leave_details'
    );
    if (!auth.ok) return auth.response;

    const postInstId = (auth.teacher as any)?.institution_id || auth.actor.tenantId;
    if (postInstId) {
      const featureBlocked = await requireInstitutionFeature(postInstId, 'leave_management', 'Leave management');
      if (featureBlocked) return featureBlocked;
    }
    const teacher: any = auth.teacher;

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    const cacheKey = `api_teacher_leave_${teacher.institution_id}_${teacher.id}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 15, async () => {
    const ld = typeof teacher.leave_details === 'string'
      ? JSON.parse(teacher.leave_details)
      : (teacher.leave_details || {});

    const casualQuota = typeof ld.casual_leave_quota === 'number' ? ld.casual_leave_quota : null;
    const casualTaken = typeof ld.casual_leave_taken === 'number' ? ld.casual_leave_taken : 0;
    const casualBalance = typeof ld.casual_leave_balance === 'number'
      ? ld.casual_leave_balance
      : casualQuota !== null
        ? Math.max(0, casualQuota - casualTaken)
        : null;

    const earnedQuota = typeof ld.earned_leave_quota === 'number' ? ld.earned_leave_quota : null;
    const earnedTaken = typeof ld.earned_leave_taken === 'number' ? ld.earned_leave_taken : 0;
    const earnedBalance = typeof ld.earned_leave_balance === 'number'
      ? ld.earned_leave_balance
      : earnedQuota !== null
        ? Math.max(0, earnedQuota - earnedTaken)
        : null;

    const medicalQuota = typeof ld.medical_leave_quota === 'number' ? ld.medical_leave_quota : null;
    const medicalTaken = typeof ld.medical_leave_taken === 'number' ? ld.medical_leave_taken : 0;
    const medicalBalance = typeof ld.medical_leave_balance === 'number'
      ? ld.medical_leave_balance
      : medicalQuota !== null
        ? Math.max(0, medicalQuota - medicalTaken)
        : null;

    const balances = [casualBalance, earnedBalance, medicalBalance].filter((v): v is number => v !== null);
    const totalBalance = balances.length > 0 ? balances.reduce((acc, v) => acc + v, 0) : null;

    const applications = Array.isArray(ld.applications) ? ld.applications : [];

    return {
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
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    console.error('Error fetching teacher leave details:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch leave details.' },
      { status: getHttpErrorStatus(error) }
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
    const auth = await resolveAuthorizedTeacher(
      request,
      targetStaffId,
      'id, institution_id, full_name, email, leave_details'
    );
    if (!auth.ok) return auth.response;

    const postInstId = (auth.teacher as any)?.institution_id || auth.actor.tenantId;
    if (postInstId) {
      const featureBlocked = await requireInstitutionFeature(postInstId, 'leave_management', 'Leave management');
      if (featureBlocked) return featureBlocked;
    }

    if (!start_date || !end_date) {
      return NextResponse.json(
        { success: false, error: 'Start date and end date are required.' },
        { status: 400 }
      );
    }

    const teacher: any = auth.teacher;
    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher not found.' },
        { status: 404 }
      );
    }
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

    void logInstitutionAudit({
      institutionId: teacher.institution_id,
      actorName: teacher.full_name,
      actorEmail: teacher.email,
      action: 'LEAVE_APPLICATION_SUBMITTED',
      entity: 'institutional_staff',
      entityId: teacher.id,
      details: `${teacher.full_name} submitted ${newApplication.leave_type} leave request for ${newApplication.days_count} day(s)`,
      severity: 'info',
      prefixInstitutionInDetails: false,
    });

    invalidateCache(`api_teacher_leave_${teacher.institution_id}_${teacher.id}`);
    invalidateCache(`api_teacher_auth_row_${teacher.institution_id}`);
    invalidateCache(`api_teacher_dashboard_${teacher.institution_id}_${teacher.id}`);

    return NextResponse.json({
      success: true,
      message: 'Leave application submitted successfully and queued for administrative review.',
      application: newApplication,
    });
  } catch (error: any) {
    console.error('Error submitting leave application:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to submit leave application.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
