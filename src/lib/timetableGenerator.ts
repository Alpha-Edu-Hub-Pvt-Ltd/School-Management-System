import { query, fallbackOnOptionalError } from '@/lib/db';
import { parseTimeToMinutes } from '@/lib/examUtils';
import { gradeToRoman, parseSubjectRoman } from '@/lib/subjectGrades';

export interface TimeSlotConfig {
  number: number;
  startTime: string;
  endTime: string;
  label: string;
}

export const ALL_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const TIMETABLE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;

export const TIMETABLE_PERIODS: TimeSlotConfig[] = [
  { number: 1, startTime: '08:30 AM', endTime: '09:15 AM', label: 'Period 1' },
  { number: 2, startTime: '09:15 AM', endTime: '10:00 AM', label: 'Period 2' },
  { number: 3, startTime: '10:15 AM', endTime: '11:00 AM', label: 'Period 3' },
  { number: 4, startTime: '11:00 AM', endTime: '11:45 AM', label: 'Period 4' },
  { number: 5, startTime: '12:30 PM', endTime: '01:15 PM', label: 'Period 5' },
  { number: 6, startTime: '01:15 PM', endTime: '02:00 PM', label: 'Period 6' },
];

export interface SubjectRule {
  subject: string;
  periodsPerWeek: number;
}

export interface LabRoomMapping {
  keyword: string;
  room_number: string;
}

export interface TeacherConstraintRule {
  teacherId?: string;
  teacherName?: string;
  unavailableDays?: string[];
  unavailablePeriods?: number[];
  maxPeriodsPerDay?: number;
  maxConsecutivePeriods?: number;
}

export interface FixedSlotDirective {
  classId?: string;
  grade?: string;
  section?: string;
  day_of_week: string;
  period_number: number;
  subject: string;
  teacher_id?: string;
  teacher_name?: string;
  room_number?: string;
}

export interface TimetableGeneratorOptions {
  workingDays?: string[];
  saturdayPeriodsLimit?: number | null;
  maxConsecutivePeriods?: number;
  labRooms?: LabRoomMapping[];
  targetClassIds?: string[];
  preservedSlots?: TimetableSlot[];
  teacherConstraints?: TeacherConstraintRule[];
  fixedSlots?: FixedSlotDirective[];
}

const DEPARTMENT_SUBJECT_ALIASES: Record<string, string[]> = {
  science: ['science', 'physics', 'chemistry', 'biology', 'evs', 'environmental', 'botany', 'zoology', 'lab'],
  physics: ['physics', 'science'],
  chemistry: ['chemistry', 'science'],
  biology: ['biology', 'science', 'botany', 'zoology'],
  mathematics: ['math', 'mathematics', 'maths', 'algebra', 'geometry', 'calculus', 'statistics', 'trigonometry', 'arithmetic'],
  english: ['english', 'literature', 'grammar', 'language', 'composition'],
  hindi: ['hindi', 'sanskrit', 'language'],
  languages: ['english', 'hindi', 'sanskrit', 'french', 'spanish', 'german', 'urdu', 'language', 'literature'],
  social: ['social', 'history', 'geography', 'civics', 'political science', 'economics', 'sociology', 'humanities', 'sst'],
  humanities: ['history', 'geography', 'civics', 'political science', 'sociology', 'psychology', 'humanities', 'social'],
  commerce: ['commerce', 'accountancy', 'accounts', 'business studies', 'economics', 'finance', 'entrepreneurship'],
  computer: ['computer', 'cs', 'it', 'informatics', 'coding', 'programming', 'ai', 'data science', 'technology'],
  arts: ['art', 'music', 'dance', 'fine arts', 'drawing', 'painting', 'craft', 'drama'],
  physical: ['physical education', 'pe', 'sports', 'pt', 'yoga', 'games', 'athletics', 'fitness'],
  sports: ['physical education', 'pe', 'sports', 'pt', 'yoga', 'games', 'athletics'],
};

export function doesDepartmentMatchSubject(
  department?: string | null,
  subject?: string | null,
  subjectCategory?: string | null
): boolean {
  const deptLower = String(department || '').trim().toLowerCase();
  const subLower = String(subject || '').trim().toLowerCase();
  const catLower = String(subjectCategory || '').trim().toLowerCase();
  if (!deptLower || !subLower) return false;
  if (deptLower.includes(subLower) || subLower.includes(deptLower)) return true;
  if (catLower && (deptLower.includes(catLower) || catLower.includes(deptLower))) return true;

  for (const [deptKey, keywords] of Object.entries(DEPARTMENT_SUBJECT_ALIASES)) {
    const deptHit = deptLower.includes(deptKey) || keywords.some((kw) => deptLower.includes(kw));
    if (!deptHit) continue;
    if (keywords.some((kw) => subLower.includes(kw) || kw.includes(subLower))) {
      return true;
    }
    if (catLower && keywords.some((kw) => catLower.includes(kw))) {
      return true;
    }
  }
  return false;
}

export const DEFAULT_GRADE_CURRICULUM: Record<string, SubjectRule[]> = {
  '12': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Physics', periodsPerWeek: 6 },
    { subject: 'Chemistry', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 4 },
    { subject: 'Physical Education', periodsPerWeek: 3 },
  ],
  '11': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Physics', periodsPerWeek: 6 },
    { subject: 'Chemistry', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 4 },
    { subject: 'Physical Education', periodsPerWeek: 3 },
  ],
  '10': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Biology', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 2 },
  ],
  '9': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Biology', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 2 },
  ],
  '8': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 5 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 4 },
    { subject: 'Hindi', periodsPerWeek: 4 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 3 },
  ],
};

export interface TimetableSlot {
  class_id?: string | null;
  class_name: string;
  grade: string;
  section: string;
  room_number: string;
  day_of_week: string;
  period_number: number;
  time_slot: string;
  start_time: string;
  end_time: string;
  subject: string;
  subject_id?: string | null;
  teacher_id: string;
  teacher_name: string;
  is_break: boolean;
}

export interface GeneratorResult {
  slots: TimetableSlot[];
  conflicts: number;
  conflictDetails: string[];
  shortfalls: string[];
  unqualifiedAssignments: number;
  workingDays: string[];
  totalPeriods: number;
  classesCount: number;
  teachersCount: number;
  teacherWorkloads: Record<string, { name: string; designation: string; periods: number; hours: number }>;
  generatedAt: string;
}

