import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { logInstitutionAudit } from '@/lib/audit';
import { ensureCanonicalSubject } from '@/lib/subjects';

import {
  computeFeeStatus,
  resolveClassFeeAmount,
  syncClassFeeStructureToStudents,
} from '@/lib/feeSync';

export const dynamic = 'force-dynamic';

function invalidateTenantClassCaches(instId: string) {
  invalidateCache(`api_institution_classes_${instId}`);
  invalidateCache(`api_institution_classes_summary_${instId}`);
  invalidateCache(`api_institution_classes_telemetry_${instId}`);
  invalidateCache(`api_institution_data_${instId}`);
  invalidateCache(`api_institution_students_${instId}`);
  invalidateCache(`api_institution_timetable_${instId}`);
  invalidateCache(`api_institution_analysis_${instId}`);
  invalidateCache(`api_institution_activity_logs_${instId}`);
  invalidateCache(`students:${instId}`);
}

function invalidateTenantTeacherAndMobileCaches(instId: string) {
  invalidateCache(`api_teacher_dashboard_${instId}`);
  invalidateCache(`api_teacher_auth_row_${instId}`);
  invalidateCache(`api_teacher_timetable_${instId}`);
  invalidateCache(`api_mobile_bundle_student_${instId}`);
  invalidateCache(`api_mobile_bundle_faculty_${instId}`);
}

/** Normalize user-supplied grade ("10", "10th", "class 10", "nursery", "lkg") -> canonical label. */
function normalizeCanonicalGrade(raw: string): string {
  const cleaned = String(raw || '').trim();
  const lower = cleaned.toLowerCase();
  if (lower === 'nursery' || lower === 'nur') return 'Nursery';
  if (lower === 'lkg' || lower === 'l.k.g') return 'LKG';
  if (lower === 'ukg' || lower === 'u.k.g') return 'UKG';
  const numMatch = cleaned.match(/^(?:class\s*)?(\d+)(?:st|nd|rd|th)?$/i);
  if (numMatch) {
    return `Class ${numMatch[1]}`;
  }
  return cleaned;
}

function normalizeGradeBare(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/^Class\s*/i, '')
    .trim()
    .toLowerCase();
}

