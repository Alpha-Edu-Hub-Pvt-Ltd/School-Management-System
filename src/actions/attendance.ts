'use server';

import { requireAuthGuard } from '@/lib/auth-guard';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { AttendanceService, ensureAttendanceSchema } from '@/services/attendance.service';
import { MarkDailyAttendanceSchema, type MarkDailyAttendanceInput } from '@/lib/validations/attendance';
import { Role } from '@/types';

/**
 * Server Action for marking daily section attendance.
 * Validates session, checks role permissions, and runs atomic database transaction.
 */
export async function markDailyAttendanceAction(input: MarkDailyAttendanceInput) {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return {
      success: false,
      error: guard.error,
    };
  }

  const validation = MarkDailyAttendanceSchema.safeParse(input);
  if (!validation.success) {
    const errorMsg = validation.error.errors.map((e) => e.message).join(', ');
    return {
      success: false,
      error: errorMsg || 'Invalid attendance payload.',
    };
  }

  const { tenantId, userId } = guard.context;

  try {
    if (guard.context.role === Role.TEACHER) {
      const assigned = await AttendanceService.getTeacherSections(userId, tenantId);
      if (!assigned.some((section) => section.id === validation.data.sectionId)) {
        return { success: false, error: 'This class is not assigned to you.' };
      }
    }
    const result = await AttendanceService.markDailyAttendance(
      validation.data,
      tenantId,
      userId
    );

    return {
      success: true,
      count: result.count,
      date: result.date,
      sectionId: result.sectionId,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to record attendance.';
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Server Action to retrieve the student roster and current attendance status for a section and date.
 */
export async function getSectionAttendanceRosterAction(sectionId: string, dateStr: string) {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    if (guard.context.role === Role.TEACHER) {
      const assigned = await AttendanceService.getTeacherSections(guard.context.userId, guard.context.tenantId);
      if (!assigned.some((section) => section.id === sectionId)) {
        return { success: false, error: 'This class is not assigned to you.' };
      }
    }
    const data = await AttendanceService.getSectionAttendanceRoster(
      sectionId,
      dateStr,
      guard.context.tenantId
    );
    return { success: true, data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load section roster.';
    return { success: false, error: message };
  }
}

/**
 * Server Action to retrieve all sections assigned to the logged-in teacher.
 */
export async function getTeacherSectionsAction() {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId } = guard.context;

  try {
    const sections = await AttendanceService.getTeacherSections(userId, tenantId);
    return { success: true, sections };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load teacher sections.';
    return { success: false, error: message };
  }
}

/**
 * Server Action to retrieve today's assigned periods and active substitution alerts for the logged-in teacher.
 */
export async function getTeacherTodayScheduleAction() {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId } = guard.context;

  try {
    const data = await AttendanceService.getTeacherTodaySchedule(userId, tenantId, new Date());
    return { success: true, data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load today schedule.';
    return { success: false, error: message };
  }
}

/**
 * Server Action to acknowledge / accept a substitution period notification.
 */
export async function acknowledgeSubstitutionAction(substitutionId: string) {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    await query(
      `INSERT INTO audit_logs (actor_role, actor_email, action, resource_type, resource_id, status)
       VALUES ($1, $2, 'SUBSTITUTION_ACKNOWLEDGED', 'TeacherSubstitution', $3, 'success');`,
      [guard.context.role, guard.context.userId, substitutionId]
    ).catch(fallbackOnOptionalError([]));

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to acknowledge substitution.';
    return { success: false, error: message };
  }
}

/**
 * Teacher check-in: creates StaffAttendance record with check_in_time = now.
 */
