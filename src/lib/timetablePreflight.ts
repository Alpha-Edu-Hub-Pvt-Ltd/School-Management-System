import {
  ALL_WEEKDAYS,
  DEFAULT_GRADE_CURRICULUM,
  TIMETABLE_PERIODS,
  doesDepartmentMatchSubject,
  LabRoomMapping,
} from '@/lib/timetableGenerator';
import { gradeToRoman, parseSubjectRoman } from '@/lib/subjectGrades';

export type PreflightSeverity = 'pass' | 'warn' | 'fail';

export interface PreflightIssueDetail {
  label: string;
  detail: string;
  href?: string;
}

export interface PreflightCheckItem {
  id:
    | 'classes_integrity'
    | 'no_ghost_sections'
    | 'teacher_subjects'
    | 'class_curricula'
    | 'subject_teacher_coverage'
    | 'bell_timings_and_capacity';
  title: string;
  category: string;
  status: PreflightSeverity;
  summary: string;
  passedCount: number;
  totalCount: number;
  issues: PreflightIssueDetail[];
  fixHref?: string;
  fixLabel?: string;
}

export interface TimetablePreflightReport {
  status: 'ready' | 'warning' | 'blocked';
  canGenerate: boolean;
  checkedAt: string;
  summary: {
    activeClasses: number;
    zeroStudentClasses: number;
    ghostSectionsCount: number;
    activeTeachers: number;
    teachersWithSubjects: number;
    teachersWithRomanTags: number;
    classesWithCurriculum: number;
    uncoveredSubjectPairs: number;
    weeklyGridSlotsPerClass: number;
    totalPeriodDemand: number;
    totalTeacherCapacity: number;
    nonBreakBellSlots: number;
    workingDaysCount: number;
  };
  checks: PreflightCheckItem[];
}

export interface PreflightClassInput {
  id: string;
  class_grade: string | null;
  section: string | null;
  class_label?: string | null;
  room_number?: string | null;
  homeroom_teacher_id?: string | null;
  subjects?: string[] | null;
}

export interface PreflightStudentInput {
  id: string;
  full_name?: string | null;
  student_code?: string | null;
  class_id?: string | null;
  class_grade?: string | null;
  section?: string | null;
}

export interface PreflightTeacherInput {
  id: string;
  full_name: string;
  staff_code?: string | null;
  department?: string | null;
  designation?: string | null;
  primary_subjects: string[];
  secondary_subjects: string[];
  subject_ids: string[];
  max_periods_per_week: number;
}

export interface PreflightClassSubjectInput {
  class_id: string;
  subject_id: string;
  subject_name: string;
  subject_category?: string | null;
  teacher_id?: string | null;
  periods_per_week?: number | null;
}

export interface PreflightPeriodSlotInput {
  slot_order: number;
  label?: string | null;
  is_break?: boolean | null;
}

export interface PreflightEvaluationInput {
  classes: PreflightClassInput[];
  students: PreflightStudentInput[];
  teachers: PreflightTeacherInput[];
  classSubjects: PreflightClassSubjectInput[];
  periodSlots: PreflightPeriodSlotInput[];
  config: {
    working_days?: string[] | null;
    saturday_periods_limit?: number | null;
    max_consecutive_periods?: number | null;
    lab_rooms?: LabRoomMapping[] | null;
  };
}

function normGrade(raw?: string | null): string {
  return String(raw || '')
    .replace(/^Class\s*/i, '')
    .trim()
    .toLowerCase();
}

function normSection(raw?: string | null): string {
  return String(raw || '').trim().toUpperCase();
}

function formatClassLabel(c: PreflightClassInput): string {
  if (c.class_label && String(c.class_label).trim()) return String(c.class_label).trim();
  const g = String(c.class_grade || '').replace(/^Class\s*/i, '').trim() || '?';
  const s = normSection(c.section) || 'A';
  return `Class ${g} - ${s}`;
}

