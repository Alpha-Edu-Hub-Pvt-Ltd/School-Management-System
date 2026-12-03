import { query, fallbackOnOptionalError } from '@/lib/db';
import {
  ValidateTimetableSlotSchema,
  ValidateTimetableSlotInput,
  FindAvailableSubstitutesSchema,
  FindAvailableSubstitutesInput,
  AssignSubstitutionSchema,
  AssignSubstitutionInput,
} from '@/lib/validations/substitution';

export interface ConflictCheckResult {
  hasConflict: boolean;
  conflictReason: string | null;
}

export interface AvailableSubstituteTeacher {
  teacherId: string;
  employeeId: string;
  name: string;
  department: string;
  specialization: string | null;
}

/**
 * Validates whether a timetable period assignment has section or teacher conflicts.
 */
export async function validateTimetableSlotConflict(
  tenantId: string,
  rawInput: ValidateTimetableSlotInput
): Promise<ConflictCheckResult> {
  const input = ValidateTimetableSlotSchema.parse(rawInput);

  const classRows = await query<{ class_grade: string; section: string }>(
    `SELECT class_grade, section FROM institutional_classes WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
    [input.sectionId, tenantId]
  ).catch(fallbackOnOptionalError([]));

  const slotRows = await query<{ period_number: number }>(
    `SELECT period_number FROM institutional_period_slots WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
    [input.periodTimeSlotId, tenantId]
  ).catch(fallbackOnOptionalError([]));

  const grade = classRows[0]?.class_grade;
  const section = classRows[0]?.section;
  const periodNumber = slotRows[0]?.period_number;

  if (grade && section && periodNumber !== undefined) {
    const sectionConflict = await query<{ id: string; subject: string }>(
      `SELECT id::text, subject
       FROM institutional_timetable_master
       WHERE institution_id::text = $1
         AND LOWER(TRIM(grade)) = LOWER(TRIM($2))
         AND UPPER(TRIM(section)) = UPPER(TRIM($3))
         AND UPPER(TRIM(day_of_week)) = UPPER(TRIM($4))
         AND period_number = $5
         AND ($6::text IS NULL OR id::text != $6)
       LIMIT 1;`,
      [tenantId, grade, section, input.dayOfWeek, periodNumber, input.excludeEntryId || null]
    ).catch(fallbackOnOptionalError([]));

    if (sectionConflict[0]) {
      return {
        hasConflict: true,
        conflictReason: `Section already has subject '${sectionConflict[0].subject || 'Unknown'}' scheduled for this period.`,
      };
    }
  }

  if (input.teacherId && periodNumber !== undefined) {
    const teacherConflict = await query<{ grade: string; section: string }>(
      `SELECT grade, section
       FROM institutional_timetable_master
       WHERE institution_id::text = $1
         AND teacher_id::text = $2
         AND UPPER(TRIM(day_of_week)) = UPPER(TRIM($3))
         AND period_number = $4
         AND ($5::text IS NULL OR id::text != $5)
       LIMIT 1;`,
      [tenantId, input.teacherId, input.dayOfWeek, periodNumber, input.excludeEntryId || null]
    ).catch(fallbackOnOptionalError([]));

    if (teacherConflict[0]) {
      const conflictingClass = `${teacherConflict[0].grade} - ${teacherConflict[0].section}`;
      return {
        hasConflict: true,
        conflictReason: `Teacher is already assigned to ${conflictingClass} during this period.`,
      };
    }
  }

  return { hasConflict: false, conflictReason: null };
}

/**
 * Finds all active teachers in a tenant who are free during the given period and date.
 */
