import { query, getDbPool, fallbackOnOptionalError } from '@/lib/db';
import type { MarkDailyAttendanceInput } from '@/lib/validations/attendance';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'EXCUSED';
export type DayOfWeek =
  | 'SUNDAY'
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY';

export interface StudentRosterItem {
  id: string;
  userId: string;
  admissionNumber: string;
  rollNumber: number | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  status: AttendanceStatus;
  remarks: string | null;
}

export interface SectionInfo {
  id: string;
  name: string;
  classGradeId: string;
  classGradeName: string;
  isClassTeacher: boolean;
}

export interface TeacherPeriodScheduleItem {
  id: string;
  periodName: string;
  order: number;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  className: string;
  sectionName: string;
  subjectName: string;
  subjectCode: string;
  roomNumber?: string;
  isSubstitution: boolean;
  originalTeacherName?: string;
  substitutionReason?: string;
}

const idempotencyCache = new Map<
  string,
  { result: { success: boolean; count: number; date: string; sectionId: string }; expiresAt: number }
>();

function cleanupIdempotencyCache() {
  const now = Date.now();
  idempotencyCache.forEach((val, key) => {
    if (val.expiresAt < now) {
      idempotencyCache.delete(key);
    }
  });
}

let attendanceSchemaReady = false;