function hasQualifiedTeacherForSubject(
  teachers: PreflightTeacherInput[],
  subject: string,
  subjectId: string | null,
  subjectCategory: string,
  targetGrade: string
): boolean {
  const parsedTarget = parseSubjectRoman(subject);
  const targetBase = (parsedTarget.baseSubject || subject).toLowerCase();
  const effectiveRoman = parsedTarget.romanGrade || gradeToRoman(targetGrade) || null;
  const targetNum = parseSubjectRoman(`${targetBase} ${effectiveRoman || ''}`).gradeNumber;

  const baseMatches = (teacherSubRaw: string): boolean => {
    const p = parseSubjectRoman(teacherSubRaw);
    const b = p.baseSubject.toLowerCase();
    return Boolean(b && targetBase && (b === targetBase || b.includes(targetBase) || targetBase.includes(b)));
  };

  for (const t of teachers) {
    const combined = Array.from(new Set([...(t.primary_subjects || []), ...(t.secondary_subjects || [])]));
    let score = 0;

    for (const isPrimary of [true, false]) {
      const list = isPrimary ? t.primary_subjects || [] : t.secondary_subjects || [];
      let exactRoman = false;
      let anyGrade = false;
      let differentRoman = false;

      for (const item of list) {
        if (!baseMatches(item)) continue;
        const parsedItem = parseSubjectRoman(item);
        if (effectiveRoman && parsedItem.romanGrade) {
          if (parsedItem.romanGrade === effectiveRoman) exactRoman = true;
          else differentRoman = true;
        } else if (!parsedItem.romanGrade) {
          anyGrade = true;
        } else {
          exactRoman = true;
        }
      }

      if (exactRoman) {
        score = Math.max(score, isPrimary ? 100 : 80);
      } else if (anyGrade && !differentRoman) {
        score = Math.max(score, isPrimary ? 60 : 40);
      }
    }

    if (score === 0 && subjectId && t.subject_ids.includes(subjectId)) {
      score = 70;
    }

    const hasMismatchedGradeLock =
      Boolean(effectiveRoman) &&
      score < 80 &&
      combined.some((item) => {
        if (!baseMatches(item)) return false;
        const p = parseSubjectRoman(item);
        return p.romanGrade !== null && p.romanGrade !== effectiveRoman;
      }) &&
      !combined.some((item) => {
        if (!baseMatches(item)) return false;
        const p = parseSubjectRoman(item);
        return p.romanGrade === effectiveRoman;
      });

    if (hasMismatchedGradeLock) {
      continue;
    }

    if (score === 0 && doesDepartmentMatchSubject(t.department, parsedTarget.baseSubject || subject, subjectCategory)) {
      const teacherGradeNums = combined
        .map((item) => parseSubjectRoman(item).gradeNumber)
        .filter((n): n is number => n !== null);
      if (targetNum !== null && targetNum >= 11 && teacherGradeNums.length > 0 && Math.max(...teacherGradeNums) <= 8) {
        continue;
      }
      score = 20;
    }

    if (score > 0) return true;
  }

  return false;
}