export async function findAvailableSubstitutes(
  tenantId: string,
  rawInput: FindAvailableSubstitutesInput
): Promise<AvailableSubstituteTeacher[]> {
  const input = FindAvailableSubstitutesSchema.parse(rawInput);
  const targetDate = new Date(input.date);
  const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const dayOfWeek = dayNames[targetDate.getUTCDay()];

  const slotRows = await query<{ period_number: number }>(
    `SELECT period_number FROM institutional_period_slots WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
    [input.periodTimeSlotId, tenantId]
  ).catch(fallbackOnOptionalError([]));
  const periodNumber = slotRows[0]?.period_number;

  const busyIdsRows =
    periodNumber !== undefined
      ? await query<{ teacher_id: string }>(
          `SELECT DISTINCT teacher_id::text
           FROM institutional_timetable_master
           WHERE institution_id::text = $1
             AND UPPER(TRIM(day_of_week)) = $2
             AND period_number = $3
             AND teacher_id IS NOT NULL;`,
          [tenantId, dayOfWeek, periodNumber]
        ).catch(fallbackOnOptionalError([]))
      : [];

  const busySet = new Set(busyIdsRows.map((r) => r.teacher_id));

  const staffRows = await query<{
    id: string;
    staff_code: string | null;
    employee_id: string | null;
    full_name: string | null;
    first_name: string | null;
    last_name: string | null;
    department: string | null;
    assigned_subject: string | null;
  }>(
    `SELECT id::text, staff_code, employee_id, full_name, first_name, last_name, department, assigned_subject
     FROM institutional_staff
     WHERE institution_id::text = $1
       AND COALESCE(status, 'active') = 'active'
       AND LOWER(COALESCE(role, 'teacher')) IN ('teacher', 'faculty', 'staff');`,
    [tenantId]
  );

  return staffRows
    .filter((t) => !busySet.has(t.id))
    .map((t) => ({
      teacherId: t.id,
      employeeId: t.staff_code || t.employee_id || 'STAFF',
      name: t.full_name?.trim() || [t.first_name, t.last_name].filter(Boolean).join(' ') || 'Faculty',
      department: t.department || 'Academic',
      specialization: t.assigned_subject || null,
    }));
}

/**
 * Assigns a substitute teacher to a specific timetable entry on a date and records an audit event.
 */
export async function assignTeacherSubstitution(
  tenantId: string,
  rawInput: AssignSubstitutionInput
) {
  const input = AssignSubstitutionSchema.parse(rawInput);

  const [entryRows, subRows] = await Promise.all([
    query<{ id: string; grade: string; section: string; subject: string; teacher_id: string | null }>(
      `SELECT id::text, grade, section, subject, teacher_id::text
       FROM institutional_timetable_master
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [input.timetableEntryId, tenantId]
    ),
    query<{ id: string; full_name: string | null; first_name: string | null; last_name: string | null }>(
      `SELECT id::text, full_name, first_name, last_name
       FROM institutional_staff
       WHERE id::text = $1 AND institution_id::text = $2
       LIMIT 1;`,
      [input.substituteTeacherId, tenantId]
    ),
  ]);

  const entry = entryRows[0];
  const sub = subRows[0];
  if (!entry) throw new Error('Timetable entry not found for this institution.');
  if (!sub) throw new Error('Substitute teacher not found for this institution.');

  const subName = sub.full_name?.trim() || [sub.first_name, sub.last_name].filter(Boolean).join(' ') || 'Substitute';

  const scheduleRows = await query<{ id: string }>(
    `INSERT INTO institutional_schedules (institution_id, title, description, event_date, category)
     VALUES ($1::uuid, $2, $3, $4::date, 'substitution')
     RETURNING id::text;`,
    [
      tenantId,
      `Substitution: ${entry.grade}-${entry.section} (${entry.subject})`,
      `Assigned ${subName}. Reason: ${input.reason || 'Teacher unavailable'}`,
      input.date,
    ]
  );

  await query(
    `INSERT INTO audit_logs (actor_role, actor_email, action, resource_type, resource_id, status)
     VALUES ('Admin', $1, 'TEACHER_SUBSTITUTION_ASSIGNED', 'Timetable', $2, 'success');`,
    [input.assignedById, entry.id]
  ).catch(fallbackOnOptionalError([]));

  return {
    id: scheduleRows[0]?.id || entry.id,
    timetableEntryId: entry.id,
    substituteTeacherId: sub.id,
    substituteTeacherName: subName,
    date: input.date,
    reason: input.reason || null,
    status: 'ASSIGNED',
  };
}