export async function markTeacherCheckInAction() {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId } = guard.context;
  const todayStr = new Date().toISOString().split('T')[0];

  try {
    await ensureAttendanceSchema();

    const existingRows = await query<{
      id: string;
      check_in_time: Date | string | null;
      check_out_time: Date | string | null;
    }>(
      `SELECT id::text, check_in_time, check_out_time
       FROM institutional_staff_attendance
       WHERE institution_id::text = $1 AND user_id = $2 AND date = $3::date
       LIMIT 1;`,
      [tenantId, userId, todayStr]
    );

    const existing = existingRows[0];
    if (existing) {
      return {
        success: false,
        error: 'Already checked in today.',
        alreadyCheckedIn: true,
        checkInTime: existing.check_in_time ? new Date(existing.check_in_time).toISOString() : null,
        checkOutTime: existing.check_out_time ? new Date(existing.check_out_time).toISOString() : null,
      };
    }

    const inserted = await query<{ check_in_time: Date | string }>(
      `INSERT INTO institutional_staff_attendance (institution_id, user_id, date, status, check_in_time)
       VALUES ($1::uuid, $2, $3::date, 'PRESENT', NOW())
       RETURNING check_in_time;`,
      [tenantId, userId, todayStr]
    );

    return {
      success: true,
      checkInTime: inserted[0]?.check_in_time ? new Date(inserted[0].check_in_time).toISOString() : new Date().toISOString(),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to check in.';
    return { success: false, error: message };
  }
}

/**
 * Teacher check-out: updates check_out_time on today's StaffAttendance.
 */
export async function markTeacherCheckOutAction() {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId } = guard.context;
  const todayStr = new Date().toISOString().split('T')[0];

  try {
    await ensureAttendanceSchema();

    const existingRows = await query<{ id: string; check_out_time: Date | string | null }>(
      `SELECT id::text, check_out_time
       FROM institutional_staff_attendance
       WHERE institution_id::text = $1 AND user_id = $2 AND date = $3::date
       LIMIT 1;`,
      [tenantId, userId, todayStr]
    );

    const existing = existingRows[0];
    if (!existing) {
      return { success: false, error: 'No check-in found for today. Please check in first.' };
    }

    if (existing.check_out_time) {
      return {
        success: false,
        error: 'Already checked out today.',
        checkOutTime: new Date(existing.check_out_time).toISOString(),
      };
    }

    const updated = await query<{ check_out_time: Date | string }>(
      `UPDATE institutional_staff_attendance
       SET check_out_time = NOW()
       WHERE id::text = $1
       RETURNING check_out_time;`,
      [existing.id]
    );

    return {
      success: true,
      checkOutTime: updated[0]?.check_out_time ? new Date(updated[0].check_out_time).toISOString() : new Date().toISOString(),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to check out.';
    return { success: false, error: message };
  }
}

/**
 * Get teacher's attendance summary for a specific month.
 */