function slotDurationHours(startTime: string, endTime: string): number {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null || e <= s) return 0.75;
  return (e - s) / 60;
}

export async function generateMasterTimetable(
  customCurriculumRules?: Record<string, SubjectRule[]>,
  institutionId?: string,
  options?: TimetableGeneratorOptions
): Promise<GeneratorResult> {
  const targetInstId = institutionId;
  const activeWorkingDays =
    Array.isArray(options?.workingDays) && options!.workingDays.length > 0
      ? options!.workingDays.filter((d) => (ALL_WEEKDAYS as readonly string[]).includes(d))
      : [...ALL_WEEKDAYS];
  const saturdayLimit =
    options?.saturdayPeriodsLimit !== undefined ? options.saturdayPeriodsLimit : 4;
  const maxConsecutive = Math.max(1, Number(options?.maxConsecutivePeriods) || 3);
  const labRooms: LabRoomMapping[] = Array.isArray(options?.labRooms) ? options!.labRooms : [];

  if (!targetInstId) {
    return {
      slots: [],
      conflicts: 0,
      conflictDetails: ['No active institution specified. Please select a valid campus context.'],
      shortfalls: [],
      unqualifiedAssignments: 0,
      workingDays: activeWorkingDays,
      totalPeriods: 0,
      classesCount: 0,
      teachersCount: 0,
      teacherWorkloads: {},
      generatedAt: new Date().toISOString(),
    };
  }

  // 1. Fetch canonical classrooms, mapped subjects, bell timings, and teachers concurrently
  const [rawClasses, rawClassSubjects, periodRows, staff, staffSubjectRows] = await Promise.all([
    query(
      `SELECT id, class_grade, section, class_label, room_number, academic_year, subjects
       FROM institutional_classes
       WHERE institution_id = $1 AND is_active = true
       ORDER BY class_grade DESC, section ASC;`,
      [targetInstId]
    ),
    query(
      `SELECT cs.class_id, cs.subject_id, cs.teacher_id, cs.periods_per_week, s.name as subject_name, s.category as subject_category
       FROM institutional_class_subjects cs
       JOIN institutional_subjects s ON s.id = cs.subject_id
       WHERE cs.institution_id = $1
       ORDER BY s.name ASC;`,
      [targetInstId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT slot_order, label, start_time, end_time, is_break
       FROM institutional_period_slots
       WHERE institution_id = $1
       ORDER BY slot_order ASC;`,
      [targetInstId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, staff_code, full_name, designation, department, academic_duties
       FROM institutional_staff
       WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active'
       ORDER BY full_name ASC;`,
      [targetInstId]
    ),
    query(
      `SELECT ss.staff_id, ss.subject_id, ss.is_primary, ss.max_periods_per_week, s.name as subject_name
       FROM institutional_staff_subjects ss
       LEFT JOIN institutional_subjects s ON s.id = ss.subject_id
       WHERE ss.institution_id = $1;`,
      [targetInstId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const classSubjectByClassId = new Map<string, any[]>();
  const subjectIdLookup = new Map<string, string>();
  const subjectCategoryLookup = new Map<string, string>();
  rawClassSubjects.forEach((cs: any) => {
    if (!classSubjectByClassId.has(cs.class_id)) classSubjectByClassId.set(cs.class_id, []);
    classSubjectByClassId.get(cs.class_id)!.push(cs);
    if (cs.subject_name && cs.subject_id) {
      subjectIdLookup.set(`${cs.class_id}::${cs.subject_name.toLowerCase()}`, cs.subject_id);
      if (cs.subject_category) subjectCategoryLookup.set(cs.subject_name.toLowerCase(), cs.subject_category);
    }
  });

  const classrooms = rawClasses
    .filter((c: any) => !Array.isArray(options?.targetClassIds) || options!.targetClassIds.length === 0 || options!.targetClassIds.includes(c.id))
    .map((c: any) => ({
      id: c.id,
      room_number: c.room_number || 'TBD',
      name: c.class_label || `${c.class_grade} - ${c.section}`,
      assigned_grade: String(c.class_grade || '').replace(/^Class\s*/i, '').trim(),
      assigned_section: c.section || 'A',
      building_block: c.academic_year || 'Academic Block',
      subjects: Array.isArray(c.subjects) ? c.subjects : [],
      mappedSubjects: classSubjectByClassId.get(c.id) || [],
    }));

  if (classrooms.length === 0) {
    return {
      slots: [],
      conflicts: 0,
      conflictDetails: ['No active classes configured yet. Create classes first before generating a timetable.'],
      shortfalls: [],
      unqualifiedAssignments: 0,
      workingDays: activeWorkingDays,
      totalPeriods: 0,
      classesCount: 0,
      teachersCount: staff.length,
      teacherWorkloads: {},
      generatedAt: new Date().toISOString(),
    };
  }

  if (staff.length === 0) {
    return {
      slots: [],
      conflicts: 0,
      conflictDetails: ['No active teaching faculty found. Add teachers before generating a schedule.'],
      shortfalls: [],
      unqualifiedAssignments: 0,
      workingDays: activeWorkingDays,
      totalPeriods: 0,
      classesCount: classrooms.length,
      teachersCount: 0,
      teacherWorkloads: {},
      generatedAt: new Date().toISOString(),
    };
  }

  const activePeriods: TimeSlotConfig[] =
    periodRows && periodRows.length > 0
      ? periodRows
          .filter((p: any) => !p.is_break)
          .map((p: any) => ({
            number: p.slot_order,
            startTime: p.start_time,
            endTime: p.end_time,
            label: p.label,
          }))
      : TIMETABLE_PERIODS;

  const curriculumRules = customCurriculumRules || DEFAULT_GRADE_CURRICULUM;

  const staffSubjectIdsMap = new Map<string, Set<string>>();
  const staffPrimaryNamesMap = new Map<string, string[]>();
  const staffSecondaryNamesMap = new Map<string, string[]>();
  const staffMaxPeriodsMap = new Map<string, number>();
  staffSubjectRows.forEach((ss: any) => {
    if (!staffSubjectIdsMap.has(ss.staff_id)) staffSubjectIdsMap.set(ss.staff_id, new Set());
    if (ss.subject_id) staffSubjectIdsMap.get(ss.staff_id)!.add(ss.subject_id);
    if (ss.subject_name) {
      if (ss.is_primary === false) {
        if (!staffSecondaryNamesMap.has(ss.staff_id)) staffSecondaryNamesMap.set(ss.staff_id, []);
        staffSecondaryNamesMap.get(ss.staff_id)!.push(ss.subject_name);
      } else {
        if (!staffPrimaryNamesMap.has(ss.staff_id)) staffPrimaryNamesMap.set(ss.staff_id, []);
        staffPrimaryNamesMap.get(ss.staff_id)!.push(ss.subject_name);
      }
    }
    if (ss.max_periods_per_week) staffMaxPeriodsMap.set(ss.staff_id, Number(ss.max_periods_per_week));
  });

  const teachers = staff.map((t: any) => {
    const duties = t.academic_duties || {};
    const dbPrimary = staffPrimaryNamesMap.get(t.id) || [];
    const dbSecondary = staffSecondaryNamesMap.get(t.id) || [];
    const fallbackPrimary: string[] = Array.isArray(duties.primary_subjects)
      ? duties.primary_subjects
      : Array.isArray(duties.subjectsTaught)
      ? duties.subjectsTaught
      : Array.isArray(duties.subjects)
      ? duties.subjects
      : [];
    const fallbackSecondary: string[] = Array.isArray(duties.secondary_subjects) ? duties.secondary_subjects : [];

    const primarySubjects = dbPrimary.length > 0 ? dbPrimary : fallbackPrimary;
    const secondarySubjects = dbSecondary.length > 0 ? dbSecondary : fallbackSecondary;
    const subjects = Array.from(new Set([...primarySubjects, ...secondarySubjects]));

    const classesTaught: string[] =
      duties && Array.isArray(duties.classes_taught)
        ? duties.classes_taught.map((x: any) => String(x).trim().toLowerCase())
        : [];
    return {
      id: t.id,
      name: t.full_name,
      designation: t.designation || 'Teacher',
      department: t.department || 'General',
      primarySubjects,
      secondarySubjects,
      subjects,
      classesTaught,
      subjectIds: staffSubjectIdsMap.get(t.id) || new Set<string>(),
      maxPeriods: staffMaxPeriodsMap.get(t.id) || Number(duties.max_periods_per_week) || 30,
    };
  });

  // Build per-teacher availability & daily cap lookup from explicit constraints
  const teacherConstraintMap = new Map<string, {
    unavailableDays: Set<string>;
    unavailablePeriods: Set<number>;
    maxPeriodsPerDay: number | null;
    maxConsecutive: number;
  }>();
  (options?.teacherConstraints || []).forEach((rule) => {
    const matchedTeacher = teachers.find(
      (t) =>
        (rule.teacherId && t.id === rule.teacherId) ||
        (rule.teacherName && t.name.toLowerCase().includes(rule.teacherName.toLowerCase()))
    );
    if (!matchedTeacher) return;
    teacherConstraintMap.set(matchedTeacher.id, {
      unavailableDays: new Set((rule.unavailableDays || []).map((d) => String(d).trim().toLowerCase())),
      unavailablePeriods: new Set((rule.unavailablePeriods || []).map((p) => Number(p))),
      maxPeriodsPerDay: rule.maxPeriodsPerDay ? Math.max(1, Number(rule.maxPeriodsPerDay)) : null,
      maxConsecutive: rule.maxConsecutivePeriods ? Math.max(1, Number(rule.maxConsecutivePeriods)) : maxConsecutive,
    });
  });

  const isTeacherBlockedByConstraint = (teacherId: string, day: string, periodNumber: number): boolean => {
    const rule = teacherConstraintMap.get(teacherId);
    if (!rule) return false;
    if (rule.unavailableDays.has(day.toLowerCase())) return true;
    if (rule.unavailablePeriods.has(Number(periodNumber))) return true;
    if (rule.maxPeriodsPerDay !== null) {
      const usedToday = teacherDayPeriods.get(`${teacherId}::${day}`)?.size || 0;
      if (usedToday >= rule.maxPeriodsPerDay) return true;
    }
    return false;
  };

  const teacherAssignedPairLoad = new Map<string, number>();

  /**
   * Grade-level & Primary/Secondary subject qualifier:
   * - If subject is "Science VI" or class grade is "6" ("VI"), prioritize teachers with "Science VI" (Primary -> Secondary).
   * - A teacher who only teaches "Science VI" is strictly excluded from qualifying for Class 12 "Science" ("Science XII").
   */
  function getQualifiedTeachers(
    subject: string,
    subjectId?: string | null,
    classKey?: string,
    targetGrade?: string | null
  ) {
    const parsedTarget = parseSubjectRoman(subject);
    const targetBase = (parsedTarget.baseSubject || subject).toLowerCase();
    const effectiveRoman = parsedTarget.romanGrade || gradeToRoman(targetGrade) || null;
    const sLower = subject.toLowerCase();
    const sCategory = subjectCategoryLookup.get(sLower) || subjectCategoryLookup.get(targetBase) || '';
    const ckLower = String(classKey || '').toLowerCase();

    const baseMatches = (teacherSubRaw: string): boolean => {
      const p = parseSubjectRoman(teacherSubRaw);
      const b = p.baseSubject.toLowerCase();
      return b === targetBase || b.includes(targetBase) || targetBase.includes(b);
    };

    const scoreTeacher = (t: (typeof teachers)[number]): number => {
      let best = 0;

      // Evaluate explicit Primary then Secondary entries with grade-roman awareness
      const checkList = (list: string[], isPrimary: boolean) => {
        let hasMatchedSameBaseDifferentRoman = false;
        let hasMatchedSameBaseExactRoman = false;
        let hasMatchedSameBaseAnyGrade = false;

        for (const item of list) {
          if (!baseMatches(item)) continue;
          const parsedItem = parseSubjectRoman(item);
          if (effectiveRoman && parsedItem.romanGrade) {
            if (parsedItem.romanGrade === effectiveRoman) {
              hasMatchedSameBaseExactRoman = true;
            } else {
              hasMatchedSameBaseDifferentRoman = true;
            }
          } else if (!parsedItem.romanGrade) {
            hasMatchedSameBaseAnyGrade = true;
          } else {
            hasMatchedSameBaseExactRoman = true;
          }
        }

        if (hasMatchedSameBaseExactRoman) {
          best = Math.max(best, isPrimary ? 100 : 80);
        } else if (hasMatchedSameBaseAnyGrade && !hasMatchedSameBaseDifferentRoman) {
          best = Math.max(best, isPrimary ? 60 : 40);
        }
      };

      checkList(t.primarySubjects, true);
      checkList(t.secondarySubjects, false);

      // Direct subjectId link (when class uses the exact canonical subject UUID like "Science VI")
      if (best === 0 && subjectId && t.subjectIds.has(subjectId)) {
        best = 70;
      }

      // Check if teacher has ANY grade-locked qualifications on this base subject that exclude targetGrade
      const hasMismatchedGradeLock =
        Boolean(effectiveRoman) &&
        best < 80 &&
        t.subjects.some((item) => {
          if (!baseMatches(item)) return false;
          const p = parseSubjectRoman(item);
          return p.romanGrade !== null && p.romanGrade !== effectiveRoman;
        }) &&
        !t.subjects.some((item) => {
          if (!baseMatches(item)) return false;
          const p = parseSubjectRoman(item);
          return p.romanGrade === effectiveRoman;
        });

      if (hasMismatchedGradeLock) {
        return 0;
      }

      // Department fallback ONLY if not grade-locked to another class level
      if (best === 0 && doesDepartmentMatchSubject(t.department, parsedTarget.baseSubject || subject, sCategory)) {
        // Also avoid assigning a junior-only teacher (all grade tags <= VIII) to Senior Secondary (XI/XII) if possible
        const teacherGradeNums = t.subjects
          .map((item) => parseSubjectRoman(item).gradeNumber)
          .filter((n): n is number => n !== null);
        const targetNum = parseSubjectRoman(`${targetBase} ${effectiveRoman || ''}`).gradeNumber;
        if (
          targetNum !== null &&
          targetNum >= 11 &&
          teacherGradeNums.length > 0 &&
          Math.max(...teacherGradeNums) <= 8
        ) {
          return 0;
        }
        best = 20;
      }

      return best;
    };

    const scored = teachers
      .map((t) => ({ teacher: t, score: scoreTeacher(t) }))
      .filter((entry) => entry.score > 0);

    if (scored.length > 0) {
      scored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const loadDiff = (teacherAssignedPairLoad.get(a.teacher.id) || 0) - (teacherAssignedPairLoad.get(b.teacher.id) || 0);
        if (loadDiff !== 0) return loadDiff;
        const aTeachesCls = ckLower && a.teacher.classesTaught.some((ct) => ckLower.includes(ct) || ct.includes(ckLower)) ? 1 : 0;
        const bTeachesCls = ckLower && b.teacher.classesTaught.some((ct) => ckLower.includes(ct) || ct.includes(ckLower)) ? 1 : 0;
        if (aTeachesCls !== bTeachesCls) return bTeachesCls - aTeachesCls;
        return 0;
      });
      const maxScore = scored[0].score;
      const topTier = scored.filter((s) => s.score === maxScore).map((s) => s.teacher);
      return { qualified: scored.map((s) => s.teacher), topTier, hasStrictMatch: true };
    }

    return { qualified: teachers, topTier: teachers, hasStrictMatch: false };
  }

  function resolveRoomForSubject(defaultRoom: string, subject: string): string {
    const sLower = subject.toLowerCase();
    const matchedLab = labRooms.find(
      (lr) => lr.keyword && lr.room_number && sLower.includes(lr.keyword.toLowerCase())
    );
    if (matchedLab) return matchedLab.room_number;
    return defaultRoom;
  }

  const getClassRules = (c: any): SubjectRule[] => {
    if (c.mappedSubjects && c.mappedSubjects.length > 0) {
      return c.mappedSubjects.map((ms: any) => ({
        subject: ms.subject_name,
        periodsPerWeek: Number(ms.periods_per_week) || 5,
      }));
    }
    if (Array.isArray(c.subjects) && c.subjects.length > 0) {
      return c.subjects.map((subName: string) => ({
        subject: String(subName),
        periodsPerWeek: 5,
      }));
    }
    const grade = c.assigned_grade || '10';
    return curriculumRules[grade] || curriculumRules['10'] || DEFAULT_GRADE_CURRICULUM['10'];
  };

  // Compute grid capacity per week considering Saturday half-day limits
  const totalGridSlotsPerClass = activeWorkingDays.reduce((acc, day) => {
    if (day === 'Saturday' && saturdayLimit !== null) {
      return acc + Math.min(saturdayLimit, activePeriods.length);
    }
    return acc + activePeriods.length;
  }, 0);

  const shortfalls: string[] = [];
  const classSubjectTeacherMap: Record<string, any> = {};
  const classSubjectPools: Record<string, string[]> = {};

  classrooms.forEach((c) => {
    const classKey = `Class ${c.assigned_grade} - ${c.assigned_section}`;
    const rules = getClassRules(c);
    const totalRequested = rules.reduce((sum, r) => sum + (Number(r.periodsPerWeek) || 0), 0);

    if (totalRequested > totalGridSlotsPerClass) {
      shortfalls.push(
        `${classKey}: curriculum requests ${totalRequested} periods/week but schedule has ${totalGridSlotsPerClass} grid slots (${totalRequested - totalGridSlotsPerClass} cannot fit).`
      );
    }

    const pool: string[] = [];
    rules.forEach((rule) => {
      const pairKey = `${classKey}__${rule.subject}`;
      const mapped = (c.mappedSubjects || []).find((ms: any) => ms.subject_name === rule.subject && ms.teacher_id);
      const assignedTeacher = mapped ? teachers.find((t) => t.id === mapped.teacher_id) : null;
      if (assignedTeacher) {
        classSubjectTeacherMap[pairKey] = assignedTeacher;
        teacherAssignedPairLoad.set(assignedTeacher.id, (teacherAssignedPairLoad.get(assignedTeacher.id) || 0) + 1);
      } else {
        const subId = subjectIdLookup.get(`${c.id}::${rule.subject.toLowerCase()}`) || null;
        const { topTier, qualified } = getQualifiedTeachers(rule.subject, subId, classKey, c.assigned_grade);
        const picked = topTier[0] || qualified[0];
        classSubjectTeacherMap[pairKey] = picked;
        if (picked) {
          teacherAssignedPairLoad.set(picked.id, (teacherAssignedPairLoad.get(picked.id) || 0) + 1);
        }
      }
      for (let i = 0; i < rule.periodsPerWeek; i++) {
        pool.push(rule.subject);
      }
    });

    // Interleave subjects round-robin so distribution across the week starts balanced
    const uniqueSubjects = Array.from(new Set(pool));
    const interleaved: string[] = [];
    let remaining = true;
    while (remaining) {
      remaining = false;
      for (const subj of uniqueSubjects) {
        const idx = pool.indexOf(subj);
        if (idx !== -1) {
          interleaved.push(pool.splice(idx, 1)[0]);
          remaining = true;
        }
      }
    }
    classSubjectPools[c.id] = interleaved;
  });

  // Occupancy maps
  const teacherOccupancy = new Map<string, Set<string>>();
  const roomOccupancy = new Map<string, Set<string>>();
  const teacherDayPeriods = new Map<string, Set<number>>(); // `${teacherId}::${day}` -> period indexes
  const classDaySubjectCount = new Map<string, number>(); // `${classId}::${day}::${subject}` -> count

  activeWorkingDays.forEach((day) => {
    activePeriods.forEach((period) => {
      teacherOccupancy.set(`${day}-${period.number}`, new Set());
      roomOccupancy.set(`${day}-${period.number}`, new Set());
    });
  });

  const masterSlots: TimetableSlot[] = [];
  const teacherPeriodsCount: Record<string, number> = {};
  const teacherHoursCount: Record<string, number> = {};
  teachers.forEach((t) => {
    teacherPeriodsCount[t.id] = 0;
    teacherHoursCount[t.id] = 0;
  });

  // Seed occupancy & workload from preservedSlots (for classes not being regenerated)
  const preOccupiedClassSlots = new Set<string>();
  (options?.preservedSlots || []).forEach((ps) => {
    if (ps.is_break) return;
    const key = `${ps.day_of_week}-${ps.period_number}`;
    if (ps.teacher_id && teacherOccupancy.has(key)) {
      teacherOccupancy.get(key)!.add(ps.teacher_id);
      const pIdx = activePeriods.findIndex((ap) => ap.number === Number(ps.period_number));
      if (pIdx >= 0) {
        if (!teacherDayPeriods.has(`${ps.teacher_id}::${ps.day_of_week}`)) {
          teacherDayPeriods.set(`${ps.teacher_id}::${ps.day_of_week}`, new Set());
        }
        teacherDayPeriods.get(`${ps.teacher_id}::${ps.day_of_week}`)!.add(pIdx);
      }
      teacherPeriodsCount[ps.teacher_id] = (teacherPeriodsCount[ps.teacher_id] || 0) + 1;
      teacherHoursCount[ps.teacher_id] =
        (teacherHoursCount[ps.teacher_id] || 0) + slotDurationHours(ps.start_time, ps.end_time);
    }
    if (ps.room_number && ps.room_number !== 'TBD' && roomOccupancy.has(key)) {
      roomOccupancy.get(key)!.add(ps.room_number);
    }
  });

  // Apply explicit fixedSlots directives first (e.g. Admin asked AI for Sports on Friday P6)
  const fixedSlotClassKeys = new Set<string>();
  (options?.fixedSlots || []).forEach((fs) => {
    const matchedClasses = classrooms.filter((cls) => {
      if (fs.classId && cls.id === fs.classId) return true;
      if (!fs.classId && !fs.grade && !fs.section) return true; // broadcast across selected classes
      const gOk = !fs.grade || cls.assigned_grade.toLowerCase() === String(fs.grade).replace(/^Class\s*/i, '').trim().toLowerCase();
      const sOk = !fs.section || cls.assigned_section.toUpperCase() === String(fs.section).trim().toUpperCase();
      return gOk && sOk;
    });
    const periodObj = activePeriods.find((ap) => ap.number === Number(fs.period_number));
    if (!periodObj || !activeWorkingDays.includes(fs.day_of_week)) return;
    const pIdx = activePeriods.findIndex((ap) => ap.number === Number(fs.period_number));
    const slotKey = `${fs.day_of_week}-${periodObj.number}`;

    matchedClasses.forEach((cls) => {
      const ck = `${cls.id}::${fs.day_of_week}::${periodObj.number}`;
      if (preOccupiedClassSlots.has(ck)) return;
      const classKey = `Class ${cls.assigned_grade} - ${cls.assigned_section}`;
      const pairKey = `${classKey}__${fs.subject}`;
      const subId = subjectIdLookup.get(`${cls.id}::${fs.subject.toLowerCase()}`) || null;
      const pickedTeacher =
        (fs.teacher_id && teachers.find((t) => t.id === fs.teacher_id)) ||
        (fs.teacher_name && teachers.find((t) => t.name.toLowerCase().includes(fs.teacher_name!.toLowerCase()))) ||
        classSubjectTeacherMap[pairKey] ||
        getQualifiedTeachers(fs.subject, subId, classKey, cls.assigned_grade).qualified[0];
      if (!pickedTeacher) return;

      const roomCand = fs.room_number || resolveRoomForSubject(cls.room_number, fs.subject);
      if (teacherOccupancy.get(slotKey)?.has(pickedTeacher.id)) return;
      if (roomCand !== 'TBD' && roomCand !== cls.room_number && roomOccupancy.get(slotKey)?.has(roomCand)) return;

      // Consume 1 period from classSubjectPools if present
      const pool = classSubjectPools[cls.id] || [];
      const poolIdx = pool.findIndex((p) => p.toLowerCase() === fs.subject.toLowerCase());
      if (poolIdx !== -1) pool.splice(poolIdx, 1);

      preOccupiedClassSlots.add(ck);
      fixedSlotClassKeys.add(ck);
      teacherOccupancy.get(slotKey)!.add(pickedTeacher.id);
      if (!teacherDayPeriods.has(`${pickedTeacher.id}::${fs.day_of_week}`)) {
        teacherDayPeriods.set(`${pickedTeacher.id}::${fs.day_of_week}`, new Set());
      }
      teacherDayPeriods.get(`${pickedTeacher.id}::${fs.day_of_week}`)!.add(pIdx);
      if (roomCand !== 'TBD') roomOccupancy.get(slotKey)!.add(roomCand);
      const daySubKey = `${cls.id}::${fs.day_of_week}::${fs.subject}`;
      classDaySubjectCount.set(daySubKey, (classDaySubjectCount.get(daySubKey) || 0) + 1);
      teacherPeriodsCount[pickedTeacher.id] = (teacherPeriodsCount[pickedTeacher.id] || 0) + 1;
      teacherHoursCount[pickedTeacher.id] =
        (teacherHoursCount[pickedTeacher.id] || 0) + slotDurationHours(periodObj.startTime, periodObj.endTime);

      masterSlots.push({
        class_id: cls.id || null,
        class_name: classKey,
        grade: cls.assigned_grade,
        section: cls.assigned_section,
        room_number: roomCand,
        day_of_week: fs.day_of_week,
        period_number: periodObj.number,
        time_slot: `${periodObj.startTime} - ${periodObj.endTime}`,
        start_time: periodObj.startTime,
        end_time: periodObj.endTime,
        subject: fs.subject,
        subject_id: subId,
        teacher_id: pickedTeacher.id,
        teacher_name: pickedTeacher.name,
        is_break: false,
      });
    });
  });

  let conflicts = 0;
  let unqualifiedAssignments = 0;
  const conflictDetails: string[] = [];

  const wouldExceedConsecutive = (teacherId: string, day: string, periodIdx: number): boolean => {
    const cap = teacherConstraintMap.get(teacherId)?.maxConsecutive ?? maxConsecutive;
    const pSet = teacherDayPeriods.get(`${teacherId}::${day}`);
    if (!pSet || pSet.size === 0) return false;
    let streak = 1;
    for (let i = periodIdx - 1; i >= 0; i--) {
      if (pSet.has(i)) streak++;
      else break;
    }
    for (let i = periodIdx + 1; i < activePeriods.length; i++) {
      if (pSet.has(i)) streak++;
      else break;
    }
    return streak > cap;
  };

  // Helper to check if a slot index `slot` already in masterSlots can swap its (subject, teacher, room)
  // within its same class at the same day to free `neededTeacherId` at `(day, targetPeriod.number)`.
  const trySingleClassSwap = (
    cls: any,
    candidateSubject: string,
    designatedTeacher: any,
    day: string,
    targetPeriod: TimeSlotConfig,
    targetPeriodIdx: number
  ): { swappedSlot: TimetableSlot; prevSubject: string } | null => {
    const candidateRoom = resolveRoomForSubject(cls.room_number, candidateSubject);
    const targetSlotKey = `${day}-${targetPeriod.number}`;
    if (
      candidateRoom !== 'TBD' &&
      roomOccupancy.get(targetSlotKey)!.has(candidateRoom)
    ) {
      return null;
    }

    // Look at earlier periods already scheduled for THIS same class on THIS same day or earlier days
    for (const existingSlot of masterSlots) {
      if (existingSlot.class_id !== cls.id) continue;
      if (existingSlot.subject === candidateSubject) continue;
      const existingSlotKey = `${existingSlot.day_of_week}-${existingSlot.period_number}`;
      const existingPeriodIdx = activePeriods.findIndex((ap) => ap.number === existingSlot.period_number);

      // Can `designatedTeacher` teach `candidateSubject` during `existingSlot` time?
      if (fixedSlotClassKeys.has(`${cls.id}::${existingSlot.day_of_week}::${existingSlot.period_number}`)) continue;
      if (isTeacherBlockedByConstraint(designatedTeacher.id, existingSlot.day_of_week, existingSlot.period_number)) continue;
      if (teacherOccupancy.get(existingSlotKey)!.has(designatedTeacher.id)) continue;
      if (wouldExceedConsecutive(designatedTeacher.id, existingSlot.day_of_week, existingPeriodIdx)) continue;
      if (
        candidateRoom !== 'TBD' &&
        candidateRoom !== existingSlot.room_number &&
        roomOccupancy.get(existingSlotKey)!.has(candidateRoom)
      ) {
        continue;
      }

      // Can `existingSlot.teacher_id` move to `(day, targetPeriod)` instead?
      if (isTeacherBlockedByConstraint(existingSlot.teacher_id, day, targetPeriod.number)) continue;
      if (teacherOccupancy.get(targetSlotKey)!.has(existingSlot.teacher_id)) continue;
      if (wouldExceedConsecutive(existingSlot.teacher_id, day, targetPeriodIdx)) continue;
      const existingRoomForMove = resolveRoomForSubject(cls.room_number, existingSlot.subject);
      if (
        existingRoomForMove !== 'TBD' &&
        roomOccupancy.get(targetSlotKey)!.has(existingRoomForMove)
      ) {
        continue;
      }

      // Check day subject caps when swapping across different days
      if (existingSlot.day_of_week !== day) {
        const destCount = classDaySubjectCount.get(`${cls.id}::${day}::${existingSlot.subject}`) || 0;
        const candAtOrigCount = classDaySubjectCount.get(`${cls.id}::${existingSlot.day_of_week}::${candidateSubject}`) || 0;
        if (destCount >= 2 || candAtOrigCount >= 2) continue;
      }

      return { swappedSlot: existingSlot, prevSubject: existingSlot.subject };
    }
    return null;
  };

  for (const day of activeWorkingDays) {
    const periodsToday =
      day === 'Saturday' && saturdayLimit !== null
        ? activePeriods.slice(0, Math.min(saturdayLimit, activePeriods.length))
        : activePeriods;

    for (let pIdx = 0; pIdx < periodsToday.length; pIdx++) {
      const period = periodsToday[pIdx];
      const slotKey = `${day}-${period.number}`;
      const busyTeachers = teacherOccupancy.get(slotKey)!;
      const busyRooms = roomOccupancy.get(slotKey)!;

      for (const cls of classrooms) {
        if (fixedSlotClassKeys.has(`${cls.id}::${day}::${period.number}`)) continue;
        const pool = classSubjectPools[cls.id];
        if (!pool || pool.length === 0) continue;

        const classKey = `Class ${cls.assigned_grade} - ${cls.assigned_section}`;
        const prevPeriodSubject =
          pIdx > 0
            ? masterSlots.find(
                (s) => s.class_id === cls.id && s.day_of_week === day && s.period_number === periodsToday[pIdx - 1].number
              )?.subject
            : undefined;

        let chosenSubjectIndex = -1;
        let chosenTeacher: any = null;
        let chosenRoom = cls.room_number;
        let wasQualified = true;

        // Pass 1: Designated teacher, free room, no consecutive identical subject, <=1 same subject today, under consecutive cap
        for (let pass = 1; pass <= 2 && !chosenTeacher; pass++) {
          const allowRepeatToday = pass === 2;
          for (let i = 0; i < pool.length; i++) {
            const candidateSubject = pool[i];
            const dayCount = classDaySubjectCount.get(`${cls.id}::${day}::${candidateSubject}`) || 0;
            if (!allowRepeatToday && (dayCount >= 1 || prevPeriodSubject === candidateSubject)) continue;
            if (allowRepeatToday && dayCount >= 2) continue;

            const roomCand = resolveRoomForSubject(cls.room_number, candidateSubject);
            if (roomCand !== 'TBD' && roomCand !== cls.room_number && busyRooms.has(roomCand)) continue;

            const pairKey = `${classKey}__${candidateSubject}`;
            const designated = classSubjectTeacherMap[pairKey];
            if (
              designated &&
              !busyTeachers.has(designated.id) &&
              !isTeacherBlockedByConstraint(designated.id, day, period.number) &&
              (teacherPeriodsCount[designated.id] || 0) < (designated.maxPeriods || 30) &&
              !wouldExceedConsecutive(designated.id, day, pIdx)
            ) {
              chosenSubjectIndex = i;
              chosenTeacher = designated;
              chosenRoom = roomCand;
              break;
            }
          }
        }

        // Pass 2: Other qualified subject teachers under caps
        if (!chosenTeacher) {
          for (let i = 0; i < pool.length; i++) {
            const candidateSubject = pool[i];
            const dayCount = classDaySubjectCount.get(`${cls.id}::${day}::${candidateSubject}`) || 0;
            if (dayCount >= 2) continue;
            const roomCand = resolveRoomForSubject(cls.room_number, candidateSubject);
            if (roomCand !== 'TBD' && roomCand !== cls.room_number && busyRooms.has(roomCand)) continue;

            const subId = subjectIdLookup.get(`${cls.id}::${candidateSubject.toLowerCase()}`) || null;
            const { qualified, hasStrictMatch } = getQualifiedTeachers(candidateSubject, subId, classKey, cls.assigned_grade);
            if (!hasStrictMatch) continue;

            const freeQualified = qualified
              .filter(
                (t) =>
                  !busyTeachers.has(t.id) &&
                  !isTeacherBlockedByConstraint(t.id, day, period.number) &&
                  (teacherPeriodsCount[t.id] || 0) < (t.maxPeriods || 30) &&
                  !wouldExceedConsecutive(t.id, day, pIdx)
              )
              .sort((a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0));

            if (freeQualified.length > 0) {
              chosenSubjectIndex = i;
              chosenTeacher = freeQualified[0];
              chosenRoom = roomCand;
              break;
            }
          }
        }

        // Pass 3: 1-Hop Backtracking Swap inside the class to free designated qualified teacher
        if (!chosenTeacher) {
          for (let i = 0; i < pool.length; i++) {
            const candidateSubject = pool[i];
            const pairKey = `${classKey}__${candidateSubject}`;
            const designated = classSubjectTeacherMap[pairKey];
            if (!designated) continue;
            const swap = trySingleClassSwap(cls, candidateSubject, designated, day, period, pIdx);
            if (swap) {
              const oldSlot = swap.swappedSlot;
              const oldKey = `${oldSlot.day_of_week}-${oldSlot.period_number}`;
              const oldPeriodIdx = activePeriods.findIndex((ap) => ap.number === oldSlot.period_number);
              const movedTeacherId = oldSlot.teacher_id;
              const movedTeacherName = oldSlot.teacher_name;
              const movedSubject = oldSlot.subject;
              const movedRoom = resolveRoomForSubject(cls.room_number, movedSubject);

              // Re-assign old slot to (candidateSubject, designated)
              teacherOccupancy.get(oldKey)!.delete(movedTeacherId);
              teacherDayPeriods.get(`${movedTeacherId}::${oldSlot.day_of_week}`)?.delete(oldPeriodIdx);
              if (oldSlot.room_number !== 'TBD') roomOccupancy.get(oldKey)!.delete(oldSlot.room_number);

              const candRoom = resolveRoomForSubject(cls.room_number, candidateSubject);
              oldSlot.subject = candidateSubject;
              oldSlot.subject_id = subjectIdLookup.get(`${cls.id}::${candidateSubject.toLowerCase()}`) || null;
              oldSlot.teacher_id = designated.id;
              oldSlot.teacher_name = designated.name;
              oldSlot.room_number = candRoom;
              teacherOccupancy.get(oldKey)!.add(designated.id);
              if (!teacherDayPeriods.has(`${designated.id}::${oldSlot.day_of_week}`)) {
                teacherDayPeriods.set(`${designated.id}::${oldSlot.day_of_week}`, new Set());
              }
              teacherDayPeriods.get(`${designated.id}::${oldSlot.day_of_week}`)!.add(oldPeriodIdx);
              if (candRoom !== 'TBD') roomOccupancy.get(oldKey)!.add(candRoom);

              // Place (movedSubject, movedTeacher) into current target slot
              pool.splice(i, 1);
              chosenSubjectIndex = -1;
              chosenTeacher = { id: movedTeacherId, name: movedTeacherName };
              chosenRoom = movedRoom;

              // Update day-subject counts and insert swapped target slot directly
              const origDayKey = `${cls.id}::${oldSlot.day_of_week}::${movedSubject}`;
              classDaySubjectCount.set(origDayKey, Math.max(0, (classDaySubjectCount.get(origDayKey) || 1) - 1));
              const swapDayKey = `${cls.id}::${oldSlot.day_of_week}::${candidateSubject}`;
              classDaySubjectCount.set(swapDayKey, (classDaySubjectCount.get(swapDayKey) || 0) + 1);
              const destDayKey = `${cls.id}::${day}::${movedSubject}`;
              classDaySubjectCount.set(destDayKey, (classDaySubjectCount.get(destDayKey) || 0) + 1);

              busyTeachers.add(chosenTeacher.id);
              if (!teacherDayPeriods.has(`${chosenTeacher.id}::${day}`)) {
                teacherDayPeriods.set(`${chosenTeacher.id}::${day}`, new Set());
              }
              teacherDayPeriods.get(`${chosenTeacher.id}::${day}`)!.add(pIdx);
              if (chosenRoom !== 'TBD') busyRooms.add(chosenRoom);

              // Transfer 1 period count from movedTeacher to designated teacher
              teacherPeriodsCount[designated.id] = (teacherPeriodsCount[designated.id] || 0) + 1;
              const hrs = slotDurationHours(period.startTime, period.endTime);
              teacherHoursCount[designated.id] = (teacherHoursCount[designated.id] || 0) + hrs;

              masterSlots.push({
                class_id: cls.id || null,
                class_name: classKey,
                grade: cls.assigned_grade,
                section: cls.assigned_section,
                room_number: chosenRoom,
                day_of_week: day,
                period_number: period.number,
                time_slot: `${period.startTime} - ${period.endTime}`,
                start_time: period.startTime,
                end_time: period.endTime,
                subject: movedSubject,
                subject_id: subjectIdLookup.get(`${cls.id}::${movedSubject.toLowerCase()}`) || null,
                teacher_id: chosenTeacher.id,
                teacher_name: chosenTeacher.name,
                is_break: false,
              });
              break;
            }
          }
          if (chosenTeacher && chosenSubjectIndex === -1) continue;
        }

        // Pass 4: Relaxation (any free teacher respecting constraints first, then any free teacher; log unqualified fallback transparently)
        if (!chosenTeacher) {
          const allFree = teachers
            .filter((t) => !busyTeachers.has(t.id) && !isTeacherBlockedByConstraint(t.id, day, period.number))
            .sort((a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0));
          const fallbackFree =
            allFree.length > 0
              ? allFree
              : teachers
                  .filter((t) => !busyTeachers.has(t.id))
                  .sort((a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0));
          if (fallbackFree.length > 0) {
            chosenTeacher = fallbackFree[0];
            chosenSubjectIndex = 0;
            wasQualified = false;
            unqualifiedAssignments++;
            conflictDetails.push(
              `Unqualified substitution at ${day} ${period.label} (${classKey}): assigned ${chosenTeacher.name} to ${pool[0]} because subject faculty were busy.`
            );
          } else {
            conflicts++;
            chosenTeacher = teachers[0];
            chosenSubjectIndex = 0;
            wasQualified = false;
            conflictDetails.push(`Hard teacher collision at ${day} ${period.label} for ${classKey}.`);
          }
        }

        const subject = pool.splice(chosenSubjectIndex, 1)[0];
        busyTeachers.add(chosenTeacher.id);
        if (!teacherDayPeriods.has(`${chosenTeacher.id}::${day}`)) {
          teacherDayPeriods.set(`${chosenTeacher.id}::${day}`, new Set());
        }
        teacherDayPeriods.get(`${chosenTeacher.id}::${day}`)!.add(pIdx);
        if (chosenRoom !== 'TBD') busyRooms.add(chosenRoom);

        const daySubKey = `${cls.id}::${day}::${subject}`;
        classDaySubjectCount.set(daySubKey, (classDaySubjectCount.get(daySubKey) || 0) + 1);

        teacherPeriodsCount[chosenTeacher.id] = (teacherPeriodsCount[chosenTeacher.id] || 0) + 1;
        teacherHoursCount[chosenTeacher.id] =
          (teacherHoursCount[chosenTeacher.id] || 0) + slotDurationHours(period.startTime, period.endTime);

        if (wasQualified) {
          // Qualified placement succeeded cleanly
        }

        masterSlots.push({
          class_id: cls.id || null,
          class_name: classKey,
          grade: cls.assigned_grade,
          section: cls.assigned_section,
          room_number: chosenRoom,
          day_of_week: day,
          period_number: period.number,
          time_slot: `${period.startTime} - ${period.endTime}`,
          start_time: period.startTime,
          end_time: period.endTime,
          subject,
          subject_id: subjectIdLookup.get(`${cls.id}::${subject.toLowerCase()}`) || null,
          teacher_id: chosenTeacher.id,
          teacher_name: chosenTeacher.name,
          is_break: false,
        });
      }
    }
  }

  // Report any unscheduled remainder in classSubjectPools
  classrooms.forEach((cls) => {
    const rem = classSubjectPools[cls.id] || [];
    if (rem.length > 0) {
      const classKey = `Class ${cls.assigned_grade} - ${cls.assigned_section}`;
      shortfalls.push(`${classKey}: ${rem.length} period(s) left unscheduled (${Array.from(new Set(rem)).join(', ')}).`);
    }
  });

  const teacherWorkloads: Record<string, { name: string; designation: string; periods: number; hours: number }> = {};
  teachers.forEach((t) => {
    teacherWorkloads[t.id] = {
      name: t.name,
      designation: t.designation,
      periods: teacherPeriodsCount[t.id] || 0,
      hours: Number((teacherHoursCount[t.id] || 0).toFixed(1)),
    };
  });

  return {
    slots: masterSlots,
    conflicts,
    conflictDetails,
    shortfalls,
    unqualifiedAssignments,
    workingDays: activeWorkingDays,
    totalPeriods: masterSlots.length,
    classesCount: classrooms.length,
    teachersCount: teachers.length,
    teacherWorkloads,
    generatedAt: new Date().toISOString(),
  };
}
