import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, leaves: [], staff: [] });
    }

    const [leaves, staff] = await Promise.all([
      query(
        `SELECT l.*,
                s.designation as staff_designation,
                s.department as staff_department
         FROM institutional_leave_applications l
         LEFT JOIN institutional_staff s ON l.applicant_type = 'TEACHER' AND s.id = l.applicant_id
         WHERE l.institution_id = $1
         ORDER BY
           CASE WHEN LOWER(COALESCE(l.status, 'pending')) = 'pending' THEN 0 ELSE 1 END,
           l.applied_at DESC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, staff_code, full_name, designation, department
         FROM institutional_staff
         WHERE institution_id = $1 AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json({ success: true, leaves, staff });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to load leaves' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      applicant_id,
      applicant_type = 'TEACHER',
      leave_type = 'Casual Leave',
      start_date,
      end_date,
      reason = '',
    } = body;

    if (!applicant_id || !isValidUUID(applicant_id) || !start_date || !end_date) {
      return NextResponse.json(
        { success: false, error: 'Applicant, start date, and end date are required' },
        { status: 400 }
      );
    }

    const isStudent = String(applicant_type).toUpperCase() === 'STUDENT';
    const personRows = isStudent
      ? await query(
          `SELECT id, full_name, student_code as code FROM institutional_students WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [applicant_id, instId]
        )
      : await query(
          `SELECT id, full_name, staff_code as code FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [applicant_id, instId]
        );

    if (personRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Applicant not found' }, { status: 404 });
    }
    const person = personRows[0];

    const sDate = new Date(start_date);
    const eDate = new Date(end_date);
    const daysCount = Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);

    const inserted = await query(
      `INSERT INTO institutional_leave_applications (
         institution_id, applicant_type, applicant_id, applicant_code, applicant_name,
         leave_type, start_date, end_date, days_count, reason, status, applied_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', NOW())
       RETURNING *;`,
      [
        instId,
        isStudent ? 'STUDENT' : 'TEACHER',
        person.id,
        person.code,
        person.full_name,
        leave_type,
        start_date,
        end_date,
        daysCount,
        reason,
      ]
    );

    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, leave: inserted[0], message: 'Leave submitted' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to submit leave' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, status, remarks = '', reviewed_by = 'Institutional Admin' } = body;

    if (!id || !isValidUUID(id) || !status) {
      return NextResponse.json({ success: false, error: 'Leave ID and status required' }, { status: 400 });
    }

    const normStatus = String(status).toUpperCase();
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(normStatus)) {
      return NextResponse.json({ success: false, error: 'Invalid status' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_leave_applications
       SET status = $1, remarks = $2, reviewed_by = $3
       WHERE id = $4 AND institution_id = $5
       RETURNING *;`,
      [normStatus, remarks, reviewed_by, id, instId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Leave request not found' }, { status: 404 });
    }

    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, leave: updated[0], message: `Leave ${normStatus.toLowerCase()}` });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Update failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
