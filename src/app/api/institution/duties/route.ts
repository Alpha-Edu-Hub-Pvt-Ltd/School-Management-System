import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        duties: [],
        staff: [],
        stats: {
          activeCount: 0,
          staffAssignedCount: 0,
          locationsCovered: 0,
          completionRate: null,
        },
      });
    }

    const [duties, staff] = await Promise.all([
      query(
        `SELECT d.*,
                COALESCE(s.full_name, d.staff_name) AS staff_name,
                COALESCE(s.staff_code, d.staff_code) AS staff_code
         FROM institutional_staff_duties d
         LEFT JOIN institutional_staff s ON s.id = d.staff_id
         WHERE d.institution_id = $1
         ORDER BY
           CASE WHEN LOWER(COALESCE(d.status, 'active')) = 'active' THEN 0 ELSE 1 END,
           d.created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, staff_code, full_name, designation, department
         FROM institutional_staff
         WHERE institution_id = $1 AND LOWER(COALESCE(status, 'active')) = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ),
    ]);

    const activeDuties = (duties || []).filter(
      (d: any) => String(d.status || 'active').toLowerCase() === 'active'
    );
    const completedDuties = (duties || []).filter(
      (d: any) => String(d.status || '').toLowerCase() === 'completed'
    );
    const assignedStaffSet = new Set(
      activeDuties.map((d: any) => String(d.staff_id || '')).filter(Boolean)
    );
    const locationsSet = new Set(
      activeDuties.map((d: any) => String(d.location || '').trim().toLowerCase()).filter(Boolean)
    );
    const completionRate =
      duties.length > 0 ? Math.round((completedDuties.length / duties.length) * 100) : null;

    return NextResponse.json({
      success: true,
      duties: duties || [],
      staff: staff || [],
      stats: {
        activeCount: activeDuties.length,
        staffAssignedCount: assignedStaffSet.size,
        locationsCovered: locationsSet.size,
        completionRate,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load staff duties' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const staffId = String(body.staff_id || '').trim();
    const dutyType = String(body.duty_type || '').trim();
    const location = String(body.location || '').trim();
    const timeSlot = String(body.time_slot || '').trim();
    const frequency = String(body.frequency || 'Daily (Mon – Fri)').trim();

    if (!staffId || !isValidUUID(staffId) || !dutyType || !location || !timeSlot) {
      return NextResponse.json(
        { success: false, error: 'Staff member, duty type, location, and time slot are required' },
        { status: 400 }
      );
    }

    const staffRows = await query<{ id: string; full_name: string; staff_code: string }>(
      `SELECT id, full_name, staff_code
       FROM institutional_staff
       WHERE id = $1 AND institution_id = $2
       LIMIT 1;`,
      [staffId, instId]
    );
    if (staffRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Faculty member not found' }, { status: 404 });
    }
    const faculty = staffRows[0];

    const inserted = await query(
      `INSERT INTO institutional_staff_duties (
         institution_id, staff_id, staff_name, staff_code,
         duty_type, location, time_slot, frequency, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
       RETURNING *;`,
      [instId, faculty.id, faculty.full_name, faculty.staff_code, dutyType, location, timeSlot, frequency]
    );

    await dispatchInstitutionalPush({
      institutionId: instId,
      targetRoles: ['TEACHER'],
      targetUserIds: [faculty.id],
      category: 'circular',
      title: 'New Duty Assigned',
      body: `${dutyType} • ${location} (${timeSlot})`,
      route: '/notices',
      data: { dutyId: inserted[0]?.id },
    }).catch(() => {});

    invalidateCache(`api_institution_duties_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_institution_classes_${instId}`);
    invalidateCache(`api_institution_activity_logs_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);

    return NextResponse.json({
      success: true,
      duty: inserted[0],
      message: `Assigned "${dutyType}" to ${faculty.full_name}`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to assign duty' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const id = String(body.id || '').trim();
    const status = String(body.status || '').trim().toLowerCase();

    if (!id || !isValidUUID(id) || !['active', 'completed'].includes(status)) {
      return NextResponse.json({ success: false, error: 'Valid duty ID and status required' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_staff_duties
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND institution_id = $3
       RETURNING *;`,
      [status, id, instId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Duty not found' }, { status: 404 });
    }

    invalidateCache(`api_institution_duties_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_institution_classes_${instId}`);
    invalidateCache(`api_institution_activity_logs_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    return NextResponse.json({ success: true, duty: updated[0], message: `Duty marked ${status}` });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update duty' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid duty ID required' }, { status: 400 });
    }

    await query(
      `DELETE FROM institutional_staff_duties WHERE id = $1 AND institution_id = $2;`,
      [id, instId]
    );

    invalidateCache(`api_institution_duties_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_institution_classes_${instId}`);
    invalidateCache(`api_institution_activity_logs_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    return NextResponse.json({ success: true, message: 'Duty removed' });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to remove duty' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
