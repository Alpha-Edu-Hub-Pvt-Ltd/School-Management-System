import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        date: new Date().toISOString().slice(0, 10),
        classes: [],
        students: [],
        staff: [],
        summary: {
          totalStudents: 0,
          markedStudents: 0,
          presentStudents: 0,
          absentStudents: 0,
          unmarkedStudents: 0,
          studentAttendanceRate: null,
          totalStaff: 0,
          staffOnDuty: 0,
          staffOnLeave: 0,
          staffAttendanceRate: null,
        },
      });
    }

    const { searchParams } = new URL(request.url);
    const rawDate = String(searchParams.get('date') || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const classIdParam = searchParams.get('class_id');
    const classIdFilter = classIdParam && isValidUUID(classIdParam) ? classIdParam : null;

    const [classes, students, staff] = await Promise.all([
      query(
        `SELECT id, class_grade, section, class_label
         FROM institutional_classes
         WHERE institution_id = $1 AND COALESCE(is_active, true) = true
         ORDER BY class_grade ASC, section ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT s.id, s.student_code, s.full_name, s.class_id, s.class_grade, s.section,
                s.roll_number, s.attendance_percentage,
                r.status AS marked_status,
                r.remarks AS attendance_remarks,
                r.created_at AS marked_at
         FROM institutional_students s
         LEFT JOIN institutional_attendance_records r
           ON r.institution_id = s.institution_id
          AND r.student_code = s.student_code
          AND r.date = $2::date
         WHERE s.institution_id = $1
           AND LOWER(COALESCE(s.status, 'active')) = 'active'
           ${classIdFilter ? 'AND s.class_id = $3::uuid' : ''}
         ORDER BY s.class_grade ASC NULLS LAST, s.section ASC NULLS LAST, s.roll_number ASC NULLS LAST, s.full_name ASC;`,
        classIdFilter ? [instId, date, classIdFilter] : [instId, date]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT st.id, st.staff_code, st.full_name, st.designation, st.department,
                l.id AS leave_id, l.leave_type, l.reason AS leave_reason
         FROM institutional_staff st
         LEFT JOIN institutional_leave_applications l
           ON l.institution_id = st.institution_id
          AND l.applicant_type = 'TEACHER'
          AND l.applicant_id = st.id
          AND UPPER(COALESCE(l.status, '')) = 'APPROVED'
          AND $2::date BETWEEN l.start_date::date AND l.end_date::date
         WHERE st.institution_id = $1
           AND LOWER(COALESCE(st.status, 'active')) = 'active'
         ORDER BY st.full_name ASC;`,
        [instId, date]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const normalizedStudents = (students || []).map((s: any) => ({
      ...s,
      status: s.marked_status ? String(s.marked_status).toUpperCase() : 'UNMARKED',
      marked_at: s.marked_at || null,
    }));

    const normalizedStaff = (staff || []).map((st: any) => ({
      ...st,
      status: st.leave_id ? 'ON_LEAVE' : 'ON_DUTY',
    }));

    const totalStudents = normalizedStudents.length;
    const markedStudentsList = normalizedStudents.filter((s: any) => s.status !== 'UNMARKED');
    const presentStudents = normalizedStudents.filter((s: any) =>
      ['PRESENT', 'LATE', 'EXCUSED'].includes(s.status)
    ).length;
    const absentStudents = normalizedStudents.filter((s: any) => s.status === 'ABSENT').length;
    const unmarkedStudents = totalStudents - markedStudentsList.length;
    const studentAttendanceRate =
      markedStudentsList.length > 0
        ? Math.round((presentStudents / markedStudentsList.length) * 100)
        : null;

    const totalStaff = normalizedStaff.length;
    const staffOnLeave = normalizedStaff.filter((s: any) => s.status === 'ON_LEAVE').length;
    const staffOnDuty = totalStaff - staffOnLeave;
    const staffAttendanceRate =
      totalStaff > 0 ? Math.round((staffOnDuty / totalStaff) * 100) : null;

    return NextResponse.json({
      success: true,
      date,
      classes: classes || [],
      students: normalizedStudents,
      staff: normalizedStaff,
      summary: {
        totalStudents,
        markedStudents: markedStudentsList.length,
        presentStudents,
        absentStudents,
        unmarkedStudents,
        studentAttendanceRate,
        totalStaff,
        staffOnDuty,
        staffOnLeave,
        staffAttendanceRate,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load attendance' },
      { status: getHttpErrorStatus(error) }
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
    const rawDate = String(body.date || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const records = Array.isArray(body.records) ? body.records : [];

    if (records.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one student attendance record is required' },
        { status: 400 }
      );
    }

    const instRows = await query<{ current_academic_year: string }>(
      `SELECT COALESCE(current_academic_year, '2026-2027') AS current_academic_year
       FROM institutions WHERE id = $1 LIMIT 1;`,
      [instId]
    ).catch(fallbackOnOptionalError([{ current_academic_year: '2026-2027' }]));
    const academicYear = instRows[0]?.current_academic_year || '2026-2027';

    const studentIds = records
      .map((r: any) => r?.student_id)
      .filter((id: unknown): id is string => typeof id === 'string' && isValidUUID(id));

    if (studentIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Valid student IDs are required' },
        { status: 400 }
      );
    }

    const studentRows = await query<{
      id: string;
      student_code: string;
      class_id: string | null;
    }>(
      `SELECT id, student_code, class_id
       FROM institutional_students
       WHERE deleted_at IS NULL AND institution_id = $1 AND id = ANY($2::uuid[]);`,
      [instId, studentIds]
    );
    const stuMap = new Map(studentRows.map((s) => [s.id, s]));

    let savedCount = 0;
    const touchedStudentIds: string[] = [];

    for (const rec of records) {
      const stu = stuMap.get(String(rec?.student_id || ''));
      if (!stu || !stu.student_code) continue;

      const normStatus = String(rec?.status || '').toUpperCase();
      if (!VALID_STATUSES.has(normStatus)) continue;

      const remarks = rec?.remarks ? String(rec.remarks).trim().slice(0, 250) : null;
      await query(
        `INSERT INTO institutional_attendance_records (
           institution_id, student_id, student_code, class_id, date, status, session, remarks, academic_year
         )
         VALUES ($1, $2, $3, $4, $5::date, $6, 'FULL_DAY', $7, $8)
         ON CONFLICT (institution_id, student_code, date)
         DO UPDATE SET
           student_id = EXCLUDED.student_id,
           class_id = COALESCE(EXCLUDED.class_id, institutional_attendance_records.class_id),
           status = EXCLUDED.status,
           remarks = COALESCE(EXCLUDED.remarks, institutional_attendance_records.remarks),
           academic_year = EXCLUDED.academic_year;`,
        [instId, stu.id, stu.student_code, stu.class_id || null, date, normStatus, remarks, academicYear]
      );
      savedCount++;
      touchedStudentIds.push(stu.id);
    }

    // Recompute rolling attendance_percentage for updated students
    if (touchedStudentIds.length > 0) {
      await query(
        `UPDATE institutional_students s
         SET attendance_percentage = COALESCE(
               (
                 SELECT ROUND(
                   (COUNT(*) FILTER (WHERE UPPER(r.status) IN ('PRESENT', 'LATE', 'EXCUSED'))::numeric * 100.0)
                   / NULLIF(COUNT(*), 0),
                   1
                 )
                 FROM institutional_attendance_records r
                 WHERE r.institution_id = $1 AND r.student_code = s.student_code
               ),
               100.0
             ),
             updated_at = NOW()
         WHERE s.institution_id = $1 AND s.id = ANY($2::uuid[]);`,
        [instId, touchedStudentIds]
      ).catch(fallbackOnOptionalError([]));
    }

    invalidateCache('api_institution_');
    invalidateCache('api_teacher_');
    invalidateCache('api_dashboard');

    return NextResponse.json({
      success: true,
      savedCount,
      date,
      message: `Saved attendance for ${savedCount} student(s) on ${date}`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save attendance' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