export function evaluateTimetablePreflight(input: PreflightEvaluationInput): TimetablePreflightReport {
  const classes = input.classes || [];
  const students = input.students || [];
  const teachers = input.teachers || [];
  const classSubjects = input.classSubjects || [];
  const periodSlots = input.periodSlots || [];

  const workingDays =
    Array.isArray(input.config?.working_days) && input.config.working_days.length > 0
      ? input.config.working_days.filter((d) => (ALL_WEEKDAYS as readonly string[]).includes(d))
      : [...ALL_WEEKDAYS];
  const saturdayLimit =
    input.config?.saturday_periods_limit !== undefined && input.config?.saturday_periods_limit !== null
      ? Number(input.config.saturday_periods_limit)
      : 4;
  const maxConsecutive = Math.max(1, Number(input.config?.max_consecutive_periods ?? 3));

  const nonBreakSlots =
    periodSlots.length > 0
      ? periodSlots.filter((p) => !p.is_break)
      : TIMETABLE_PERIODS.map((p) => ({ slot_order: p.number, label: p.label, is_break: false }));

  const weeklyGridSlotsPerClass = workingDays.reduce((acc, day) => {
    if (day === 'Saturday' && saturdayLimit !== null) {
      return acc + Math.min(saturdayLimit, nonBreakSlots.length);
    }
    return acc + nonBreakSlots.length;
  }, 0);

  // Build canonical class lookup
  const classById = new Map<string, PreflightClassInput>();
  const classByGradeSection = new Map<string, PreflightClassInput[]>();
  for (const cls of classes) {
    classById.set(cls.id, cls);
    const key = `${normGrade(cls.class_grade)}::${normSection(cls.section) || 'A'}`;
    if (!classByGradeSection.has(key)) classByGradeSection.set(key, []);
    classByGradeSection.get(key)!.push(cls);
  }

  // ---------------------------------------------------------------
  // 1. CLASSES INTEGRITY (Legit classes, no duplicates, room/homeroom)
  // ---------------------------------------------------------------
  const classIssues: PreflightIssueDetail[] = [];
  const roomOwners = new Map<string, string[]>();

  classByGradeSection.forEach((dupes, gsKey) => {
    if (dupes.length > 1) {
      classIssues.push({
        label: `Duplicate Class Record (${gsKey.replace('::', ' - ').toUpperCase()})`,
        detail: `${dupes.length} active class entries exist for the same grade & section. Deactivate or merge the duplicate.`,
        href: '/institution/classes',
      });
    }
  });

  let classesFullyConfigured = 0;
  for (const cls of classes) {
    const label = formatClassLabel(cls);
    const room = String(cls.room_number || '').trim();
    let hasIssue = false;

    if (!room || room.toUpperCase() === 'TBD') {
      hasIssue = true;
      classIssues.push({
        label,
        detail: 'Missing homeroom room number — AI will fall back to "TBD".',
        href: '/institution/classes',
      });
    } else {
      const rKey = room.toLowerCase();
      if (!roomOwners.has(rKey)) roomOwners.set(rKey, []);
      roomOwners.get(rKey)!.push(label);
    }

    if (!cls.homeroom_teacher_id) {
      hasIssue = true;
      classIssues.push({
        label,
        detail: 'No Homeroom Teacher assigned yet.',
        href: '/institution/classes',
      });
    }

    if (!hasIssue) classesFullyConfigured++;
  }

  roomOwners.forEach((owners, roomKey) => {
    if (owners.length > 1) {
      classIssues.push({
        label: `Room ${roomKey.toUpperCase()} Shared`,
        detail: `Assigned to multiple classes (${owners.join(', ')}), which will trigger room clashes.`,
        href: '/institution/classes',
      });
    }
  });

  const classesStatus: PreflightSeverity =
    classes.length === 0 ? 'fail' : classIssues.length > 0 ? 'warn' : 'pass';

  // ---------------------------------------------------------------
  // 2. NO EXTRA / GHOST SECTIONS
  // ---------------------------------------------------------------
  const ghostIssues: PreflightIssueDetail[] = [];
  const studentCountByClassId = new Map<string, number>();
  const ghostBuckets = new Map<string, number>();
  let unplacedStudentsCount = 0;

  for (const st of students) {
    if (st.class_id && classById.has(st.class_id)) {
      studentCountByClassId.set(st.class_id, (studentCountByClassId.get(st.class_id) || 0) + 1);
      continue;
    }

    const gNorm = normGrade(st.class_grade);
    const sNorm = normSection(st.section);
    if (!gNorm) {
      unplacedStudentsCount++;
      continue;
    }

    const gsKey = `${gNorm}::${sNorm || 'A'}`;
    const matchedClasses = classByGradeSection.get(gsKey);
    if (matchedClasses && matchedClasses.length > 0) {
      const targetId = matchedClasses[0].id;
      studentCountByClassId.set(targetId, (studentCountByClassId.get(targetId) || 0) + 1);
      if (st.class_id && !classById.has(st.class_id)) {
        ghostBuckets.set(`Dangling class_id for ${st.class_grade}-${sNorm || 'A'}`, (ghostBuckets.get(`Dangling class_id for ${st.class_grade}-${sNorm || 'A'}`) || 0) + 1);
      }
    } else {
      const bucketLabel = `Ghost Section: Class ${String(st.class_grade).replace(/^Class\s*/i, '').trim()}-${sNorm || '?'}`;
      ghostBuckets.set(bucketLabel, (ghostBuckets.get(bucketLabel) || 0) + 1);
    }
  }

  ghostBuckets.forEach((count, label) => {
    ghostIssues.push({
      label,
      detail: `${count} active student(s) point to a class/section that does not exist in active institutional classes.`,
      href: '/institution/classes',
    });
  });

  if (unplacedStudentsCount > 0) {
    ghostIssues.push({
      label: 'Unassigned Students',
      detail: `${unplacedStudentsCount} active student(s) have no class/grade assigned.`,
      href: '/institution/students',
    });
  }

  // Flag empty sections that exist in institutional_classes with 0 students (often accidental extra sections like "10-D")
  let zeroStudentClasses = 0;
  if (students.length > 0) {
    for (const cls of classes) {
      const cnt = studentCountByClassId.get(cls.id) || 0;
      if (cnt === 0) {
        zeroStudentClasses++;
        ghostIssues.push({
          label: `Empty Section: ${formatClassLabel(cls)}`,
          detail: '0 active students enrolled — confirm this is a real section or deactivate it so AI does not schedule periods for an unused section.',
          href: '/institution/classes',
        });
      }
    }
  }

  const validMappedClassesCount = classes.length - zeroStudentClasses;
  const ghostStatus: PreflightSeverity =
    classes.length === 0 ? 'fail' : ghostIssues.length > 0 ? 'warn' : 'pass';

  // ---------------------------------------------------------------
  // 3. TEACHERS & SUBJECT SELECTIONS (Primary/Secondary + Roman Grades)
  // ---------------------------------------------------------------
  const teacherIssues: PreflightIssueDetail[] = [];
  let teachersWithSubjects = 0;
  let teachersWithRomanTags = 0;
  let totalTeacherCapacity = 0;

  for (const t of teachers) {
    const allSubs = Array.from(new Set([...(t.primary_subjects || []), ...(t.secondary_subjects || [])]));
    totalTeacherCapacity += Math.max(1, Number(t.max_periods_per_week) || 30);

    if (allSubs.length === 0) {
      teacherIssues.push({
        label: t.full_name,
        detail: 'No Primary or Secondary subjects selected yet.',
        href: `/institution/staff/${t.id}`,
      });
    } else {
      teachersWithSubjects++;
      const hasRoman = allSubs.some((s) => parseSubjectRoman(s).romanGrade !== null);
      if (hasRoman) {
        teachersWithRomanTags++;
      } else {
        teacherIssues.push({
          label: t.full_name,
          detail: `Subjects (${allSubs.slice(0, 3).join(', ')}) lack Roman class level tags (e.g. "Science VI") — strict grade-level matching cannot isolate junior vs senior classes.`,
          href: `/institution/staff/${t.id}`,
        });
      }
    }

    if (!String(t.department || '').trim()) {
      teacherIssues.push({
        label: t.full_name,
        detail: 'Department is blank — department-level fallback matching is disabled for this teacher.',
        href: `/institution/staff/${t.id}`,
      });
    }
  }

  const teacherStatus: PreflightSeverity =
    teachers.length === 0 ? 'fail' : teacherIssues.length > 0 ? 'warn' : 'pass';

  // ---------------------------------------------------------------
  // 4 & 5. CLASS CURRICULA + TEACHER QUALIFICATION COVERAGE
  // ---------------------------------------------------------------
  const classSubjectByClass = new Map<string, PreflightClassSubjectInput[]>();
  for (const cs of classSubjects) {
    if (!classSubjectByClass.has(cs.class_id)) classSubjectByClass.set(cs.class_id, []);
    classSubjectByClass.get(cs.class_id)!.push(cs);
  }

  const curriculaIssues: PreflightIssueDetail[] = [];
  const coverageIssues: PreflightIssueDetail[] = [];
  const teacherIds = new Set(teachers.map((t) => t.id));

  let classesWithCurriculum = 0;
  let totalPairs = 0;
  let coveredPairs = 0;
  let uncoveredSubjectPairs = 0;
  let totalPeriodDemand = 0;

  for (const cls of classes) {
    const label = formatClassLabel(cls);
    const mapped = classSubjectByClass.get(cls.id) || [];
    const fallbackArr = Array.isArray(cls.subjects) ? cls.subjects.filter(Boolean) : [];
    const cleanGrade = String(cls.class_grade || '').replace(/^Class\s*/i, '').trim() || '10';
    const roman = gradeToRoman(cleanGrade);

    let rules: Array<{
      subject: string;
      periodsPerWeek: number;
      subjectId: string | null;
      subjectCategory: string;
      mappedTeacherId: string | null;
    }> = [];

    if (mapped.length > 0) {
      classesWithCurriculum++;
      rules = mapped.map((m) => ({
        subject: m.subject_name,
        periodsPerWeek: Math.max(1, Number(m.periods_per_week) || 5),
        subjectId: m.subject_id || null,
        subjectCategory: m.subject_category || '',
        mappedTeacherId: m.teacher_id || null,
      }));
    } else if (fallbackArr.length > 0) {
      classesWithCurriculum++;
      rules = fallbackArr.map((s) => ({
        subject: String(s),
        periodsPerWeek: 5,
        subjectId: null,
        subjectCategory: '',
        mappedTeacherId: null,
      }));
    } else {
      curriculaIssues.push({
        label,
        detail: `No subjects assigned to this class yet — AI will fall back to default Class ${cleanGrade} template.`,
        href: '/institution/classes',
      });
      const def = DEFAULT_GRADE_CURRICULUM[cleanGrade] || DEFAULT_GRADE_CURRICULUM['10'] || [];
      rules = def.map((r) => ({
        subject: r.subject,
        periodsPerWeek: r.periodsPerWeek,
        subjectId: null,
        subjectCategory: '',
        mappedTeacherId: null,
      }));
    }

    const requestedPeriods = rules.reduce((sum, r) => sum + r.periodsPerWeek, 0);
    totalPeriodDemand += requestedPeriods;

    if (weeklyGridSlotsPerClass > 0 && requestedPeriods > weeklyGridSlotsPerClass) {
      curriculaIssues.push({
        label: `${label} Overflow`,
        detail: `Requests ${requestedPeriods} periods/week, but schedule has ${weeklyGridSlotsPerClass} active slots (${requestedPeriods - weeklyGridSlotsPerClass} will overflow).`,
        href: '/institution/classes',
      });
    }

    for (const rule of rules) {
      totalPairs++;
      const hasExplicitTeacher = rule.mappedTeacherId && teacherIds.has(rule.mappedTeacherId);
      if (hasExplicitTeacher) {
        coveredPairs++;
        continue;
      }

      if (rule.mappedTeacherId && !teacherIds.has(rule.mappedTeacherId)) {
        uncoveredSubjectPairs++;
        coverageIssues.push({
          label: `${label} • ${rule.subject}`,
          detail: 'Assigned teacher is inactive or missing — reassign subject faculty.',
          href: '/institution/classes',
        });
        continue;
      }

      const qualified = hasQualifiedTeacherForSubject(
        teachers,
        rule.subject,
        rule.subjectId,
        rule.subjectCategory,
        cleanGrade
      );

      if (qualified) {
        coveredPairs++;
      } else {
        uncoveredSubjectPairs++;
        const levelHint = roman ? `${parseSubjectRoman(rule.subject).baseSubject || rule.subject} ${roman}` : rule.subject;
        coverageIssues.push({
          label: `${label} • ${rule.subject}`,
          detail: `No active faculty qualifies for "${levelHint}" via Primary/Secondary selections or Department.`,
          href: '/institution/staff',
        });
      }
    }
  }

  const curriculaStatus: PreflightSeverity =
    classes.length === 0 ? 'fail' : curriculaIssues.length > 0 ? 'warn' : 'pass';
  const coverageStatus: PreflightSeverity =
    totalPairs === 0
      ? classes.length === 0
        ? 'fail'
        : 'warn'
      : uncoveredSubjectPairs > 0
      ? 'warn'
      : 'pass';

  // ---------------------------------------------------------------
  // 6. BELL TIMINGS, WORKING DAYS & WORKLOAD CAPACITY
  // ---------------------------------------------------------------
  const scheduleIssues: PreflightIssueDetail[] = [];
  if (periodSlots.filter((p) => !p.is_break).length === 0) {
    scheduleIssues.push({
      label: 'Default Bell Schedule Active',
      detail: 'No custom bell periods configured yet — falling back to default 6 teaching periods/day.',
    });
  }
  if (workingDays.length === 0 || weeklyGridSlotsPerClass === 0) {
    scheduleIssues.push({
      label: 'Zero Teaching Grid Slots',
      detail: 'Enable at least one working day and one non-break teaching period.',
    });
  }
  if (totalPeriodDemand > totalTeacherCapacity && teachers.length > 0) {
    scheduleIssues.push({
      label: 'Faculty Capacity Deficit',
      detail: `Classes need ${totalPeriodDemand} periods/week, but total faculty weekly cap is ${totalTeacherCapacity} periods (${totalPeriodDemand - totalTeacherCapacity} short).`,
      href: '/institution/staff',
    });
  }

  const scheduleStatus: PreflightSeverity =
    workingDays.length === 0 || weeklyGridSlotsPerClass === 0
      ? 'fail'
      : scheduleIssues.length > 0
      ? 'warn'
      : 'pass';

  const checks: PreflightCheckItem[] = [
    {
      id: 'classes_integrity',
      title: 'Legitimate Classes & Room Setup',
      category: 'Campus Structure',
      status: classesStatus,
      summary:
        classes.length === 0
          ? 'No active classes found in campus directory.'
          : classIssues.length === 0
          ? `All ${classes.length} active classes have valid rooms, unique sections, and homeroom teachers.`
          : `${classesFullyConfigured}/${classes.length} classes fully ready (${classIssues.length} room/homeroom notice${classIssues.length > 1 ? 's' : ''}).`,
      passedCount: classesFullyConfigured,
      totalCount: classes.length,
      issues: classIssues,
      fixHref: '/institution/classes',
      fixLabel: 'Review Classes',
    },
    {
      id: 'no_ghost_sections',
      title: 'Section Integrity (No Extra / Ghost Sections)',
      category: 'Enrollment Hygiene',
      status: ghostStatus,
      summary:
        classes.length === 0
          ? 'Create classes before verifying student sections.'
          : ghostIssues.length === 0
          ? `All ${students.length} active students map cleanly to ${classes.length} legitimate sections.`
          : `${ghostBuckets.size + zeroStudentClasses + (unplacedStudentsCount > 0 ? 1 : 0)} section hygiene flag(s) detected — verify before scheduling.`,
      passedCount: Math.max(0, validMappedClassesCount),
      totalCount: classes.length,
      issues: ghostIssues,
      fixHref: '/institution/classes',
      fixLabel: 'Clean Up Sections',
    },
    {
      id: 'teacher_subjects',
      title: 'Faculty Subject Selections & Roman Grade Levels',
      category: 'Faculty Readiness',
      status: teacherStatus,
      summary:
        teachers.length === 0
          ? 'No active teaching faculty onboarded yet.'
          : teacherIssues.length === 0
          ? `All ${teachers.length} teachers have department and grade-leveled Primary/Secondary subjects.`
          : `${teachersWithSubjects}/${teachers.length} teachers have subjects (${teachersWithRomanTags} with Roman grade tags).`,
      passedCount: teachersWithSubjects,
      totalCount: teachers.length,
      issues: teacherIssues,
      fixHref: '/institution/staff',
      fixLabel: 'Configure Faculty Subjects',
    },
    {
      id: 'class_curricula',
      title: 'Class Curricula & Weekly Slot Fit',
      category: 'Curriculum',
      status: curriculaStatus,
      summary:
        classes.length === 0
          ? 'No active classes to evaluate curricula.'
          : curriculaIssues.length === 0
          ? `All ${classes.length} classes have mapped subjects fitting within ${weeklyGridSlotsPerClass} weekly periods.`
          : `${classesWithCurriculum}/${classes.length} classes have custom curricula (${curriculaIssues.length} notice${curriculaIssues.length > 1 ? 's' : ''}).`,
      passedCount: classesWithCurriculum,
      totalCount: classes.length,
      issues: curriculaIssues,
      fixHref: '/institution/classes',
      fixLabel: 'Edit Class Curricula',
    },
    {
      id: 'subject_teacher_coverage',
      title: 'Teacher-to-Class Qualification Match',
      category: 'AI Allocation',
      status: coverageStatus,
      summary:
        totalPairs === 0
          ? 'No class-subject pairs to verify yet.'
          : uncoveredSubjectPairs === 0
          ? `100% coverage (${coveredPairs}/${totalPairs} class-subject pairs have qualified teachers).`
          : `${coveredPairs}/${totalPairs} pairs covered — ${uncoveredSubjectPairs} pair(s) will trigger fallback assignment.`,
      passedCount: coveredPairs,
      totalCount: totalPairs,
      issues: coverageIssues,
      fixHref: '/institution/staff',
      fixLabel: 'Assign Missing Subjects',
    },
    {
      id: 'bell_timings_and_capacity',
      title: 'Bell Timings, Working Days & Faculty Capacity',
      category: 'Scheduler Rules',
      status: scheduleStatus,
      summary: `${workingDays.length} working days (${weeklyGridSlotsPerClass} slots/class, max ${maxConsecutive} consecutive) • Demand ${totalPeriodDemand} vs Capacity ${totalTeacherCapacity} periods/wk.`,
      passedCount: scheduleIssues.length === 0 ? 1 : 0,
      totalCount: 1,
      issues: scheduleIssues,
      fixHref: '/institution/timetable',
      fixLabel: 'Configure Bell Timings',
    },
  ];

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');
  const status: 'ready' | 'warning' | 'blocked' = hasFail ? 'blocked' : hasWarn ? 'warning' : 'ready';

  return {
    status,
    canGenerate: !hasFail,
    checkedAt: new Date().toISOString(),
    summary: {
      activeClasses: classes.length,
      zeroStudentClasses,
      ghostSectionsCount: ghostBuckets.size,
      activeTeachers: teachers.length,
      teachersWithSubjects,
      teachersWithRomanTags,
      classesWithCurriculum,
      uncoveredSubjectPairs,
      weeklyGridSlotsPerClass,
      totalPeriodDemand,
      totalTeacherCapacity,
      nonBreakBellSlots: periodSlots.filter((p) => !p.is_break).length,
      workingDaysCount: workingDays.length,
    },
    checks,
  };
}