export async function ensureAttendanceSchema() {
  if (attendanceSchemaReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_attendance_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL,
      student_id UUID,
      student_code VARCHAR(80),
      class_id UUID,
      section_id UUID,
      date DATE NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
      remarks TEXT,
      marked_by VARCHAR(255),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS institutional_staff_attendance (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL,
      user_id VARCHAR(255) NOT NULL,
      date DATE NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
      check_in_time TIMESTAMPTZ,
      check_out_time TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `).catch(fallbackOnOptionalError([]));
  attendanceSchemaReady = true;
}

function splitFullName(fullName?: string | null, first?: string | null, last?: string | null): { firstName: string; lastName: string } {
  if (first) {
    return { firstName: first, lastName: last || '' };
  }
  const trimmed = String(fullName || 'Student').trim();
  const parts = trimmed.split(/\s+/);
  return {
    firstName: parts[0] || 'Student',
    lastName: parts.slice(1).join(' '),
  };
}

export class AttendanceService {
  /**
   * Atomically records daily attendance for a class section inside a PostgreSQL transaction.
   * Supports clientMutationId idempotency for safe offline queue sync.
   */
  static async markDailyAttendance(
    input: MarkDailyAttendanceInput,
    tenantId: string,
    markedByUserId?: string
  ): Promise<{ success: boolean; count: number; date: string; sectionId: string }> {
    if (!tenantId) {
      throw new Error('Tenant isolation security violation: tenantId is required');
    }

    if (input.clientMutationId) {
      cleanupIdempotencyCache();
      const cacheKey = `${tenantId}:${input.clientMutationId}`;
      const cached = idempotencyCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.result;
      }
    }

    const sectionRows = await query<{ id: string; class_grade: string; section: string }>(
      `SELECT id, class_grade, section
       FROM institutional_classes
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [input.sectionId, tenantId]
    );

    if (sectionRows.length === 0) {
      throw new Error('Section not found or unauthorized tenant access.');
    }

    await ensureAttendanceSchema();

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const studentIds = input.records.map((r) => r.studentId);
      const studentCodeRows = studentIds.length
        ? await client.query(
            `SELECT id::text, student_code
             FROM institutional_students
             WHERE institution_id::text = $1 AND id::text = ANY($2::text[]);`,
            [tenantId, studentIds]
          )
        : { rows: [] };

      const codeMap = new Map(
        (studentCodeRows.rows as Array<{ id: string; student_code: string | null }>).map((r) => [
          r.id,
          r.student_code,
        ])
      );

      const existingRows = studentIds.length
        ? await client.query(
            `SELECT id::text, student_id::text
             FROM institutional_attendance_records
             WHERE institution_id::text = $1
               AND date = $2::date
               AND student_id::text = ANY($3::text[]);`,
            [tenantId, input.date, studentIds]
          )
        : { rows: [] };

      const existingMap = new Map(
        (existingRows.rows as Array<{ id: string; student_id: string }>).map((r) => [
          r.student_id,
          r.id,
        ])
      );

      for (const record of input.records) {
        const existingId = existingMap.get(record.studentId);
        const remarks = record.remarks?.trim() || null;

        if (existingId) {
          await client.query(
            `UPDATE institutional_attendance_records
             SET status = $1,
                 remarks = $2,
                 marked_by = $3,
                 updated_at = NOW()
             WHERE id::text = $4;`,
            [record.status, remarks, markedByUserId || null, existingId]
          );
        } else {
          await client.query(
            `INSERT INTO institutional_attendance_records (
               institution_id, student_id, student_code, class_id, section_id, date, status, remarks, marked_by
             )
             VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $4::uuid, $5::date, $6, $7, $8);`,
            [
              tenantId,
              record.studentId,
              codeMap.get(record.studentId) || null,
              input.sectionId,
              input.date,
              record.status,
              remarks,
              markedByUserId || null,
            ]
          );
        }
      }

      try {
        await client.query(
          `INSERT INTO audit_logs (actor_role, actor_email, action, resource_type, resource_id, status)
           VALUES ('Staff', $1, 'STUDENT_ATTENDANCE_MARKED', 'StudentAttendance', $2, 'success');`,
          [markedByUserId || 'teacher', input.sectionId]
        );
      } catch {
        // Defensive: never fail main transaction if audit logging fails
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    const result = {
      success: true,
      count: input.records.length,
      date: input.date,
      sectionId: input.sectionId,
    };

    if (input.clientMutationId) {
      idempotencyCache.set(`${tenantId}:${input.clientMutationId}`, {
        result,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
    }

    return result;
  }

  /**
   * Retrieves the student attendance roster for a specific section and date.
   */
  static async getSectionAttendanceRoster(
    sectionId: string,
    dateStr: string,
    tenantId: string
  ): Promise<{
    section: SectionInfo;
    date: string;
    isAlreadyMarked: boolean;
    students: StudentRosterItem[];
  }> {
    const sectionRows = await query<{ id: string; class_grade: string; section: string }>(
      `SELECT id::text, class_grade, section
       FROM institutional_classes
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [sectionId, tenantId]
    );

    const section = sectionRows[0];
    if (!section) {
      throw new Error('Section not found for tenant.');
    }

    await ensureAttendanceSchema();

    const students = await query<{
      id: string;
      admission_number: string | null;
      student_code: string | null;
      roll_number: string | null;
      full_name: string | null;
      first_name: string | null;
      last_name: string | null;
      att_status: string | null;
      att_remarks: string | null;
    }>(
      `SELECT s.id::text, s.admission_number, s.student_code, s.roll_number,
              s.full_name, s.first_name, s.last_name,
              a.status AS att_status, a.remarks AS att_remarks
       FROM institutional_students s
       LEFT JOIN institutional_attendance_records a
         ON a.institution_id = s.institution_id
        AND (a.student_id = s.id OR (a.student_code IS NOT NULL AND a.student_code = s.student_code))
        AND a.date = $2::date
       WHERE s.institution_id::text = $1
         AND COALESCE(s.status, 'active') = 'active'
         AND (
           s.class_id::text = $3
           OR (LOWER(TRIM(COALESCE(s.class_grade, ''))) = LOWER(TRIM($4))
               AND UPPER(TRIM(COALESCE(s.section, 'A'))) = UPPER(TRIM($5)))
         )
       ORDER BY s.roll_number ASC NULLS LAST, COALESCE(s.full_name, s.first_name) ASC;`,
      [tenantId, dateStr, sectionId, section.class_grade, section.section || 'A']
    );

    const isAlreadyMarked = students.some((s) => Boolean(s.att_status));

    const roster: StudentRosterItem[] = students.map((s) => {
      const { firstName, lastName } = splitFullName(s.full_name, s.first_name, s.last_name);
      const parsedRoll = s.roll_number ? parseInt(String(s.roll_number), 10) : NaN;
      const normalizedStatus = String(s.att_status || 'PRESENT').toUpperCase() as AttendanceStatus;
      return {
        id: s.id,
        userId: s.id,
        admissionNumber: s.admission_number || s.student_code || 'N/A',
        rollNumber: Number.isNaN(parsedRoll) ? null : parsedRoll,
        firstName,
        lastName,
        avatarUrl: null,
        status: normalizedStatus,
        remarks: s.att_remarks || null,
      };
    });

    return {
      section: {
        id: section.id,
        name: section.section || 'A',
        classGradeId: section.id,
        classGradeName: section.class_grade,
        isClassTeacher: false,
      },
      date: dateStr,
      isAlreadyMarked,
      students: roster,
    };
  }

  /**
   * Retrieves sections assigned to a teacher (homeroom/assigned grade+section or tenant sections).
   */
  static async getTeacherSections(teacherUserId: string, tenantId: string): Promise<SectionInfo[]> {
    const teacherRows = await query<{
      id: string;
      assigned_grade: string | null;
      assigned_section: string | null;
    }>(
      `SELECT id::text, assigned_grade, assigned_section
       FROM institutional_staff
       WHERE institution_id::text = $1 AND id::text = $2
       LIMIT 1;`,
      [tenantId, teacherUserId]
    ).catch(fallbackOnOptionalError([]));

    const teacher = teacherRows[0];

    const classRows = await query<{
      id: string;
      class_grade: string;
      section: string;
      homeroom_teacher_id: string | null;
    }>(
      `SELECT id::text, class_grade, section, homeroom_teacher_id::text
       FROM institutional_classes
       WHERE institution_id::text = $1
       ORDER BY class_grade ASC, section ASC;`,
      [tenantId]
    ).catch(fallbackOnOptionalError([]));

    const sectionMap = new Map<string, SectionInfo>();

    for (const c of classRows) {
      const isHomeroom = Boolean(teacher && c.homeroom_teacher_id === teacher.id);
      const isAssigned = Boolean(
        teacher?.assigned_grade &&
          c.class_grade.toLowerCase() === teacher.assigned_grade.toLowerCase() &&
          (!teacher.assigned_section ||
            c.section.toUpperCase() === teacher.assigned_section.toUpperCase())
      );

      if (isHomeroom || isAssigned) {
        sectionMap.set(c.id, {
          id: c.id,
          name: c.section || 'A',
          classGradeId: c.id,
          classGradeName: c.class_grade,
          isClassTeacher: isHomeroom,
        });
      }
    }

    if (sectionMap.size === 0) {
      for (const c of classRows.slice(0, 5)) {
        sectionMap.set(c.id, {
          id: c.id,
          name: c.section || 'A',
          classGradeId: c.id,
          classGradeName: c.class_grade,
          isClassTeacher: false,
        });
      }
    }

    return Array.from(sectionMap.values());
  }

  /**
   * Retrieves today's period schedule for a teacher from institutional_timetable_master.
   */
  static async getTeacherTodaySchedule(
    teacherUserId: string,
    tenantId: string,
    date: Date = new Date()
  ): Promise<{
    dayOfWeek: DayOfWeek;
    schedule: TeacherPeriodScheduleItem[];
    substitutions: TeacherPeriodScheduleItem[];
  }> {
    const dayNames: DayOfWeek[] = [
      'SUNDAY',
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
    ];
    const dayOfWeek = dayNames[date.getDay()];

    const entries = await query<{
      id: string;
      period_number: number;
      time_slot: string;
      start_time: string;
      end_time: string;
      is_break: boolean;
      grade: string;
      section: string;
      subject: string;
      room_number: string;
    }>(
      `SELECT id::text, period_number, time_slot, start_time, end_time, is_break,
              grade, section, subject, room_number
       FROM institutional_timetable_master
       WHERE institution_id::text = $1
         AND (teacher_id::text = $2 OR teacher_id IS NULL)
         AND UPPER(day_of_week) = $3
       ORDER BY period_number ASC;`,
      [tenantId, teacherUserId, dayOfWeek]
    ).catch(fallbackOnOptionalError([]));

    const schedule: TeacherPeriodScheduleItem[] = entries.map((t) => ({
      id: t.id,
      periodName: t.time_slot || `Period ${t.period_number}`,
      order: t.period_number || 1,
      startTime: t.start_time,
      endTime: t.end_time,
      isBreak: Boolean(t.is_break),
      className: t.grade,
      sectionName: t.section,
      subjectName: t.subject || 'Assigned Period',
      subjectCode: (t.subject || 'GEN').slice(0, 3).toUpperCase(),
      roomNumber: t.room_number,
      isSubstitution: false,
    }));

    return {
      dayOfWeek,
      schedule,
      substitutions: [],
    };
  }
}
