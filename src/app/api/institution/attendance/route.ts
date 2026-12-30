import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const rawDate = String(searchParams.get('date') || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const classIdParam = searchParams.get('class_id');
    const classIdFilter = classIdParam && isValidUUID(classIdParam) ? classIdParam : null;
    const cacheKey = `api_institution_attendance_${instId}_${date}_${classIdFilter || 'all'}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
      const [classes, students, staff, monthlyHistoryRows, dailyHistoryRows] = await Promise.all([
        query(
          `SELECT id, class_grade, section, class_label
           FROM institutional_classes
           WHERE institution_id = $1 AND COALESCE(is_active, true) = true
           ORDER BY class_grade ASC, section ASC;`,
          [instId]
        ),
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
             AND s.deleted_at IS NULL
             AND LOWER(COALESCE(s.status, 'active')) = 'active'
             ${classIdFilter ? 'AND s.class_id = $3::uuid' : ''}
           ORDER BY s.class_grade ASC NULLS LAST, s.section ASC NULLS LAST, s.roll_number ASC NULLS LAST, s.full_name ASC;`,
          classIdFilter ? [instId, date, classIdFilter] : [instId, date]
        ),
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
        ),
        query<{
          month_key: string;
          class_grade: string;
          present_count: string;
          total_count: string;
        }>(
          `SELECT TO_CHAR(r.date, 'YYYY-MM') AS month_key,
                  COALESCE(NULLIF(TRIM(s.class_grade), ''), 'Unassigned') AS class_grade,
                  COUNT(*) FILTER (WHERE UPPER(r.status) IN ('PRESENT', 'LATE', 'EXCUSED'))::text AS present_count,
                  COUNT(*)::text AS total_count
           FROM institutional_attendance_records r
           LEFT JOIN institutional_students s
             ON s.institution_id = r.institution_id AND s.student_code = r.student_code AND s.deleted_at IS NULL
           WHERE r.institution_id = $1
             AND r.date >= (DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 months')
           GROUP BY 1, 2
           ORDER BY 1 ASC;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query<{
          day_key: string;
          class_grade: string;
          present_count: string;
          total_count: string;
        }>(
          `SELECT TO_CHAR(r.date, 'YYYY-MM-DD') AS day_key,
                  COALESCE(NULLIF(TRIM(s.class_grade), ''), 'Unassigned') AS class_grade,
                  COUNT(*) FILTER (WHERE UPPER(r.status) IN ('PRESENT', 'LATE', 'EXCUSED'))::text AS present_count,
                  COUNT(*)::text AS total_count
           FROM institutional_attendance_records r
           LEFT JOIN institutional_students s
             ON s.institution_id = r.institution_id AND s.student_code = r.student_code AND s.deleted_at IS NULL
           WHERE r.institution_id = $1
             AND r.date >= ($2::date - INTERVAL '29 days')
             AND r.date <= $2::date
           GROUP BY 1, 2
           ORDER BY 1 ASC;`,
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

      // Per-class matrix breakdown
      const classMap = new Map<
        string,
        {
          classId: string | null;
          classLabel: string;
          classGrade: string;
          section: string;
          totalStudents: number;
          presentCount: number;
          absentCount: number;
          unmarkedCount: number;
        }
      >();

      for (const c of classes || []) {
        const label = c.class_label || `${c.class_grade || ''}${c.section ? `-${c.section}` : ''}`.trim();
        classMap.set(c.id, {
          classId: c.id,
          classLabel: label || 'Class',
          classGrade: String(c.class_grade || ''),
          section: String(c.section || ''),
          totalStudents: 0,
          presentCount: 0,
          absentCount: 0,
          unmarkedCount: 0,
        });
      }

      for (const s of normalizedStudents) {
        const fallbackKey = `${s.class_grade || 'Unassigned'}::${s.section || ''}`;
        const key = s.class_id && classMap.has(s.class_id) ? s.class_id : fallbackKey;
        if (!classMap.has(key)) {
          classMap.set(key, {
            classId: s.class_id || null,
            classLabel: `${s.class_grade || 'Unassigned'}${s.section ? `-${s.section}` : ''}`,
            classGrade: String(s.class_grade || 'Unassigned'),
            section: String(s.section || ''),
            totalStudents: 0,
            presentCount: 0,
            absentCount: 0,
            unmarkedCount: 0,
          });
        }
        const entry = classMap.get(key)!;
        entry.totalStudents++;
        if (['PRESENT', 'LATE', 'EXCUSED'].includes(s.status)) entry.presentCount++;
        else if (s.status === 'ABSENT') entry.absentCount++;
        else entry.unmarkedCount++;
      }

      const classMatrix = Array.from(classMap.values()).map((c) => {
        const marked = c.presentCount + c.absentCount;
        const rate = marked > 0 ? Math.round((c.presentCount / marked) * 100) : null;
        return { ...c, markedCount: marked, rate };
      });

      const lowAttendanceStudents = normalizedStudents
        .filter((s: any) => s.attendance_percentage !== null && s.attendance_percentage !== undefined && Number(s.attendance_percentage) < 75)
        .sort((a: any, b: any) => Number(a.attendance_percentage) - Number(b.attendance_percentage))
        .slice(0, 8);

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

      return {
        success: true,
        date,
        classes: classes || [],
        students: normalizedStudents,
        staff: normalizedStaff,
        classMatrix,
        lowAttendanceStudents,
        trends: {
          monthly: (monthlyHistoryRows || []).map((r) => ({
            period: r.month_key,
            classGrade: r.class_grade,
            present: Number(r.present_count || 0),
            total: Number(r.total_count || 0),
          })),
          daily: (dailyHistoryRows || []).map((r) => ({
            period: r.day_key,
            classGrade: r.class_grade,
            present: Number(r.present_count || 0),
            total: Number(r.total_count || 0),
          })),
        },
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
      };
    });

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
        'Server-Timing': hit ? 'cache;desc="Distributed Redis / L1 Cache Hit"' : 'db;desc="Attendance query"',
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

    const instRows = await query<{ current_academic_year: string | null }>(
      `SELECT current_academic_year
       FROM institutions WHERE id = $1 LIMIT 1;`,
      [instId]
    );
    const academicYear = instRows[0]?.current_academic_year;
    if (!academicYear) {
      return NextResponse.json({ success: false, error: 'The institution academic year is not configured.' }, { status: 409 });
    }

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
         SET attendance_percentage = (
                SELECT ROUND(
                   (COUNT(*) FILTER (WHERE UPPER(r.status) IN ('PRESENT', 'LATE', 'EXCUSED'))::numeric * 100.0)
                   / NULLIF(COUNT(*), 0),
                   1
                 )
                 FROM institutional_attendance_records r
                 WHERE r.institution_id = $1 AND r.student_code = s.student_code
               ),
              updated_at = NOW()
         WHERE s.institution_id = $1 AND s.id = ANY($2::uuid[]);`,
        [instId, touchedStudentIds]
      );
    }

    await Promise.all([
      invalidateCacheAsync(`api_institution_attendance_${instId}`),
      invalidateCacheAsync(`api_institution_data_${instId}`),
      invalidateCacheAsync(`api_institution_classes_${instId}`),
      invalidateCacheAsync(`api_institution_classes_summary_${instId}`),
      invalidateCacheAsync(`api_institution_classes_telemetry_${instId}`),
      invalidateCacheAsync(`api_institution_students_${instId}`),
      invalidateCacheAsync(`api_institution_analysis_${instId}`),
      invalidateCacheAsync(`api_institution_activity_logs_${instId}`),
      invalidateCacheAsync(`api_teacher_dashboard_${instId}`),
      invalidateCacheAsync(`api_student_attendance_${instId}`),
      invalidateCacheAsync(`api_mobile_bundle_student_${instId}`),
      invalidateCacheAsync(`api_mobile_bundle_faculty_${instId}`),
    ]);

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