export async function getTeacherAttendanceSummaryAction(month?: number, year?: number) {
  const guard = await requireAuthGuard([Role.TEACHER, Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId } = guard.context;

  try {
    await ensureAttendanceSchema();

    const now = new Date();
    const m = month ?? now.getMonth();
    const y = year ?? now.getFullYear();

    const startDate = new Date(Date.UTC(y, m, 1)).toISOString().split('T')[0];
    const endDate = new Date(Date.UTC(y, m + 1, 0)).toISOString().split('T')[0];
    const todayStr = now.toISOString().split('T')[0];

    const records = await query<{
      date: Date | string;
      status: string;
      check_in_time: Date | string | null;
      check_out_time: Date | string | null;
    }>(
      `SELECT date, status, check_in_time, check_out_time
       FROM institutional_staff_attendance
       WHERE institution_id::text = $1
         AND user_id = $2
         AND date >= $3::date
         AND date <= $4::date
       ORDER BY date ASC;`,
      [tenantId, userId, startDate, endDate]
    );

    const todayRecord = records.find((r) => {
      const rDateStr = new Date(r.date).toISOString().split('T')[0];
      return rDateStr === todayStr;
    });

    const present = records.filter((r) => String(r.status).toUpperCase() === 'PRESENT').length;
    const absent = records.filter((r) => String(r.status).toUpperCase() === 'ABSENT').length;
    const late = records.filter((r) => String(r.status).toUpperCase() === 'LATE').length;
    const totalDays = records.length;
    const percentage = totalDays > 0 ? Math.round((present / totalDays) * 100) : 100;

    return {
      success: true,
      summary: {
        present,
        absent,
        late,
        totalDays,
        percentage,
        month: m,
        year: y,
      },
      todayStatus: todayRecord
        ? {
            checkInTime: todayRecord.check_in_time ? new Date(todayRecord.check_in_time).toISOString() : null,
            checkOutTime: todayRecord.check_out_time ? new Date(todayRecord.check_out_time).toISOString() : null,
            status: todayRecord.status,
          }
        : null,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load attendance summary.';
    return { success: false, error: message };
  }
}

/**
 * Get student's attendance summary: overall stats, subject-wise, and day-by-day.
 */
export async function getStudentAttendanceSummaryAction(studentId: string) {
  const guard = await requireAuthGuard();
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId, userId, role, session } = guard.context;
  const email = session.email;

  try {
    await ensureAttendanceSchema();

    const studentRows = await query<{
      id: string;
      student_code: string | null;
      student_email: string | null;
      parent_email: string | null;
      class_grade: string | null;
      section: string | null;
    }>(
      `SELECT id::text, student_code, student_email, parent_email, class_grade, section
       FROM institutional_students
       WHERE institution_id::text = $1 AND (id::text = $2 OR student_code = $2)
       LIMIT 1;`,
      [tenantId, studentId]
    );

    const student = studentRows[0];
    if (!student) {
      return { success: false, error: 'Student not found in this institution.' };
    }

    if (role === Role.STUDENT) {
      const matchesIdentity =
        student.id === userId ||
        (email && student.student_email && student.student_email.toLowerCase() === email.toLowerCase());
      if (!matchesIdentity) {
        return { success: false, error: 'Forbidden: You can only view your own attendance records.' };
      }
    } else if (role === Role.PARENT) {
      const matchesParent =
        Boolean(email && student.parent_email && student.parent_email.toLowerCase() === email.toLowerCase());
      if (!matchesParent) {
        return { success: false, error: 'Forbidden: You can only view attendance for your linked children.' };
      }
    }

    const records = await query<{ date: Date | string; status: string }>(
      `SELECT date, status
       FROM institutional_attendance_records
       WHERE institution_id::text = $1
         AND (student_id::text = $2 OR ($3 IS NOT NULL AND student_code = $3))
       ORDER BY date ASC;`,
      [tenantId, student.id, student.student_code]
    );

    const totalDays = records.length;
    const present = records.filter((r) => String(r.status).toUpperCase() === 'PRESENT').length;
    const absent = records.filter((r) => String(r.status).toUpperCase() === 'ABSENT').length;
    const late = records.filter((r) => String(r.status).toUpperCase() === 'LATE').length;
    const percentage = totalDays > 0 ? Math.round((present / totalDays) * 100) : 100;

    const dailyRecords = records.map((r) => ({
      date: new Date(r.date).toISOString().split('T')[0],
      status: String(r.status).toUpperCase(),
    }));

    let subjectWise: Array<{ subjectName: string; subjectCode: string; total: number; present: number; percentage: number }> = [];

    if (student.class_grade) {
      const subjects = await query<{ subject: string }>(
        `SELECT DISTINCT subject
         FROM institutional_timetable_master
         WHERE institution_id::text = $1
           AND LOWER(TRIM(grade)) = LOWER(TRIM($2))
           AND ($3 IS NULL OR UPPER(TRIM(section)) = UPPER(TRIM($3)))
           AND is_break = false;`,
        [tenantId, student.class_grade, student.section]
      ).catch(fallbackOnOptionalError([]));

      subjectWise = subjects
        .filter((s) => Boolean(s.subject))
        .map((sub) => ({
          subjectName: sub.subject,
          subjectCode: sub.subject.slice(0, 3).toUpperCase(),
          total: totalDays,
          present,
          percentage,
        }));
    }

    return {
      success: true,
      summary: {
        totalDays,
        present,
        absent,
        late,
        percentage,
        dailyRecords,
        subjectWise,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load attendance summary.';
    return { success: false, error: message };
  }
}

/**
 * Admin overview: today's totals, classes not marked, class-wise breakdown, 7-day trend.
 */
export async function getAdminAttendanceOverviewAction() {
  const guard = await requireAuthGuard([Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId } = guard.context;

  try {
    await ensureAttendanceSchema();

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split('T')[0];

    const [sections, students, todayRecords, allSevenDaysRecords] = await Promise.all([
      query<{
        id: string;
        class_grade: string;
        section: string;
        teacher_name: string | null;
      }>(
        `SELECT c.id::text, c.class_grade, c.section,
                COALESCE(st.full_name, CONCAT_WS(' ', st.first_name, st.last_name)) AS teacher_name
         FROM institutional_classes c
         LEFT JOIN institutional_staff st ON st.id = c.homeroom_teacher_id
         WHERE c.institution_id::text = $1
         ORDER BY c.class_grade ASC, c.section ASC;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query<{
        id: string;
        class_id: string | null;
        class_grade: string | null;
        section: string | null;
      }>(
        `SELECT id::text, class_id::text, class_grade, section
         FROM institutional_students
         WHERE institution_id::text = $1 AND COALESCE(status, 'active') = 'active';`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query<{ status: string; section_id: string | null; class_id: string | null; student_id: string | null }>(
        `SELECT status, section_id::text, class_id::text, student_id::text
         FROM institutional_attendance_records
         WHERE institution_id::text = $1 AND date = $2::date;`,
        [tenantId, todayStr]
      ),
      query<{ status: string; date: Date | string }>(
        `SELECT status, date
         FROM institutional_attendance_records
         WHERE institution_id::text = $1 AND date >= $2::date AND date <= $3::date;`,
        [tenantId, sevenDaysAgoStr, todayStr]
      ),
    ]);

    const totalPresent = todayRecords.filter((r) => String(r.status).toUpperCase() === 'PRESENT').length;
    const totalAbsent = todayRecords.filter((r) => String(r.status).toUpperCase() === 'ABSENT').length;
    const totalLate = todayRecords.filter((r) => String(r.status).toUpperCase() === 'LATE').length;
    const totalMarked = todayRecords.length;
    const totalStudents = students.length;
    const attendancePercentage = totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : 0;

    const studentSectionMap = new Map<string, string>();
    const sectionStudentCounts = new Map<string, number>();

    for (const sec of sections) {
      let cnt = 0;
      for (const stu of students) {
        const matches =
          stu.class_id === sec.id ||
          (stu.class_grade?.trim().toLowerCase() === sec.class_grade.trim().toLowerCase() &&
            (stu.section || 'A').trim().toUpperCase() === (sec.section || 'A').trim().toUpperCase());
        if (matches) {
          cnt += 1;
          studentSectionMap.set(stu.id, sec.id);
        }
      }
      sectionStudentCounts.set(sec.id, cnt);
    }

    const markedSectionIds = new Set<string>();
    for (const r of todayRecords) {
      if (r.section_id) markedSectionIds.add(r.section_id);
      else if (r.class_id) markedSectionIds.add(r.class_id);
      else if (r.student_id && studentSectionMap.has(r.student_id)) {
        markedSectionIds.add(studentSectionMap.get(r.student_id)!);
      }
    }

    const classesNotMarked = sections
      .filter((s) => !markedSectionIds.has(s.id) && (sectionStudentCounts.get(s.id) || 0) > 0)
      .map((s) => ({
        id: s.id,
        className: s.class_grade,
        sectionName: s.section,
        classTeacherName: s.teacher_name?.trim() || 'Unassigned',
        studentCount: sectionStudentCounts.get(s.id) || 0,
      }));

    const classWise = sections.map((s) => {
      const sectionRecords = todayRecords.filter(
        (r) =>
          r.section_id === s.id ||
          r.class_id === s.id ||
          (r.student_id && studentSectionMap.get(r.student_id) === s.id)
      );
      const sPresent = sectionRecords.filter((r) => String(r.status).toUpperCase() === 'PRESENT').length;
      const sAbsent = sectionRecords.filter((r) => String(r.status).toUpperCase() === 'ABSENT').length;
      const sLate = sectionRecords.filter((r) => String(r.status).toUpperCase() === 'LATE').length;
      const sTotal = sectionRecords.length;

      return {
        id: s.id,
        className: s.class_grade,
        sectionName: s.section,
        totalStudents: sectionStudentCounts.get(s.id) || 0,
        present: sPresent,
        absent: sAbsent,
        late: sLate,
        percentage: sTotal > 0 ? Math.round((sPresent / sTotal) * 100) : 0,
        isMarked: sTotal > 0,
      };
    });

    const trend: Array<{ date: string; dayLabel: string; percentage: number; total: number; present: number }> = [];
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const recordsByDay = new Map<string, Array<{ status: string }>>();

    for (const record of allSevenDaysRecords) {
      const dayKey = new Date(record.date).toISOString().split('T')[0];
      const list = recordsByDay.get(dayKey) || [];
      list.push(record);
      recordsByDay.set(dayKey, list);
    }

    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dayKey = d.toISOString().split('T')[0];
      const dayRecords = recordsByDay.get(dayKey) || [];
      const dayPresent = dayRecords.filter((r) => String(r.status).toUpperCase() === 'PRESENT').length;
      const dayTotal = dayRecords.length;

      trend.push({
        date: dayKey,
        dayLabel: dayLabels[d.getDay()],
        percentage: dayTotal > 0 ? Math.round((dayPresent / dayTotal) * 100) : 0,
        total: dayTotal,
        present: dayPresent,
      });
    }

    return {
      success: true,
      overview: {
        totalPresent,
        totalAbsent,
        totalLate,
        totalStudents,
        attendancePercentage,
        classesNotMarked,
        classWise,
        trend,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load attendance overview.';
    return { success: false, error: message };
  }
}

/**
 * Export attendance data as CSV or XLSX for a date range.
 */
export async function exportAttendanceDataAction(
  startDate: string,
  endDate: string,
  format: 'csv' | 'xlsx' = 'csv'
) {
  const guard = await requireAuthGuard([Role.ADMIN, Role.SUPER_ADMIN]);
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  const { tenantId } = guard.context;

  try {
    await ensureAttendanceSchema();

    const records = await query<{
      date: Date | string;
      status: string;
      remarks: string | null;
      full_name: string | null;
      first_name: string | null;
      last_name: string | null;
      admission_number: string | null;
      student_code: string | null;
      class_grade: string | null;
      section: string | null;
    }>(
      `SELECT a.date, a.status, a.remarks,
              s.full_name, s.first_name, s.last_name,
              s.admission_number, s.student_code, s.class_grade, s.section
       FROM institutional_attendance_records a
       LEFT JOIN institutional_students s
         ON s.institution_id = a.institution_id
        AND (s.id = a.student_id OR (a.student_code IS NOT NULL AND s.student_code = a.student_code))
       WHERE a.institution_id::text = $1
         AND a.date >= $2::date
         AND a.date <= $3::date
       ORDER BY a.date ASC, COALESCE(s.full_name, s.first_name) ASC;`,
      [tenantId, startDate, endDate]
    );

    const rows = records.map((r) => ({
      Date: new Date(r.date).toISOString().split('T')[0],
      'Student Name':
        r.full_name?.trim() || [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Student',
      'Admission No': r.admission_number || r.student_code || '-',
      Class: r.class_grade ?? '-',
      Section: r.section ?? '-',
      Status: r.status,
      Remarks: r.remarks ?? '',
    }));

    if (format === 'xlsx') {
      const { createExcelWorkbookBuffer } = await import('@/lib/excel');
      const columns = [
        { header: 'Date', key: 'Date', width: 15 },
        { header: 'Student Name', key: 'Student Name', width: 24 },
        { header: 'Admission No', key: 'Admission No', width: 18 },
        { header: 'Class', key: 'Class', width: 14 },
        { header: 'Section', key: 'Section', width: 12 },
        { header: 'Status', key: 'Status', width: 15 },
        { header: 'Remarks', key: 'Remarks', width: 24 },
      ];
      const buffer = await createExcelWorkbookBuffer('Attendance', columns, rows);
      return {
        success: true,
        data: buffer.toString('base64'),
        fileName: `attendance_${startDate}_to_${endDate}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        format: 'xlsx' as const,
      };
    }

    if (rows.length === 0) {
      return {
        success: true,
        data: '',
        fileName: `attendance_${startDate}_to_${endDate}.csv`,
        mimeType: 'text/csv',
        format: 'csv' as const,
      };
    }

    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((row) =>
        headers
          .map((h) => {
            const val = String(row[h as keyof typeof row] ?? '');
            return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
          })
          .join(',')
      ),
    ];

    return {
      success: true,
      data: csvLines.join('\n'),
      fileName: `attendance_${startDate}_to_${endDate}.csv`,
      mimeType: 'text/csv',
      format: 'csv' as const,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to export attendance data.';
    return { success: false, error: message };
  }
}