function matchesClassAssignment(assignment: any, cls: any): boolean {
  if (assignment.class_id && cls.id && assignment.class_id === cls.id) return true;
  if (!assignment.class_id) {
    const ag = normalizeGradeBare(assignment.class_grade);
    const cg = normalizeGradeBare(cls.class_grade);
    const as = String(assignment.section || '').trim().toUpperCase();
    const cs = String(cls.section || '').trim().toUpperCase();
    if (ag && cg && ag === cg && (!as || as === cs)) return true;
  }
  return false;
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowFinance: true,
      allowAdmissions: true,
      allowExamController: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const url = new URL(request.url);
    const isSummary = url.searchParams.get('summary') === '1' || url.searchParams.get('view') === 'summary';
    const isTelemetryOnly = url.searchParams.get('telemetry') === '1' || url.searchParams.get('view') === 'telemetry';
    const scopedClassId = url.searchParams.get('classId')?.trim() || '';

    if (isSummary) {
      const summaryKey = `api_institution_classes_summary_${instId}`;
      const { data: summaryPayload, hit: summaryHit } = await withCachedQuery(summaryKey, 30, async () => {
        const [instRow, classes, classSubjects, studentCounts] = await Promise.all([
          query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
          query(
            `SELECT c.*,
                    s.full_name as homeroom_teacher_name,
                    s.staff_code as homeroom_teacher_code,
                    s.email as homeroom_teacher_email
             FROM institutional_classes c
             LEFT JOIN institutional_staff s ON s.id = c.homeroom_teacher_id
             WHERE c.institution_id = $1 AND COALESCE(c.is_active, true) = true
             ORDER BY c.class_grade ASC, c.section ASC;`,
            [instId]
          ),
          query(
            `SELECT cs.class_id, s.name as subject_name
             FROM institutional_class_subjects cs
             JOIN institutional_subjects s ON s.id = cs.subject_id
             WHERE cs.institution_id = $1
             ORDER BY s.name ASC;`,
            [instId]
          ),
          query<{ class_id: string | null; count: string }>(
            `SELECT class_id::text, COUNT(*)::text AS count
             FROM institutional_students
             WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active' AND class_id IS NOT NULL
             GROUP BY class_id;`,
            [instId]
          ),
        ]);

        const subjectsByClass = new Map<string, string[]>();
        for (const row of classSubjects) {
          const cid = String(row.class_id || '');
          if (!cid) continue;
          const list = subjectsByClass.get(cid) || [];
          if (row.subject_name) list.push(row.subject_name);
          subjectsByClass.set(cid, list);
        }
        const countByClass = new Map<string, number>();
        for (const row of studentCounts) {
          if (row.class_id) countByClass.set(String(row.class_id), parseInt(row.count, 10) || 0);
        }

        return {
          success: true,
          currentAcademicYear: instRow[0]?.current_academic_year || '',
          classes: (classes || []).map((c: any) => ({
            ...c,
            subjects: subjectsByClass.get(String(c.id)) || [],
            student_count: countByClass.get(String(c.id)) || 0,
          })),
        };
      });

      return NextResponse.json(summaryPayload, {
        headers: { 'X-Cache': summaryHit ? 'HIT' : 'MISS' },
      });
    }

    if (isTelemetryOnly) {
      const validClassScope = scopedClassId && isValidUUID(scopedClassId) ? scopedClassId : '';
      const telemetryKey = `api_institution_classes_telemetry_${instId}_${validClassScope || 'all'}`;
      const { data: telemetryPayload, hit: telemetryHit } = await withCachedQuery(telemetryKey, 30, async () => {
        const [students, attendanceRows, examMarksRows, studentLeavesRows, auditLogsRows] = await Promise.all([
          query(
            validClassScope
              ? `SELECT id, student_code, full_name FROM institutional_students WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active' AND class_id = $2::uuid;`
              : `SELECT id, student_code, full_name FROM institutional_students WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active';`,
            validClassScope ? [instId, validClassScope] : [instId]
          ),
          query(
            `SELECT COALESCE(student_id::text, '') AS student_id_text,
                    COALESCE(student_code, '') AS student_code,
                    date::text AS date_text,
                    UPPER(COALESCE(status, '')) AS status
             FROM institutional_attendance_records
             WHERE institution_id = $1
             ORDER BY date DESC, created_at DESC
             LIMIT 2500;`,
            [instId]
          ),
          query(
            `SELECT id,
                    COALESCE(student_id::text, '') AS student_id_text,
                    COALESCE(student_code, '') AS student_code,
                    exam_id, subject, subject_id,
                    marks_obtained AS obtained_marks, max_marks, passing_marks,
                    percentage, grade, is_pass, COALESCE(is_absent, false) AS is_absent, status, updated_at
             FROM institutional_exam_marks
             WHERE institution_id = $1;`,
            [instId]
          ),
          query(
            `SELECT id,
                    COALESCE(applicant_id::text, '') AS applicant_id_text,
                    COALESCE(applicant_code, '') AS applicant_code,
                    applicant_name, leave_type, start_date, end_date, days_count, reason,
                    LOWER(COALESCE(status, 'pending')) AS status, applied_at, reviewed_by, remarks
             FROM institutional_leave_applications
             WHERE institution_id = $1 AND LOWER(COALESCE(applicant_type, '')) = 'student'
             ORDER BY CASE WHEN LOWER(COALESCE(status, 'pending')) = 'pending' THEN 0 ELSE 1 END, applied_at DESC
             LIMIT 300;`,
            [instId]
          ),
          query(
            `SELECT id, actor_name, action, entity, entity_id, details, severity, created_at
             FROM audit_logs
             WHERE details LIKE $1
             ORDER BY created_at DESC
             LIMIT 60;`,
            [`[${instId}]%`]
          ),
        ]);

        const studentIdSet = new Set<string>();
        const studentByCode = new Map<string, string>();
        for (const s of students || []) {
          studentIdSet.add(s.id);
          if (s.student_code) studentByCode.set(String(s.student_code).trim().toUpperCase(), s.id);
        }
        const resolveStuKey = (idText?: string, codeText?: string): string | null => {
          if (idText && studentIdSet.has(idText)) return idText;
          const c = String(codeText || '').trim().toUpperCase();
          return c ? studentByCode.get(c) || null : null;
        };

        const resolvedExamMarks = (examMarksRows || [])
          .map((em: any) => {
            const sid = resolveStuKey(em.student_id_text, em.student_code);
            return sid ? { ...em, student_id: sid } : null;
          })
          .filter(Boolean);

        const resolvedStudentLeaves = (studentLeavesRows || [])
          .map((lv: any) => {
            const sid = resolveStuKey(lv.applicant_id_text, lv.applicant_code);
            return sid ? { ...lv, student_id: sid } : null;
          })
          .filter(Boolean);

        const resolvedAttendanceRecords: any[] = [];
        for (const ar of attendanceRows || []) {
          const sid = resolveStuKey(ar.student_id_text, ar.student_code);
          if (sid && ar.date_text) {
            resolvedAttendanceRecords.push({ student_id: sid, date: ar.date_text, status: ar.status });
          }
        }

        return {
          success: true,
          studentExamMarks: resolvedExamMarks,
          studentLeaves: resolvedStudentLeaves,
          attendanceRecords: resolvedAttendanceRecords.slice(0, 2500),
          auditLogs: (auditLogsRows || []).map((al: any) => ({
            ...al,
            details: String(al.details || '').replace(`[${instId}] `, ''),
          })),
        };
      });

      return NextResponse.json(telemetryPayload, {
        headers: { 'X-Cache': telemetryHit ? 'HIT' : 'MISS' },
      });
    }

    const cacheKey = `api_institution_classes_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
    const [
      instRow,
      classes,
      students,
      teachers,
      enrollments,
      invitations,
      feeStructures,
      periodSlots,
      timetableSlots,
      subjectsCatalog,
      classSubjects,
      staffSubjectsRows,
      attendanceRows,
      assignmentsRows,
      submissionRows,
      examMarksRows,
      studentLeavesRows,
      examinationsRows,
      auditLogsRows,
    ] = await Promise.all([
      query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
      query(
        `SELECT c.*,
                s.full_name as homeroom_teacher_name,
                s.staff_code as homeroom_teacher_code,
                s.email as homeroom_teacher_email
         FROM institutional_classes c
         LEFT JOIN institutional_staff s ON s.id = c.homeroom_teacher_id
         WHERE c.institution_id = $1 AND COALESCE(c.is_active, true) = true
         ORDER BY c.class_grade ASC, c.section ASC;`,
        [instId]
      ),
      query(
        `SELECT id, student_code, full_name, student_email, parent_name, parent_phone,
                class_id, class_grade, section, roll_number, status, gender,
                attendance_percentage, fee_status,
                COALESCE(fee_amount_due, 0) as fee_amount_due,
                COALESCE(fee_amount_paid, 0) as fee_amount_paid,
                COALESCE(grievances, '[]'::jsonb) as grievances,
                COALESCE(remarks, '[]'::jsonb) as remarks
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ),
      query(
        `SELECT id, staff_code, full_name, email, phone, designation, department, academic_duties, status
         FROM institutional_staff
         WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ),
      query(
        `SELECT e.*, st.full_name as student_name, st.student_code, st.student_email
         FROM institutional_class_enrollments e
         JOIN institutional_students st ON st.id = e.student_id AND st.institution_id = e.institution_id
         WHERE e.institution_id = $1 AND st.deleted_at IS NULL
         ORDER BY e.roll_number ASC NULLS LAST, st.full_name ASC;`,
        [instId]
      ),
      query(
        `SELECT inv.*
         FROM institutional_class_invitations inv
         WHERE inv.institution_id = $1
         ORDER BY inv.created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT * FROM institutional_fee_structures WHERE institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT id, slot_order, label, start_time, end_time, is_break, break_name
         FROM institutional_period_slots
         WHERE institution_id = $1
         ORDER BY slot_order ASC;`,
        [instId]
      ),
      query(
        `SELECT id, class_id, class_name, grade, section, room_number,
                day_of_week, period_number, start_time, end_time,
                subject, subject_id, teacher_id, teacher_name, is_break, status
         FROM institutional_timetable_master
         WHERE institution_id = $1
         ORDER BY day_of_week ASC, period_number ASC;`,
        [instId]
      ),
      query(
        `SELECT id, name, code, category, default_max_marks, default_passing_marks
         FROM institutional_subjects
         WHERE institution_id = $1 AND is_active = true
         ORDER BY name ASC;`,
        [instId]
      ),
      query(
        `SELECT cs.*, s.name as subject_name, s.code as subject_code, s.category,
                st.full_name as resolved_teacher_name
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         LEFT JOIN institutional_staff st ON st.id = cs.teacher_id
         WHERE cs.institution_id = $1
         ORDER BY s.name ASC;`,
        [instId]
      ),
      query(
        `SELECT staff_id, subject_id, max_periods_per_week
         FROM institutional_staff_subjects
         WHERE institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT COALESCE(student_id::text, '') AS student_id_text,
                COALESCE(student_code, '') AS student_code,
                date::text AS date_text,
                UPPER(COALESCE(status, '')) AS status,
                created_at
         FROM institutional_attendance_records
         WHERE institution_id = $1
         ORDER BY date DESC, created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, class_id, class_grade, section, title, subject, assignment_type,
                assigned_date, due_date, max_marks, status, academic_year
         FROM institutional_assignments
         WHERE institution_id = $1
         ORDER BY COALESCE(due_date, created_at::date) DESC NULLS LAST, created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT s.assignment_id,
                COALESCE(s.student_id, '') AS student_id_text,
                COALESCE(s.student_code, '') AS student_code,
                s.status,
                s.obtained_marks,
                s.max_marks,
                s.submitted_at,
                s.graded_at
         FROM institutional_assignment_submissions s
         WHERE s.institution_id = $1
         ORDER BY s.submitted_at DESC NULLS LAST;`,
        [instId]
      ),
      query(
        `SELECT id,
                COALESCE(student_id::text, '') AS student_id_text,
                COALESCE(student_code, '') AS student_code,
                exam_id,
                subject,
                subject_id,
                marks_obtained AS obtained_marks,
                max_marks,
                passing_marks,
                percentage,
                grade,
                is_pass,
                COALESCE(is_absent, false) AS is_absent,
                status,
                updated_at
         FROM institutional_exam_marks
         WHERE institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT id,
                COALESCE(applicant_id::text, '') AS applicant_id_text,
                COALESCE(applicant_code, '') AS applicant_code,
                applicant_name,
                leave_type,
                start_date,
                end_date,
                days_count,
                reason,
                LOWER(COALESCE(status, 'pending')) AS status,
                applied_at,
                reviewed_by,
                remarks
         FROM institutional_leave_applications
         WHERE institution_id = $1 AND LOWER(COALESCE(applicant_type, '')) = 'student'
         ORDER BY
           CASE WHEN LOWER(COALESCE(status, 'pending')) = 'pending' THEN 0 ELSE 1 END,
           applied_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, title, academic_year, term, phase, target_grades, sections, subjects,
                status, start_date, end_date, published_at, COALESCE(is_locked, false) AS is_locked
         FROM institutional_examinations
         WHERE institution_id = $1
         ORDER BY created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, actor_name, action, entity, entity_id, details, severity, created_at
         FROM audit_logs
         WHERE details LIKE $1
         ORDER BY created_at DESC
         LIMIT 60;`,
        [`[${instId}]%`]
      ),
    ]);

    const activeAcademicYear = instRow[0]?.current_academic_year || '';

    // Lookup helpers so telemetry merges cleanly by either student.id OR student.student_code
    const studentByCode = new Map<string, string>();
    (students || []).forEach((s: any) => {
      if (s.student_code) studentByCode.set(String(s.student_code).trim().toUpperCase(), s.id);
    });
    const resolveStuKey = (idText?: string, codeText?: string): string | null => {
      if (idText && students.some((s: any) => s.id === idText)) return idText;
      const c = String(codeText || '').trim().toUpperCase();
      return c ? studentByCode.get(c) || null : null;
    };

    // 1. Attendance per student
    const attendanceMap = new Map<string, { total: number; present: number; absent: number; leave: number; lastDate: string | null; lastStatus: string | null; seenDates: Set<string> }>();
    (attendanceRows || []).forEach((ar: any) => {
      const sid = resolveStuKey(ar.student_id_text, ar.student_code);
      if (!sid) return;
      if (!attendanceMap.has(sid)) {
        attendanceMap.set(sid, { total: 0, present: 0, absent: 0, leave: 0, lastDate: ar.date_text || null, lastStatus: ar.status || null, seenDates: new Set() });
      }
      const bucket = attendanceMap.get(sid)!;
      const dedupKey = ar.date_text || `${bucket.total}`;
      if (bucket.seenDates.has(dedupKey)) return;
      bucket.seenDates.add(dedupKey);
      if (['PRESENT', 'LATE'].includes(ar.status)) {
        bucket.total += 1;
        bucket.present += 1;
      } else if (ar.status === 'ABSENT') {
        bucket.total += 1;
        bucket.absent += 1;
      } else if (ar.status === 'LEAVE') {
        bucket.total += 1;
        bucket.leave += 1;
      }
    });

    // 2. Assignment submissions per student (deduped per assignment_id)
    const activeAssignments = (assignmentsRows || []).filter(
      (a: any) => !a.academic_year || a.academic_year === activeAcademicYear
    );
    const submissionsByStudent = new Map<string, Map<string, any>>();
    (submissionRows || []).forEach((sub: any) => {
      const sid = resolveStuKey(sub.student_id_text, sub.student_code);
      if (!sid || !sub.assignment_id) return;
      if (!submissionsByStudent.has(sid)) submissionsByStudent.set(sid, new Map());
      const stuSubs = submissionsByStudent.get(sid)!;
      if (!stuSubs.has(sub.assignment_id)) stuSubs.set(sub.assignment_id, sub);
    });

    // 3. Exam marks per student (exclude absent from avg percentage, preserve full details for export)
    const examsMap = new Map<string, { examIds: Set<string>; graded: number; passed: number; pctSum: number; pctCount: number }>();
    const resolvedExamMarks: any[] = [];
    (examMarksRows || []).forEach((em: any) => {
      const sid = resolveStuKey(em.student_id_text, em.student_code);
      if (!sid) return;
      resolvedExamMarks.push({ ...em, student_id: sid });
      if (em.is_absent) return;
      if (!examsMap.has(sid)) examsMap.set(sid, { examIds: new Set(), graded: 0, passed: 0, pctSum: 0, pctCount: 0 });
      const bucket = examsMap.get(sid)!;
      if (em.exam_id) bucket.examIds.add(String(em.exam_id));
      bucket.graded += 1;
      if (em.is_pass) bucket.passed += 1;
      if (em.percentage !== null && em.percentage !== undefined && !Number.isNaN(Number(em.percentage))) {
        bucket.pctSum += Number(em.percentage);
        bucket.pctCount += 1;
      }
    });

    // 4. Leave requests per student
    const leavesMap = new Map<string, { pending: number; approved: number }>();
    const resolvedStudentLeaves: any[] = [];
    (studentLeavesRows || []).forEach((lv: any) => {
      const sid = resolveStuKey(lv.applicant_id_text, lv.applicant_code);
      if (!sid) return;
      resolvedStudentLeaves.push({ ...lv, student_id: sid });
      if (!leavesMap.has(sid)) leavesMap.set(sid, { pending: 0, approved: 0 });
      const bucket = leavesMap.get(sid)!;
      if (lv.status === 'pending') bucket.pending += 1;
      else if (lv.status === 'approved') bucket.approved += 1;
    });

    // Assignment submission stats
    const submissionCountByAssign = new Map<string, { total: number; graded: number }>();
    (submissionRows || []).forEach((sub: any) => {
      if (!sub.assignment_id) return;
      const aid = String(sub.assignment_id);
      if (!submissionCountByAssign.has(aid)) submissionCountByAssign.set(aid, { total: 0, graded: 0 });
      const b = submissionCountByAssign.get(aid)!;
      b.total += 1;
      if (String(sub.status || '').toLowerCase() === 'graded' || sub.graded_at) b.graded += 1;
    });

    // Resolved recent daily attendance entries
    const resolvedAttendanceRecords: any[] = [];
    (attendanceRows || []).forEach((ar: any) => {
      const sid = resolveStuKey(ar.student_id_text, ar.student_code);
      if (!sid || !ar.date_text) return;
      resolvedAttendanceRecords.push({
        student_id: sid,
        date: ar.date_text,
        status: ar.status,
      });
    });

    const enrichedStudents = (students || []).map((st: any) => {
      const att = attendanceMap.get(st.id);
      const computedAttPct = att && att.total > 0
        ? Math.round((att.present / att.total) * 1000) / 10
        : (st.attendance_percentage !== null && st.attendance_percentage !== undefined && st.attendance_percentage !== ''
            ? Math.round(Number(st.attendance_percentage) * 10) / 10
            : null);

      const stuSubMap = submissionsByStudent.get(st.id);
      const stuSubs = stuSubMap ? Array.from(stuSubMap.values()) : [];
      const gradedSubs = stuSubs.filter((x: any) => String(x.status || '').toLowerCase() === 'graded' || x.graded_at);
      const scoredSubs = stuSubs.filter((x: any) => x.obtained_marks !== null && x.obtained_marks !== undefined && Number(x.max_marks || 0) > 0);
      const avgAssignPct = scoredSubs.length > 0
        ? Math.round(
            (scoredSubs.reduce((acc: number, x: any) => acc + (Number(x.obtained_marks) / Number(x.max_marks)) * 100, 0) / scoredSubs.length) * 10
          ) / 10
        : null;

      const ex = examsMap.get(st.id);
      const lv = leavesMap.get(st.id);
      const grievanceList = Array.isArray(st.grievances) ? st.grievances : [];
      const remarkList = Array.isArray(st.remarks) ? st.remarks : [];
      const { grievances: _dropGrievances, remarks: _dropRemarks, ...slimStudent } = st;

      return {
        ...slimStudent,
        attendance_metrics: {
          present_days: att?.present || 0,
          absent_days: att?.absent || 0,
          leave_days: att?.leave || 0,
          total_days: att?.total || 0,
          percentage: computedAttPct,
          last_date: att?.lastDate || null,
          last_status: att?.lastStatus || null,
        },
        assignment_metrics: {
          attempted_count: stuSubs.length,
          graded_count: gradedSubs.length,
          avg_score_pct: avgAssignPct,
          last_submitted_at: stuSubs[0]?.submitted_at || null,
          submitted_assignment_ids: stuSubs.map((x: any) => String(x.assignment_id)),
        },
        exam_metrics: {
          exams_count: ex ? ex.examIds.size : 0,
          papers_graded: ex?.graded || 0,
          papers_passed: ex?.passed || 0,
          avg_percentage: ex && ex.pctCount > 0 ? Math.round((ex.pctSum / ex.pctCount) * 10) / 10 : null,
        },
        leave_metrics: {
          pending_count: lv?.pending || 0,
          approved_count: lv?.approved || 0,
        },
        discipline_metrics: {
          open_grievances: grievanceList.filter((g: any) => String(g.status || '').toLowerCase() !== 'resolved').length,
          total_grievances: grievanceList.length,
          remarks_count: remarkList.length,
        },
      };
    });

    const staffSubMap = new Map<string, string[]>();
    const staffMaxMap = new Map<string, number>();
    (staffSubjectsRows || []).forEach((ss: any) => {
      if (!staffSubMap.has(ss.staff_id)) staffSubMap.set(ss.staff_id, []);
      if (ss.subject_id) staffSubMap.get(ss.staff_id)!.push(ss.subject_id);
      if (ss.max_periods_per_week) staffMaxMap.set(ss.staff_id, Number(ss.max_periods_per_week));
    });

    const enrichedTeachers = (teachers || []).map((t: any) => ({
      ...t,
      subject_ids: staffSubMap.get(t.id) || [],
      max_periods_per_week: staffMaxMap.get(t.id) ?? null,
    }));

    const feeByClassId = new Map<string, any>();
    feeStructures.forEach((f: any) => {
      if (f.class_id) feeByClassId.set(f.class_id, f);
    });

    const activeClassIdSet = new Set(classes.map((c: any) => String(c.id)));
    const primaryClassByStudentId = new Map<string, string>();
    enrichedStudents.forEach((s: any) => {
      if (s.id && s.class_id && activeClassIdSet.has(String(s.class_id))) {
        primaryClassByStudentId.set(String(s.id), String(s.class_id));
      }
    });
    enrollments.forEach((e: any) => {
      if (e.status === 'ACTIVE' && e.student_id && e.class_id && activeClassIdSet.has(String(e.class_id))) {
        if (!primaryClassByStudentId.has(String(e.student_id))) {
          primaryClassByStudentId.set(String(e.student_id), String(e.class_id));
        }
      }
    });

    // Deduplicate ACTIVE enrollments so a student never appears in two classes at once
    const normalizedEnrollments = enrollments.filter((e: any) => {
      if (e.status !== 'ACTIVE') return true;
      return primaryClassByStudentId.get(String(e.student_id)) === String(e.class_id);
    });

    const enrichedClasses = classes.map((cls: any) => {
      const clsEnrollments = normalizedEnrollments.filter((e: any) => e.class_id === cls.id);
      const clsInvites = invitations.filter((i: any) => i.class_id === cls.id);

      const activeStudentIds = new Set<string>();
      primaryClassByStudentId.forEach((cid, sid) => {
        if (cid === String(cls.id)) activeStudentIds.add(sid);
      });

      const clsSubjects = classSubjects.filter((cs: any) => cs.class_id === cls.id);
      const legacyNames = Array.isArray(cls.subjects) ? cls.subjects : [];
      const mergedNames = clsSubjects.length > 0
        ? clsSubjects.map((cs: any) => cs.subject_name)
        : legacyNames;

      const clsAssignments = activeAssignments.filter((a: any) => matchesClassAssignment(a, cls));

      return {
        ...cls,
        subjects: mergedNames,
        class_subjects: clsSubjects,
        fee_structure: feeByClassId.get(cls.id) || null,
        active_count: activeStudentIds.size,
        invited_count: clsInvites.filter((i: any) => i.status === 'PENDING').length,
        archived_count: clsEnrollments.filter((e: any) => e.status === 'ARCHIVED').length,
        assignments_count: clsAssignments.length,
        class_assignments: clsAssignments.map((a: any) => {
          const stats = submissionCountByAssign.get(String(a.id)) || { total: 0, graded: 0 };
          return {
            id: a.id,
            title: a.title,
            subject: a.subject,
            assignment_type: a.assignment_type,
            assigned_date: a.assigned_date,
            due_date: a.due_date,
            max_marks: a.max_marks,
            status: a.status,
            submitted_count: stats.total,
            graded_count: stats.graded,
          };
        }),
      };
    });

    return {
      success: true,
      currentAcademicYear: activeAcademicYear,
      classes: enrichedClasses,
      students: enrichedStudents,
      teachers: enrichedTeachers,
      enrollments: normalizedEnrollments,
      invitations,
      periodSlots,
      timetableSlots,
      subjectsCatalog,
      classSubjects,
      examinations: examinationsRows || [],
      studentExamMarks: [],
      studentLeaves: [],
      attendanceRecords: [],
      auditLogs: [],
    };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    console.error('Error loading classes directory:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to load classes' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const action = body.action || 'create_class';

    // 1A. ONE-GO BATCH GRADE & SECTION SETUP (Multi-grade + Sections + Auto-Rooms + Core Curriculum)
    if (action === 'configure_grades') {
      const {
        grades = [],
        sections = ['A'],
        room_start = null,
        max_capacity = null,
        seed_core_subjects = false,
      } = body;
      if (!Array.isArray(grades) || grades.length === 0) {
        return NextResponse.json({ success: false, error: 'Select at least one grade' }, { status: 400 });
      }

      const targetSections = Array.from(
        new Set(
          (Array.isArray(sections) ? sections : [])
            .map((s: any) => String(s || '').trim().toUpperCase())
            .filter(Boolean)
        )
      );
      if (targetSections.length === 0) {
        return NextResponse.json({ success: false, error: 'At least one section must be selected.' }, { status: 400 });
      }

      const [instRows, existingClasses] = await Promise.all([
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
        query(`SELECT class_grade, section, room_number FROM institutional_classes WHERE institution_id = $1 AND COALESCE(is_active, true) = true;`, [instId]),
      ]);
      const sessionYear = instRows[0]?.current_academic_year || null;
      const usedPairs = new Set(
        existingClasses.map((c: any) => `${String(c.class_grade || '').trim().toLowerCase()}::${String(c.section || '').trim().toUpperCase()}`)
      );
      const usedRooms = new Set(
        existingClasses
          .map((c: any) => String(c.room_number || '').trim().toLowerCase())
          .filter(Boolean)
      );

      let nextRoomNum =
        room_start !== null && room_start !== undefined && String(room_start).trim() !== ''
          ? parseInt(String(room_start).replace(/\D/g, ''), 10)
          : NaN;
      const roomPrefix =
        room_start !== null && room_start !== undefined
          ? String(room_start).replace(/\d+.*$/, '').trim()
          : '';

      const pickNextAvailableRoom = (): string | null => {
        if (Number.isNaN(nextRoomNum)) return null;
        while (usedRooms.has(`${roomPrefix}${nextRoomNum}`.toLowerCase())) {
          nextRoomNum += 1;
        }
        const assigned = `${roomPrefix}${nextRoomNum}`;
        usedRooms.add(assigned.toLowerCase());
        nextRoomNum += 1;
        return assigned;
      };

      const capNum =
        max_capacity !== null && max_capacity !== undefined && String(max_capacity).trim() !== ''
          ? Math.max(5, Math.min(200, Number(max_capacity)))
          : null;
      const created: any[] = [];

      for (const rawGrade of grades) {
        const normGrade = normalizeCanonicalGrade(rawGrade);
        if (!normGrade) continue;
        const defaultRules: Array<{ subject: string; periodsPerWeek: number }> = [];

        for (const sec of targetSections) {
          const pairKey = `${normGrade.toLowerCase()}::${sec}`;
          if (usedPairs.has(pairKey)) continue;
          usedPairs.add(pairKey);

          const label = `${normGrade}-${sec}`;
          const roomVal = pickNextAvailableRoom();
          const defaultSubNames = seed_core_subjects ? defaultRules.map((r) => r.subject) : [];

          const ins = await query(
            `INSERT INTO institutional_classes (
              institution_id, class_grade, section, class_label, academic_year, room_number, max_capacity, subjects
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
            ON CONFLICT (institution_id, LOWER(TRIM(class_grade)), UPPER(TRIM(section)))
            DO UPDATE SET
              is_active = true,
              class_label = EXCLUDED.class_label,
              academic_year = COALESCE(EXCLUDED.academic_year, institutional_classes.academic_year),
              room_number = COALESCE(EXCLUDED.room_number, institutional_classes.room_number),
              max_capacity = COALESCE(EXCLUDED.max_capacity, institutional_classes.max_capacity),
              subjects = CASE WHEN jsonb_array_length(EXCLUDED.subjects) > 0 THEN EXCLUDED.subjects ELSE institutional_classes.subjects END,
              updated_at = NOW()
            WHERE COALESCE(institutional_classes.is_active, true) = false
            RETURNING *;`,
            [instId, normGrade, sec, label, sessionYear, roomVal, capNum, JSON.stringify(defaultSubNames)]
          );

          if (ins.length > 0) {
            created.push(ins[0]);
            if (seed_core_subjects && defaultRules.length > 0) {
              const resolvedSubjects = await Promise.all(
                defaultRules.map(async (rule) => ({
                  rule,
                  sub: await ensureCanonicalSubject(instId, { name: rule.subject }),
                }))
              );
              const valid = resolvedSubjects.filter((item) => Boolean(item.sub?.id));
              if (valid.length > 0) {
                await query(
                  `INSERT INTO institutional_class_subjects (
                     institution_id, class_id, subject_id, max_marks, passing_marks, periods_per_week
                   )
                   SELECT $1::uuid, $2::uuid, t.subject_id, t.max_marks, t.passing_marks, t.periods_per_week
                   FROM unnest($3::uuid[], $4::int[], $5::int[], $6::int[])
                     AS t(subject_id, max_marks, passing_marks, periods_per_week)
                   ON CONFLICT (institution_id, class_id, subject_id) DO NOTHING;`,
                  [
                    instId,
                    ins[0].id,
                    valid.map((v) => v.sub!.id),
                    valid.map((v) => v.sub!.default_max_marks ?? null),
                    valid.map((v) => v.sub!.default_passing_marks ?? null),
                    valid.map((v) => v.rule.periodsPerWeek),
                  ]
                );
              }
            }
          }
        }
      }

      await logInstitutionAudit({
        institutionId: instId,
        action: 'BATCH_CLASSES_CONFIGURED',
        entity: 'institutional_classes',
        details: `Created ${created.length} class section(s) across ${grades.length} grade(s)`,
      });

      invalidateTenantClassCaches(instId);
      return NextResponse.json({
        success: true,
        createdCount: created.length,
        classes: created,
        message: `Configured ${created.length} classroom${created.length === 1 ? '' : 's'}`,
      });
    }

    // 1B. AUTO-ADD NEXT UNUSED SECTION (A..Z) FOR A GRADE (Zero manual picker, gap-safe)
    if (action === 'auto_add_section') {
      const normGrade = normalizeCanonicalGrade(body.class_grade);
      if (!normGrade) {
        return NextResponse.json({ success: false, error: 'Class grade is required' }, { status: 400 });
      }

      const [existingSections, instRows] = await Promise.all([
        query(
          `SELECT UPPER(TRIM(section)) AS section FROM institutional_classes
           WHERE institution_id = $1 AND LOWER(TRIM(class_grade)) = LOWER($2) AND COALESCE(is_active, true) = true;`,
          [instId, normGrade]
        ),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
      ]);

      const used = new Set(existingSections.map((r: any) => String(r.section || '').trim().toUpperCase()));
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      const nextSection = alphabet.find((letter) => !used.has(letter));

      if (!nextSection) {
        return NextResponse.json({ success: false, error: `All sections A–Z exist for ${normGrade}` }, { status: 400 });
      }

      const sessionYear = instRows[0]?.current_academic_year || null;
      const label = `${normGrade}-${nextSection}`;

      const inserted = await query(
        `INSERT INTO institutional_classes (
          institution_id, class_grade, section, class_label, academic_year, subjects
        )
        VALUES ($1, $2, $3, $4, $5, '[]'::jsonb)
        ON CONFLICT (institution_id, LOWER(TRIM(class_grade)), UPPER(TRIM(section)))
        DO UPDATE SET
          is_active = true,
          class_label = EXCLUDED.class_label,
          academic_year = COALESCE(EXCLUDED.academic_year, institutional_classes.academic_year),
          updated_at = NOW()
        RETURNING *;`,
        [instId, normGrade, nextSection, label, sessionYear]
      );

      invalidateTenantClassCaches(instId);
      return NextResponse.json({
        success: true,
        classItem: inserted[0],
        message: `Added ${normGrade} Section ${nextSection}`,
      });
    }

    // 1. CREATE CANONICAL CLASS
    if (action === 'create_class') {
      const {
        class_grade,
        section,
        class_label,
        academic_year = null,
        room_number,
        homeroom_teacher_id = null,
        subjects = [],
      } = body;

      if (!class_grade || !String(class_grade).trim()) {
        return NextResponse.json({ success: false, error: 'Class grade is required' }, { status: 400 });
      }

      const normGrade = normalizeCanonicalGrade(class_grade);
      const normSection = String(section || '').trim().toUpperCase();
      if (!normSection) return NextResponse.json({ success: false, error: 'Section is required.' }, { status: 400 });
      const label = (class_label || `${normGrade}-${normSection}`).trim();

      if (homeroom_teacher_id && isValidUUID(homeroom_teacher_id)) {
        // Ensure teacher isn't homeroom of another class (uq_inst_homeroom_teacher)
        const conflict = await query(
          `SELECT class_label, class_grade, section FROM institutional_classes
           WHERE institution_id = $1 AND COALESCE(is_active, true) = true AND homeroom_teacher_id = $2 LIMIT 1;`,
          [instId, homeroom_teacher_id]
        );
        if (conflict.length > 0 && !body.transfer_homeroom) {
          return NextResponse.json(
            { success: false, error: `Selected teacher is already homeroom for ${conflict[0].class_label || `${conflict[0].class_grade}-${conflict[0].section}`}.` },
            { status: 409 }
          );
        }
        if (conflict.length > 0 && body.transfer_homeroom) {
          await query(
            `UPDATE institutional_classes SET homeroom_teacher_id = NULL, updated_at = NOW() WHERE institution_id = $1 AND homeroom_teacher_id = $2;`,
            [instId, homeroom_teacher_id]
          );
        }
      }

      const inserted = await query(
        `INSERT INTO institutional_classes (
          institution_id, class_grade, section, class_label, academic_year,
          room_number, homeroom_teacher_id, subjects
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
        ON CONFLICT (institution_id, LOWER(TRIM(class_grade)), UPPER(TRIM(section)))
        DO UPDATE SET
          is_active = true,
          class_label = EXCLUDED.class_label,
          academic_year = EXCLUDED.academic_year,
          room_number = COALESCE(EXCLUDED.room_number, institutional_classes.room_number),
          homeroom_teacher_id = COALESCE(EXCLUDED.homeroom_teacher_id, institutional_classes.homeroom_teacher_id),
          subjects = CASE WHEN jsonb_array_length(EXCLUDED.subjects) > 0 THEN EXCLUDED.subjects ELSE institutional_classes.subjects END,
          updated_at = NOW()
        WHERE COALESCE(institutional_classes.is_active, true) = false
        RETURNING *;`,
        [
          instId,
          normGrade,
          normSection,
          label,
          academic_year,
          room_number ? String(room_number).trim() : null,
          homeroom_teacher_id && isValidUUID(homeroom_teacher_id) ? homeroom_teacher_id : null,
          JSON.stringify(Array.isArray(subjects) ? subjects : []),
        ]
      );

      await logInstitutionAudit({
        institutionId: instId,
        action: 'CLASS_CREATED',
        entity: 'institutional_classes',
        entityId: inserted[0]?.id,
        details: `Created ${label}`,
      });

      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, classItem: inserted[0], message: `Created ${label}` });
    }

    // 2. ASSIGN HOMEROOM FACULTY (enforces uq_inst_homeroom_teacher cleanly; trigger syncs staff.academic_duties)
    if (action === 'assign_homeroom') {
      const { class_id, homeroom_teacher_id, transfer_homeroom = false } = body;
      if (!class_id || !isValidUUID(class_id)) {
        return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
      }

      if (homeroom_teacher_id && isValidUUID(homeroom_teacher_id)) {
        const conflict = await query(
          `SELECT c.class_label, c.class_grade, c.section, s.full_name
           FROM institutional_classes c
           LEFT JOIN institutional_staff s ON s.id = c.homeroom_teacher_id
           WHERE c.institution_id = $1 AND COALESCE(c.is_active, true) = true AND c.homeroom_teacher_id = $2 AND c.id <> $3
           LIMIT 1;`,
          [instId, homeroom_teacher_id, class_id]
        );

        if (conflict.length > 0) {
          if (!transfer_homeroom) {
            const clsName = conflict[0].class_label || `${conflict[0].class_grade}-${conflict[0].section}`;
            return NextResponse.json(
              {
                success: false,
                error: `${conflict[0].full_name || 'Selected teacher'} is already homeroom teacher for ${clsName}. Unassign them first.`,
              },
              { status: 409 }
            );
          }

          await query(
            `UPDATE institutional_classes SET homeroom_teacher_id = NULL, updated_at = NOW()
             WHERE institution_id = $1 AND homeroom_teacher_id = $2 AND id <> $3;`,
            [instId, homeroom_teacher_id, class_id]
          );
        }
      }

      const updated = await query(
        `UPDATE institutional_classes
         SET homeroom_teacher_id = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3
         RETURNING *;`,
        [homeroom_teacher_id && isValidUUID(homeroom_teacher_id) ? homeroom_teacher_id : null, class_id, instId]
      );

      invalidateTenantClassCaches(instId);
      invalidateTenantTeacherAndMobileCaches(instId);
      return NextResponse.json({ success: true, classItem: updated[0], message: 'Homeroom updated' });
    }

    // 3. ATTACH / SAVE FEE STRUCTURE BY class_id
    if (action === 'save_fee_structure') {
      const {
        class_id,
        class_grade,
        academic_year = null,
        tuition_fee,
        development_fee,
        laboratory_fee,
        library_fee,
        sports_activity_fee,
      } = body;

      if (!class_id || !isValidUUID(class_id)) {
        return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
      }

      const rawFees = [tuition_fee, development_fee, laboratory_fee, library_fee, sports_activity_fee];
      if (rawFees.some((value) => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0)) {
        return NextResponse.json({ success: false, error: 'All fee components must be explicitly supplied as valid non-negative amounts.' }, { status: 400 });
      }
      const [t, d, lab, lib, sp] = rawFees.map(Number);
      const total = t + d + lab + lib + sp;

      const clsMeta = await query<{ class_grade: string }>(
        `SELECT class_grade FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [class_id, instId]
      );
      const resolvedGrade = class_grade || clsMeta[0]?.class_grade || null;

      const existing = await query(
        `SELECT id FROM institutional_fee_structures WHERE institution_id = $1 AND (class_id = $2 OR ($3::text IS NOT NULL AND LOWER(TRIM(class_grade)) = LOWER(TRIM($3::text)))) LIMIT 1;`,
        [instId, class_id, resolvedGrade]
      );

      let feeRow: any;
      if (existing.length > 0) {
        const upd = await query(
          `UPDATE institutional_fee_structures
           SET class_id = $1, class_grade = $2, academic_year = $3, tuition_fee = $4, development_fee = $5,
               laboratory_fee = $6, library_fee = $7, sports_activity_fee = $8, total_annual_fee = $9
           WHERE id = $10 AND institution_id = $11
           RETURNING *;`,
          [class_id, resolvedGrade, academic_year, t, d, lab, lib, sp, total, existing[0].id, instId]
        );
        feeRow = upd[0];
      } else {
        const ins = await query(
          `INSERT INTO institutional_fee_structures (
            institution_id, class_id, class_grade, academic_year,
            tuition_fee, development_fee, laboratory_fee, library_fee, sports_activity_fee, total_annual_fee
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING *;`,
          [instId, class_id, resolvedGrade, academic_year, t, d, lab, lib, sp, total]
        );
        feeRow = ins[0];
      }

      const syncRes = await syncClassFeeStructureToStudents({
        instId,
        classId: class_id,
        classGrade: resolvedGrade,
        totalAnnualFee: total,
      });

      invalidateTenantClassCaches(instId);
      return NextResponse.json({
        success: true,
        feeStructure: feeRow,
        syncedStudents: syncRes.updatedCount,
        message: 'Fee structure saved',
      });
    }

    // 4. BATCH INVITE VIA SUPABASE RPC send_class_invitations
    if (action === 'batch_invite') {
      const { class_id, invitees = [], invited_by = null } = body;
      if (!class_id || !isValidUUID(class_id) || !Array.isArray(invitees) || invitees.length === 0) {
        return NextResponse.json({ success: false, error: 'Class ID and invitees list required' }, { status: 400 });
      }

      const rpcRes = await query(
        `SELECT public.send_class_invitations($1::uuid, $2::uuid, $3::jsonb, $4::uuid) as result;`,
        [instId, class_id, JSON.stringify(invitees), invited_by && isValidUUID(invited_by) ? invited_by : null]
      );

      const [clsRows, instRows] = await Promise.all([
        query(`SELECT academic_year FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`, [class_id, instId]),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
      ]);
      const academicYear = instRows[0]?.current_academic_year || clsRows[0]?.academic_year || null;
      if (!academicYear) return NextResponse.json({ success: false, error: 'Academic year is not configured.' }, { status: 409 });

      // Track INVITED status in institutional_class_enrollments for student invitees (unless already ACTIVE)
      const studentInvitees = invitees.filter(
        (inv: any) => String(inv.invitee_type || 'STUDENT').toUpperCase() === 'STUDENT' && isValidUUID(inv.invitee_id)
      );
      if (studentInvitees.length > 0) {
        await query(
          `INSERT INTO institutional_class_enrollments (
            institution_id, class_id, student_id, academic_year, roll_number, status, invited_at
          )
          SELECT $1::uuid, $2::uuid, t.student_id, $3, t.roll_number, 'INVITED', NOW()
          FROM unnest($4::uuid[], $5::text[]) AS t(student_id, roll_number)
          ON CONFLICT (institution_id, class_id, student_id, academic_year)
          DO UPDATE SET
            roll_number = COALESCE(EXCLUDED.roll_number, institutional_class_enrollments.roll_number),
            status = CASE WHEN institutional_class_enrollments.status = 'ACTIVE' THEN 'ACTIVE' ELSE 'INVITED' END,
            updated_at = NOW();`,
          [
            instId,
            class_id,
            academicYear,
            studentInvitees.map((inv: any) => inv.invitee_id),
            studentInvitees.map((inv: any) => inv.roll_number || null),
          ]
        );
      }

      invalidateTenantClassCaches(instId);
      return NextResponse.json({
        success: true,
        rpcResult: rpcRes[0]?.result ?? null,
        message: `Sent ${invitees.length} invitation(s)`,
      });
    }

    // 5. DIRECT BATCH ENROLL AS ACTIVE (triggers trg_sync_student_from_enrollment)
    if (action === 'batch_enroll_direct') {
      const { class_id, students = [] } = body;
      if (!class_id || !isValidUUID(class_id) || !Array.isArray(students) || students.length === 0) {
        return NextResponse.json({ success: false, error: 'Class ID and students list required' }, { status: 400 });
      }

      const clsRows = await query(
        `SELECT * FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [class_id, instId]
      );
      if (clsRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 });
      }
      const cls = clsRows[0];

      const instRows = await query(
        `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
        [instId]
      );
      const activeSessionYear = instRows[0]?.current_academic_year || cls.academic_year || null;
      if (!activeSessionYear) return NextResponse.json({ success: false, error: 'Academic year is not configured.' }, { status: 409 });

      const resolvedFee = await resolveClassFeeAmount({
        instId,
        classId: class_id,
        classGrade: cls.class_grade,
      });
      const classFeeTotal = Number(resolvedFee || 0);

      let enrolledCount = 0;
      for (const item of students) {
        const stuId = item.student_id;
        if (!isValidUUID(stuId)) continue;

        // Archive any existing ACTIVE enrollment in another class to satisfy uq_inst_one_active_enrollment
        await query(
          `UPDATE institutional_class_enrollments
           SET status = 'ARCHIVED', updated_at = NOW()
           WHERE institution_id = $1 AND student_id = $2 AND status = 'ACTIVE' AND class_id <> $3;`,
          [instId, stuId, class_id]
        );

        const stuRows = await query(
          `SELECT fee_amount_paid, fee_amount_due FROM institutional_students WHERE deleted_at IS NULL AND id = $1 LIMIT 1;`,
          [stuId]
        );
        const existingPaid = Number(stuRows[0]?.fee_amount_paid || 0);
        let existingDue = Number(stuRows[0]?.fee_amount_due || 0);
        if (existingPaid === 0 && existingDue === 0 && classFeeTotal > 0) {
          existingDue = classFeeTotal;
        }

        const feeStatus = computeFeeStatus({
          feeAmountDue: existingDue,
          feeAmountPaid: existingPaid,
        });

        await query(
          `UPDATE institutional_students
           SET class_id = $1,
               class_grade = $2,
               section = $3,
               roll_number = COALESCE($4, roll_number),
               fee_amount_due = $5,
               fee_status = $6,
               updated_at = NOW()
           WHERE id = $7;`,
          [class_id, cls.class_grade, cls.section, item.roll_number || null, existingDue, feeStatus, stuId]
        );

        await query(
          `INSERT INTO institutional_class_enrollments (
            institution_id, class_id, student_id, academic_year, roll_number, status,
            accepted_at, fee_amount_paid, fee_amount_due, fee_status
          )
          VALUES ($1, $2, $3, $4, $5, 'ACTIVE', NOW(), $6, $7, $8)
          ON CONFLICT (institution_id, class_id, student_id, academic_year)
          DO UPDATE SET
            status = 'ACTIVE',
            roll_number = COALESCE(EXCLUDED.roll_number, institutional_class_enrollments.roll_number),
            accepted_at = NOW(),
            updated_at = NOW();`,
          [instId, class_id, stuId, activeSessionYear, item.roll_number || null, existingPaid, existingDue, feeStatus]
        );

        // Mark any pending invite as accepted
        await query(
          `UPDATE institutional_class_invitations SET status = 'ACCEPTED', responded_at = NOW(), updated_at = NOW()
           WHERE institution_id = $1 AND class_id = $2 AND invitee_id = $3 AND status = 'PENDING';`,
          [instId, class_id, stuId]
        );

        enrolledCount++;
      }

      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, enrolledCount, message: `Enrolled ${enrolledCount} student(s)` });
    }

    // 6. ARCHIVE ENROLLMENT
    if (action === 'archive_enrollment') {
      const { enrollment_id } = body;
      if (!enrollment_id || !isValidUUID(enrollment_id)) {
        return NextResponse.json({ success: false, error: 'Enrollment ID required' }, { status: 400 });
      }

      const upd = await query(
        `UPDATE institutional_class_enrollments SET status = 'ARCHIVED', updated_at = NOW()
         WHERE id = $1 AND institution_id = $2 RETURNING student_id, class_id;`,
        [enrollment_id, instId]
      );

      if (upd.length > 0) {
        await query(
          `UPDATE institutional_students
           SET class_id = NULL, class_grade = NULL, section = NULL, roll_number = NULL, updated_at = NOW()
           WHERE id = $1 AND class_id = $2;`,
          [upd[0].student_id, upd[0].class_id]
        );
      }

      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, message: 'Archived' });
    }

    // 7. CANCEL INVITATION
    if (action === 'cancel_invitation') {
      const { invitation_id } = body;
      if (!invitation_id || !isValidUUID(invitation_id)) {
        return NextResponse.json({ success: false, error: 'Invitation ID required' }, { status: 400 });
      }

      const upd = await query(
        `UPDATE institutional_class_invitations SET status = 'CANCELLED', updated_at = NOW()
         WHERE id = $1 AND institution_id = $2 RETURNING class_id, invitee_id, invitee_type;`,
        [invitation_id, instId]
      );

      if (upd.length > 0 && upd[0].invitee_type === 'STUDENT') {
        await query(
          `DELETE FROM institutional_class_enrollments
           WHERE institution_id = $1 AND class_id = $2 AND student_id = $3 AND status = 'INVITED';`,
          [instId, upd[0].class_id, upd[0].invitee_id]
        );
      }

      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, message: 'Invitation cancelled' });
    }

    // 8. PROMOTE BATCH (Archives Year-1 enrollments & activates next class/year via promote_class_batch RPC)
    if (action === 'promote_batch') {
      const {
        source_class_id,
        target_class_id,
        target_academic_year,
        student_ids = null,
        reset_fees = true,
      } = body;

      if (!source_class_id || !isValidUUID(source_class_id) || !target_class_id || !isValidUUID(target_class_id) || !target_academic_year) {
        return NextResponse.json(
          { success: false, error: 'Source class, target class, and session year required' },
          { status: 400 }
        );
      }

      const validIds = Array.isArray(student_ids) && student_ids.length > 0
        ? student_ids.filter((id: any) => isValidUUID(id))
        : null;

      const rpcRes = await query(
        `SELECT public.promote_class_batch($1::uuid, $2::uuid, $3::uuid, $4::text, $5::uuid[], $6::boolean) AS result;`,
        [instId, source_class_id, target_class_id, String(target_academic_year).trim(), validIds, Boolean(reset_fees)]
      );

      const result = rpcRes[0]?.result || { promoted_count: 0 };
      await logInstitutionAudit({
        institutionId: instId,
        action: 'BATCH_PROMOTED',
        entity: 'institutional_class_enrollments',
        entityId: target_class_id,
        details: `Promoted ${result.promoted_count || 0} students from ${source_class_id} to ${target_class_id} (${target_academic_year})`,
      });
      invalidateTenantClassCaches(instId);
      invalidateTenantTeacherAndMobileCaches(instId);

      return NextResponse.json({
        success: true,
        result,
        message: `Promoted ${result.promoted_count || 0} student(s) to ${target_academic_year}`,
      });
    }

    // 10. AUTO ROLL NUMBERS (Sort ACTIVE students A-Z & assign 1, 2, 3...)
    if (action === 'auto_roll_numbers') {
      const { class_id } = body;
      if (!class_id || !isValidUUID(class_id)) {
        return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
      }

      const activeRoster = await query(
        `SELECT e.id AS enrollment_id, s.id AS student_id, s.full_name
         FROM institutional_students s
         LEFT JOIN institutional_class_enrollments e
           ON e.student_id = s.id AND e.class_id = $2 AND e.institution_id = $1 AND e.status = 'ACTIVE'
         WHERE s.institution_id = $1
           AND s.status = 'active'
           AND (s.class_id = $2 OR e.id IS NOT NULL)
         ORDER BY LOWER(TRIM(s.full_name)) ASC;`,
        [instId, class_id]
      );

      const seq = activeRoster.length;
      if (seq > 0) {
        const studentIds = activeRoster.map((row: any) => row.student_id);
        const studentRolls = activeRoster.map((_: any, idx: number) => String(idx + 1));
        const enrolledRows = activeRoster
          .map((row: any, idx: number) => ({ enrollmentId: row.enrollment_id, roll: String(idx + 1) }))
          .filter((r) => Boolean(r.enrollmentId));

        await Promise.all([
          query(
            `UPDATE institutional_students s
             SET roll_number = v.roll, updated_at = NOW()
             FROM unnest($2::uuid[], $3::text[]) AS v(student_id, roll)
             WHERE s.id = v.student_id AND s.institution_id = $1::uuid;`,
            [instId, studentIds, studentRolls]
          ),
          enrolledRows.length > 0
            ? query(
                `UPDATE institutional_class_enrollments e
                 SET roll_number = v.roll, updated_at = NOW()
                 FROM unnest($2::uuid[], $3::text[]) AS v(enrollment_id, roll)
                 WHERE e.id = v.enrollment_id AND e.institution_id = $1::uuid;`,
                [
                  instId,
                  enrolledRows.map((r) => r.enrollmentId),
                  enrolledRows.map((r) => r.roll),
                ]
              )
            : Promise.resolve(),
        ]);
      }

      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, count: seq, message: `Assigned roll 1–${seq}` });
    }

    // 11. TRANSFER STUDENTS BETWEEN SECTIONS
    if (action === 'transfer_students') {
      const { source_class_id, target_class_id, student_ids = [] } = body;
      if (
        !source_class_id ||
        !isValidUUID(source_class_id) ||
        !target_class_id ||
        !isValidUUID(target_class_id) ||
        source_class_id === target_class_id ||
        !Array.isArray(student_ids) ||
        student_ids.length === 0
      ) {
        return NextResponse.json(
          { success: false, error: 'Valid source class, target class, and student(s) required' },
          { status: 400 }
        );
      }

      const [targetRows, instRows] = await Promise.all([
        query(`SELECT * FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`, [target_class_id, instId]),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
      ]);
      if (targetRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Target class not found' }, { status: 404 });
      }
      const targetCls = targetRows[0];
      const sessionYear = instRows[0]?.current_academic_year || targetCls.academic_year || null;
      if (!sessionYear) return NextResponse.json({ success: false, error: 'Academic year is not configured.' }, { status: 409 });

      let moved = 0;
      for (const stuId of student_ids) {
        if (!isValidUUID(stuId)) continue;

        await query(
          `UPDATE institutional_class_enrollments
           SET status = 'ARCHIVED', updated_at = NOW()
           WHERE institution_id = $1 AND student_id = $2 AND status = 'ACTIVE' AND class_id <> $3;`,
          [instId, stuId, target_class_id]
        );

        const stuRows = await query(
          `SELECT roll_number, fee_amount_paid, fee_amount_due, fee_status FROM institutional_students WHERE deleted_at IS NULL AND id = $1 AND institution_id = $2 LIMIT 1;`,
          [stuId, instId]
        );
        if (stuRows.length === 0) continue;
        const st = stuRows[0];
        const targetClassFee = await resolveClassFeeAmount({
          instId,
          classId: target_class_id,
          classGrade: targetCls.class_grade,
        });
        const existingPaid = Number(st.fee_amount_paid || 0);
        let nextDue = Number(st.fee_amount_due || 0);
        if (existingPaid === 0 && nextDue === 0 && targetClassFee && targetClassFee > 0) {
          nextDue = targetClassFee;
        }
        const nextFeeStatus = computeFeeStatus({
          feeAmountDue: nextDue,
          feeAmountPaid: existingPaid,
        });

        await query(
          `INSERT INTO institutional_class_enrollments (
             institution_id, class_id, student_id, academic_year, roll_number, status,
             accepted_at, fee_amount_paid, fee_amount_due, fee_status
           )
           VALUES ($1, $2, $3, $4, $5, 'ACTIVE', NOW(), $6, $7, $8)
           ON CONFLICT (institution_id, class_id, student_id, academic_year)
           DO UPDATE SET
             status = 'ACTIVE',
             fee_amount_paid = EXCLUDED.fee_amount_paid,
             fee_amount_due = EXCLUDED.fee_amount_due,
             fee_status = EXCLUDED.fee_status,
             accepted_at = NOW(),
             updated_at = NOW();`,
          [
            instId,
            target_class_id,
            stuId,
            sessionYear,
            st.roll_number || null,
            existingPaid,
            nextDue,
            nextFeeStatus,
          ]
        );

        await query(
          `UPDATE institutional_students
           SET class_id = $1, class_grade = $2, section = $3,
               fee_amount_due = $4, fee_status = $5, updated_at = NOW()
           WHERE id = $6 AND institution_id = $7;`,
          [target_class_id, targetCls.class_grade, targetCls.section, nextDue, nextFeeStatus, stuId, instId]
        );
        moved++;
      }

      invalidateTenantClassCaches(instId);
      invalidateTenantTeacherAndMobileCaches(instId);
      return NextResponse.json({
        success: true,
        moved,
        message: `Transferred ${moved} student(s) to ${targetCls.class_label || `${targetCls.class_grade}-${targetCls.section}`}`,
      });
    }

    // 12. INSIDE-CLASS TIMETABLE SLOT SAVE / DELETE / PUBLISH
    if (action === 'save_class_slot') {
      const {
        class_id,
        day_of_week,
        period_number,
        start_time = '08:30 AM',
        end_time = '09:15 AM',
        subject,
        subject_id = null,
        teacher_id,
        teacher_name,
        room_number = 'TBD',
        status = 'draft',
      } = body;

      if (!class_id || !isValidUUID(class_id) || !day_of_week || !period_number || (!subject && !subject_id) || !teacher_id || !isValidUUID(teacher_id)) {
        return NextResponse.json(
          { success: false, error: 'Class, day, period, subject, and faculty required' },
          { status: 400 }
        );
      }

      const resolvedSub = await ensureCanonicalSubject(instId, { subject_id, name: subject });
      const canonicalSubjectName = resolvedSub?.name || String(subject || '').trim();
      const canonicalSubjectId = resolvedSub?.id || null;

      const clsRows = await query(
        `SELECT id, class_grade, section, class_label, room_number, academic_year FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [class_id, instId]
      );
      if (clsRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 });
      }
      const cls = clsRows[0];
      const normGrade = String(cls.class_grade).replace(/^Class\s*/i, '').trim();
      const normClassName = cls.class_label || `Class ${normGrade} - ${cls.section}`;
      const canonicalRoom = cls.room_number ? String(cls.room_number).trim() : '';
      const roomClean =
        canonicalRoom && canonicalRoom.toUpperCase() !== 'TBD'
          ? canonicalRoom
          : String(room_number || 'TBD').trim() || 'TBD';

      const tClash = await query(
        `SELECT class_name, subject FROM institutional_timetable_master
         WHERE institution_id = $1 AND teacher_id = $2 AND day_of_week = $3 AND period_number = $4
           AND is_break = false AND NOT (grade = $5 AND section = $6)
         LIMIT 1;`,
        [instId, teacher_id, day_of_week, Number(period_number), normGrade, cls.section]
      );
      if (tClash.length > 0) {
        return NextResponse.json(
          { success: false, error: `Faculty clash: already booked in ${tClash[0].class_name} (${tClash[0].subject}).` },
          { status: 409 }
        );
      }

      if (roomClean && roomClean !== 'TBD') {
        const rClash = await query(
          `SELECT class_name, subject FROM institutional_timetable_master
           WHERE institution_id = $1 AND room_number = $2 AND day_of_week = $3 AND period_number = $4
             AND is_break = false AND NOT (grade = $5 AND section = $6)
           LIMIT 1;`,
          [instId, roomClean, day_of_week, Number(period_number), normGrade, cls.section]
        );
        if (rClash.length > 0) {
          return NextResponse.json(
            { success: false, error: `Room clash: ${roomClean} booked by ${rClash[0].class_name}.` },
            { status: 409 }
          );
        }
      }

      await query(
        `DELETE FROM institutional_timetable_master
         WHERE institution_id = $1 AND grade = $2 AND section = $3 AND day_of_week = $4 AND period_number = $5;`,
        [instId, normGrade, cls.section, day_of_week, Number(period_number)]
      );

      const timeRange = `${start_time} - ${end_time}`;
      const ins = await query(
        `INSERT INTO institutional_timetable_master (
           institution_id, class_id, academic_year, status, class_name, grade, section,
           room_number, day_of_week, period_number, time_slot, start_time, end_time,
           subject, subject_id, teacher_id, teacher_name, is_break
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, false)
         RETURNING *;`,
        [
          instId,
          class_id,
          cls.academic_year,
          status,
          normClassName,
          normGrade,
          cls.section,
          roomClean,
          day_of_week,
          Number(period_number),
          timeRange,
          start_time,
          end_time,
          canonicalSubjectName,
          canonicalSubjectId,
          teacher_id,
          teacher_name || 'Faculty',
        ]
      );

      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateTenantTeacherAndMobileCaches(instId);
      return NextResponse.json({ success: true, slot: ins[0], message: 'Period saved' });
    }

    if (action === 'delete_class_slot') {
      const { slot_id } = body;
      if (!slot_id || !isValidUUID(slot_id)) {
        return NextResponse.json({ success: false, error: 'Slot ID required' }, { status: 400 });
      }
      await query(
        `DELETE FROM institutional_timetable_master WHERE id = $1 AND institution_id = $2;`,
        [slot_id, instId]
      );
      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateTenantTeacherAndMobileCaches(instId);
      return NextResponse.json({ success: true, message: 'Slot cleared' });
    }

    if (action === 'publish_class_timetable') {
      const { class_id, status = 'published' } = body;
      if (!class_id || !isValidUUID(class_id)) {
        return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
      }
      const nextStatus = status === 'draft' ? 'draft' : 'published';
      await query(
        `UPDATE institutional_timetable_master
         SET status = $1, updated_at = NOW()
         WHERE institution_id = $2 AND class_id = $3;`,
        [nextStatus, instId, class_id]
      );
      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateTenantTeacherAndMobileCaches(instId);
      return NextResponse.json({
        success: true,
        status: nextStatus,
        message: nextStatus === 'published' ? 'Timetable published' : 'Reverted to draft',
      });
    }

    // 9. SET ACTIVE INSTITUTION ACADEMIC SESSION
    if (action === 'set_academic_year') {
      const year = String(body.academic_year || '').trim();
      if (!year) {
        return NextResponse.json({ success: false, error: 'Academic year required' }, { status: 400 });
      }
      await query(
        `UPDATE institutions SET current_academic_year = $1, updated_at = NOW() WHERE id = $2;`,
        [year, instId]
      );
      invalidateTenantClassCaches(instId);
      return NextResponse.json({ success: true, academic_year: year, message: `Session set to ${year}` });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in classes POST:', error);
    const msg = error.code === '23505' ? 'Duplicate class or homeroom assignment conflict.' : (error.message || 'Operation failed');
    return NextResponse.json({ success: false, error: msg }, { status: error.code === '23505' ? 409 : getHttpErrorStatus(error) });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const { id, class_label, room_number, academic_year, max_capacity, subjects } = body;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
    }

    const hasCapUpdate = max_capacity !== undefined;
    const parsedCapacity =
      hasCapUpdate && max_capacity !== null && String(max_capacity).trim() !== ''
        ? Math.max(5, Math.min(200, Number(max_capacity)))
        : null;

    const hasRoomUpdate = room_number !== undefined;
    const roomClean = hasRoomUpdate ? String(room_number || '').trim() : null;

    if (hasRoomUpdate && roomClean && roomClean.toUpperCase() !== 'TBD') {
      const roomConflict = await query(
        `SELECT class_label, class_grade, section FROM institutional_classes
         WHERE institution_id = $1 AND COALESCE(is_active, true) = true AND id <> $2
           AND LOWER(TRIM(COALESCE(room_number, ''))) = LOWER($3)
         LIMIT 1;`,
        [instId, id, roomClean]
      );
      if (roomConflict.length > 0) {
        const conflictName =
          roomConflict[0].class_label || `${roomConflict[0].class_grade} - ${roomConflict[0].section}`;
        return NextResponse.json(
          {
            success: false,
            error: `Room ${roomClean} is already permanently assigned to ${conflictName}. Choose a unique classroom per class.`,
          },
          { status: 409 }
        );
      }
    }

    const updated = await query(
      `UPDATE institutional_classes
       SET class_label = COALESCE($1, class_label),
           room_number = CASE WHEN $2::boolean THEN NULLIF($3, '') ELSE room_number END,
           academic_year = COALESCE($4, academic_year),
           max_capacity = CASE WHEN $5::boolean THEN $6::integer ELSE max_capacity END,
           subjects = COALESCE($7::jsonb, subjects),
           updated_at = NOW()
       WHERE id = $8 AND institution_id = $9
       RETURNING *;`,
      [
        class_label || null,
        hasRoomUpdate,
        roomClean || '',
        academic_year || null,
        hasCapUpdate,
        parsedCapacity,
        Array.isArray(subjects) ? JSON.stringify(subjects) : null,
        id,
        instId,
      ]
    );

    if (hasRoomUpdate && updated.length > 0) {
      const effectiveRoom = roomClean || 'TBD';
      const updatedCls = updated[0];
      const normGrade = String(updatedCls.class_grade || '').replace(/^Class\s*/i, '').trim();
      const normSec = String(updatedCls.section || '').trim();

      // Cascade the permanent year-long classroom number to published & draft timetables
      await query(
        `UPDATE institutional_timetable_master
         SET room_number = $1, updated_at = NOW()
         WHERE institution_id = $2 AND is_break = false
           AND (class_id = $3 OR (LOWER(TRIM(grade)) = LOWER($4) AND UPPER(TRIM(section)) = UPPER($5)));`,
        [effectiveRoom, instId, id, normGrade, normSec]
      );

      const draftRows = await query(
        `SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`,
        [instId]
      );
      if (Array.isArray(draftRows[0]?.payload?.slots)) {
        const syncedSlots = draftRows[0].payload.slots.map((s: any) => {
          const matchesClass =
            s.class_id === id ||
            (String(s.grade || '').replace(/^Class\s*/i, '').trim().toLowerCase() === normGrade.toLowerCase() &&
              String(s.section || '').trim().toUpperCase() === normSec.toUpperCase());
          return matchesClass ? { ...s, room_number: effectiveRoom } : s;
        });
        await query(
          `UPDATE institutional_timetable_drafts SET payload = $1::jsonb, updated_at = NOW() WHERE institution_id = $2;`,
          [JSON.stringify({ ...draftRows[0].payload, slots: syncedSlots }), instId]
        );
      }
      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateTenantTeacherAndMobileCaches(instId);
    }

    if (Array.isArray(subjects)) {
      const resolvedSubs = (
        await Promise.all(subjects.map((rawName) => ensureCanonicalSubject(instId, { name: String(rawName) })))
      ).filter((sub): sub is NonNullable<typeof sub> => Boolean(sub?.id));

      const uniqueSubs = Array.from(new Map(resolvedSubs.map((s) => [s.id, s])).values());
      const keptSubjectIds = uniqueSubs.map((s) => s.id);

      if (keptSubjectIds.length > 0) {
        await query(
          `INSERT INTO institutional_class_subjects (institution_id, class_id, subject_id, max_marks, passing_marks)
           SELECT $1::uuid, $2::uuid, t.subject_id, t.max_marks, t.passing_marks
           FROM unnest($3::uuid[], $4::int[], $5::int[]) AS t(subject_id, max_marks, passing_marks)
           ON CONFLICT (institution_id, class_id, subject_id) DO NOTHING;`,
          [
            instId,
            id,
            keptSubjectIds,
            uniqueSubs.map((s) => s.default_max_marks ?? null),
            uniqueSubs.map((s) => s.default_passing_marks ?? null),
          ]
        );
        await query(
          `DELETE FROM institutional_class_subjects
           WHERE institution_id = $1 AND class_id = $2 AND NOT (subject_id = ANY($3::uuid[]));`,
          [instId, id, keptSubjectIds]
        );
      } else {
        await query(
          `DELETE FROM institutional_class_subjects WHERE institution_id = $1 AND class_id = $2;`,
          [instId, id]
        );
      }
    }

    invalidateTenantClassCaches(instId);
    return NextResponse.json({ success: true, classItem: updated[0], message: 'Class updated' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Class ID required' }, { status: 400 });
    }

    const clsRows = await query(
      `SELECT id, class_grade, section, homeroom_teacher_id FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, instId]
    );
    if (clsRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 });
    }
    const cls = clsRows[0];

    // 1. Trigger staff.academic_duties homeroom cleanup before row removal
    if (cls.homeroom_teacher_id) {
      await query(
        `UPDATE institutional_classes SET homeroom_teacher_id = NULL, updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
        [id, instId]
      );
    }

    // 2. Reset class_id, class_grade, section, and roll_number on all affected students so no stale text remains
    await query(
      `UPDATE institutional_students
       SET class_id = NULL, class_grade = NULL, section = NULL, roll_number = NULL, updated_at = NOW()
       WHERE institution_id = $2
         AND (
           class_id = $1
           OR id IN (SELECT student_id FROM institutional_class_enrollments WHERE class_id = $1 AND institution_id = $2 AND status = 'ACTIVE')
           OR (LOWER(TRIM(COALESCE(class_grade, ''))) = LOWER(TRIM($3)) AND UPPER(TRIM(COALESCE(section, ''))) = UPPER(TRIM($4)))
         );`,
      [id, instId, cls.class_grade || '', cls.section || '']
    );

    // Permanently hard-delete class/section and clean up child mappings & schedules
    await query(
      `DELETE FROM institutional_class_subjects WHERE class_id = $1 AND institution_id = $2;`,
      [id, instId]
    ).catch(() => {});
    await query(
      `DELETE FROM institutional_class_enrollments WHERE class_id = $1 AND institution_id = $2;`,
      [id, instId]
    ).catch(() => {});
    await query(
      `DELETE FROM institutional_timetable_master
       WHERE institution_id = $1
         AND (
           LOWER(TRIM(COALESCE(class_name, ''))) = LOWER(TRIM($2))
           OR (LOWER(TRIM(COALESCE(grade, ''))) = LOWER(TRIM($3)) AND UPPER(TRIM(COALESCE(section, ''))) = UPPER(TRIM($4)))
         );`,
      [instId, cls.class_label || `${cls.class_grade}-${cls.section}`, cls.class_grade || '', cls.section || '']
    ).catch(() => {});
    await query(
      `DELETE FROM institutional_schedules
       WHERE institution_id = $1
         AND (title ILIKE $2 OR subtitle ILIKE $2);`,
      [instId, `%${cls.class_label || `${cls.class_grade}-${cls.section}`}%`]
    ).catch(() => {});

    // Remove the deleted class label from teachers' academic_duties.classes_taught
    const deletedGradeBare = normalizeGradeBare(cls.class_grade);
    const deletedSec = String(cls.section || '').trim().toUpperCase();
    const staffRows = await query<{ id: string; academic_duties: any }>(
      `SELECT id, academic_duties FROM institutional_staff WHERE institution_id = $1 AND academic_duties IS NOT NULL;`,
      [instId]
    ).catch(fallbackOnOptionalError([]));
    for (const st of staffRows) {
      const duties = st.academic_duties && typeof st.academic_duties === 'object' ? { ...st.academic_duties } : null;
      if (!duties || !Array.isArray(duties.classes_taught)) continue;
      const filtered = duties.classes_taught.filter((entry: any) => {
        const m = String(entry || '').match(/(?:Class\s*)?(\d+)\s*[-\s]*([A-Za-z])?/i);
        if (!m) return true;
        const g = m[1];
        const s = (m[2] || '').toUpperCase();
        return !(g === deletedGradeBare && (!deletedSec || s === deletedSec));
      });
      if (filtered.length !== duties.classes_taught.length) {
        duties.classes_taught = filtered;
        await query(`UPDATE institutional_staff SET academic_duties = $1::jsonb, updated_at = NOW() WHERE id = $2;`, [
          JSON.stringify(duties),
          st.id,
        ]).catch(() => {});
      }
    }

    await query(
      `DELETE FROM institutional_classes
       WHERE id = $1 AND institution_id = $2;`,
      [id, instId]
    );

    await logInstitutionAudit({
      institutionId: instId,
      action: 'CLASS_HARD_DELETED',
      entity: 'institutional_classes',
      entityId: id,
      details: `Permanently deleted ${cls.class_grade}-${cls.section} and cleared associated schedules & enrollments`,
      severity: 'warning',
    });

    invalidateTenantClassCaches(instId);
    invalidateTenantTeacherAndMobileCaches(instId);
    return NextResponse.json({ success: true, deleted: true, message: 'Class & section permanently deleted' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
