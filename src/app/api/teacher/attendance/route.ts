import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
import { invalidateCacheAsync } from '@/lib/cache';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);

async function getTeacherAssignedGradeSections(
  institutionId: string,
  teacherId: string,
  academicDuties: any
): Promise<Set<string>> {
  const [classes, classSubjects, slots] = await Promise.all([
    query<{
      id: string;
      class_grade: string;
      section: string | null;
      homeroom_teacher_id: string | null;
    }>(
      `SELECT id::text, REGEXP_REPLACE(class_grade, '^Class\\s*', '', 'i') AS class_grade,
              section, homeroom_teacher_id::text
       FROM institutional_classes
       WHERE institution_id = $1::uuid AND is_active = true;`,
      [institutionId]
    ),
    query<{ class_id: string }>(
      `SELECT class_id::text FROM institutional_class_subjects
       WHERE institution_id = $1::uuid AND teacher_id = $2::uuid;`,
      [institutionId, teacherId]
    ).catch(fallbackOnOptionalError([])),
    query<{ grade: string | null; section: string | null }>(
      `SELECT grade, section FROM institutional_timetable_master
       WHERE teacher_id = $1::uuid AND status = 'published';`,
      [teacherId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const classIdSet = new Set(classSubjects.map((r) => String(r.class_id)));
  const allowed = new Set<string>();
  const addKey = (grade: string | null | undefined, section: string | null | undefined) => {
    const g = String(grade || '').replace(/\D/g, '');
    const s = String(section || '').trim().toUpperCase();
    if (g) allowed.add(`${g}|${s}`);
  };

  for (const c of classes) {
    if (c.homeroom_teacher_id === teacherId || classIdSet.has(c.id)) {
      addKey(c.class_grade, c.section);
    }
  }
  for (const slot of slots) {
    addKey(slot.grade, slot.section);
  }
  const duties = typeof academicDuties === 'string'
    ? (() => { try { return JSON.parse(academicDuties); } catch { return {}; } })()
    : (academicDuties || {});
  if (Array.isArray(duties.classes_taught)) {
    for (const raw of duties.classes_taught) {
      const m = String(raw || '').match(/(?:Class\s*)?(\d+)\s*[-\s]*([A-Za-z])?/i);
      if (m?.[1]) addKey(m[1], m[2] || '');
    }
  }
  return allowed;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const staffId = typeof body?.staff_id === 'string' ? body.staff_id.trim() : null;

    const auth = await resolveAuthorizedTeacher<any>(
      request,
      staffId,
      'id, institution_id, academic_duties'
    );
    if (!auth.ok) return auth.response;

    const teacher = auth.teacher;
    if (!teacher || !teacher.institution_id || !isValidUUID(teacher.institution_id)) {
      return NextResponse.json({ success: false, error: 'Teacher record not found.' }, { status: 404 });
    }
    const instId = teacher.institution_id;

    const rawDate = String(body?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return NextResponse.json({ success: false, error: 'A valid date (YYYY-MM-DD) is required.' }, { status: 400 });
    }
    const records = Array.isArray(body?.records) ? body.records : [];
    if (records.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one student attendance record is required.' },
        { status: 400 }
      );
    }

    const instRows = await query<{ current_academic_year: string | null }>(
      `SELECT current_academic_year FROM institutions WHERE id = $1::uuid LIMIT 1;`,
      [instId]
    );
    const academicYear = instRows[0]?.current_academic_year;
    if (!academicYear) {
      return NextResponse.json(
        { success: false, error: 'The institution academic year is not configured.' },
        { status: 409 }
      );
    }

    const studentIds = records
      .map((r: any) => r?.student_id)
      .filter((id: unknown): id is string => typeof id === 'string' && isValidUUID(id));
    if (studentIds.length === 0) {
      return NextResponse.json({ success: false, error: 'Valid student IDs are required.' }, { status: 400 });
    }

    const studentRows = await query<{
      id: string;
      student_code: string;
      class_id: string | null;
      class_grade: string | null;
      section: string | null;
    }>(
      `SELECT id::text, student_code, class_id::text, class_grade, section
       FROM institutional_students
       WHERE deleted_at IS NULL AND institution_id = $1::uuid AND id = ANY($2::uuid[]);`,
      [instId, studentIds]
    );
    if (studentRows.length === 0) {
      return NextResponse.json({ success: false, error: 'No matching students found in this institution.' }, { status: 404 });
    }

    // Restrict faculty actors to students in their assigned classes
    if (auth.actor.role === 'faculty') {
      const allowed = await getTeacherAssignedGradeSections(instId, teacher.id, teacher.academic_duties);
      const unauthorized = studentRows.some((s) => {
        const g = String(s.class_grade || '').replace(/\D/g, '');
        const sec = String(s.section || '').trim().toUpperCase();
        return !allowed.has(`${g}|${sec}`) && !allowed.has(`${g}|`);
      });
      if (unauthorized) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: You can only mark attendance for your assigned classes.' },
          { status: 403 }
        );
      }
    }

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
         VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5::date, $6, 'FULL_DAY', $7, $8)
         ON CONFLICT (institution_id, student_code, date)
         DO UPDATE SET
           student_id = EXCLUDED.student_id,
           class_id = COALESCE(EXCLUDED.class_id, institutional_attendance_records.class_id),
           status = EXCLUDED.status,
           remarks = COALESCE(EXCLUDED.remarks, institutional_attendance_records.remarks),
           academic_year = EXCLUDED.academic_year;`,
        [instId, stu.id, stu.student_code, stu.class_id || null, rawDate, normStatus, remarks, academicYear]
      );
      savedCount++;
      touchedStudentIds.push(stu.id);
    }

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
                 WHERE r.institution_id = $1::uuid AND r.student_code = s.student_code
               ),
              updated_at = NOW()
         WHERE s.institution_id = $1::uuid AND s.id = ANY($2::uuid[]);`,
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
      invalidateCacheAsync(`api_teacher_dashboard_${instId}`),
      invalidateCacheAsync(`api_student_attendance_${instId}`),
      invalidateCacheAsync(`api_mobile_bundle_student_${instId}`),
      invalidateCacheAsync(`api_mobile_bundle_faculty_${instId}`),
    ]);

    return NextResponse.json({
      success: true,
      savedCount,
      date: rawDate,
      message: `Saved attendance for ${savedCount} student(s) on ${rawDate}.`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save attendance.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
