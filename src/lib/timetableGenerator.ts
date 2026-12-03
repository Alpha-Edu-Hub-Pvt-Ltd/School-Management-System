import { query } from '@/lib/db';

export interface TimeSlotConfig {
  number: number;
  startTime: string;
  endTime: string;
  label: string;
}

export const TIMETABLE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;

export const TIMETABLE_PERIODS: TimeSlotConfig[] = [
  { number: 1, startTime: '08:30 AM', endTime: '09:15 AM', label: 'Period 1' },
  { number: 2, startTime: '09:15 AM', endTime: '10:00 AM', label: 'Period 2' },
  // 10:00 AM - 10:15 AM Morning Recess
  { number: 3, startTime: '10:15 AM', endTime: '11:00 AM', label: 'Period 3' },
  { number: 4, startTime: '11:00 AM', endTime: '11:45 AM', label: 'Period 4' },
  // 11:45 AM - 12:30 PM Lunch Break
  { number: 5, startTime: '12:30 PM', endTime: '01:15 PM', label: 'Period 5' },
  { number: 6, startTime: '01:15 PM', endTime: '02:00 PM', label: 'Period 6' },
];

export interface SubjectRule {
  subject: string;
  periodsPerWeek: number;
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
  totalPeriods: number;
  classesCount: number;
  teachersCount: number;
  teacherWorkloads: Record<string, { name: string; designation: string; periods: number; hours: number }>;
  generatedAt: string;
}

export async function generateMasterTimetable(
  customCurriculumRules?: Record<string, SubjectRule[]>,
  institutionId?: string
): Promise<GeneratorResult> {
  const targetInstId = institutionId;
  if (!targetInstId) {
    return {
      slots: [],
      conflicts: 0,
      conflictDetails: ['No active institution specified. Please select a valid campus context.'],
      totalPeriods: 0,
      classesCount: 0,
      teachersCount: 0,
      teacherWorkloads: {},
      generatedAt: new Date().toISOString(),
    };
  }

  // 1. Fetch canonical classrooms and their mapped subjects from institutional_class_subjects
  const [rawClasses, rawClassSubjects] = await Promise.all([
    query(
      `SELECT id, class_grade, section, class_label, room_number, academic_year, subjects
       FROM institutional_classes
       WHERE institution_id = $1 AND is_active = true
       ORDER BY class_grade DESC, section ASC;`,
      [targetInstId]
    ),
    query(
      `SELECT cs.class_id, cs.subject_id, cs.teacher_id, cs.periods_per_week, s.name as subject_name
       FROM institutional_class_subjects cs
       JOIN institutional_subjects s ON s.id = cs.subject_id
       WHERE cs.institution_id = $1
       ORDER BY s.name ASC;`,
      [targetInstId]
    ).catch(() => []),
  ]);

  const classSubjectByClassId = new Map<string, any[]>();
  const subjectIdLookup = new Map<string, string>();
  rawClassSubjects.forEach((cs: any) => {
    if (!classSubjectByClassId.has(cs.class_id)) classSubjectByClassId.set(cs.class_id, []);
    classSubjectByClassId.get(cs.class_id)!.push(cs);
    if (cs.subject_name && cs.subject_id) {
      subjectIdLookup.set(`${cs.class_id}::${cs.subject_name.toLowerCase()}`, cs.subject_id);
    }
  });

  const classrooms = rawClasses.map((c: any) => ({
    id: c.id,
    room_number: c.room_number || 'TBD',
    name: c.class_label || `${c.class_grade} - ${c.section}`,
    assigned_grade: String(c.class_grade || '').replace(/^Class\s*/i, '').trim(),
    assigned_section: c.section || 'A',
    building_block: c.academic_year || 'Academic Block',
    subjects: Array.isArray(c.subjects) ? c.subjects : [],
    mappedSubjects: classSubjectByClassId.get(c.id) || [],
  }));

  // 2. Fetch teaching staff & canonical subject qualifications for this institution
  const [staff, staffSubjectRows] = await Promise.all([
    query(
      `SELECT id, staff_code, full_name, designation, department, academic_duties
       FROM institutional_staff
       WHERE institution_id = $1 AND staff_type = 'Teacher'
       ORDER BY full_name ASC;`,
      [targetInstId]
    ),
    query(
      `SELECT staff_id, subject_id, max_periods_per_week
       FROM institutional_staff_subjects
       WHERE institution_id = $1;`,
      [targetInstId]
    ).catch(() => []),
  ]);

  // Guard against unconfigured campus state
  if (classrooms.length === 0) {
    return {
      slots: [],
      conflicts: 0,
      conflictDetails: ['No academic classrooms configured yet for this campus. Please scaffold or configure classrooms first.'],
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
      conflictDetails: ['No teaching faculty found for this campus. Please add faculty before generating the schedule.'],
      totalPeriods: 0,
      classesCount: classrooms.length,
      teachersCount: 0,
      teacherWorkloads: {},
      generatedAt: new Date().toISOString(),
    };
  }

  // 3. Fetch configured period timings for this institution
  const periodRows = await query(
    `SELECT slot_order, label, start_time, end_time, is_break
     FROM institutional_period_slots
     WHERE institution_id = $1
     ORDER BY slot_order ASC;`,
    [targetInstId]
  ).catch(() => []);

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
  const staffMaxPeriodsMap = new Map<string, number>();
  staffSubjectRows.forEach((ss: any) => {
    if (!staffSubjectIdsMap.has(ss.staff_id)) staffSubjectIdsMap.set(ss.staff_id, new Set());
    if (ss.subject_id) staffSubjectIdsMap.get(ss.staff_id)!.add(ss.subject_id);
    if (ss.max_periods_per_week) {
      staffMaxPeriodsMap.set(ss.staff_id, Number(ss.max_periods_per_week));
    }
  });

  const teachers = staff.map((t) => {
    let subjects: string[] = [];
    if (t.academic_duties && Array.isArray(t.academic_duties.subjectsTaught)) {
      subjects = t.academic_duties.subjectsTaught;
    } else if (t.academic_duties && Array.isArray(t.academic_duties.subjects)) {
      subjects = t.academic_duties.subjects;
    }
    return {
      id: t.id,
      name: t.full_name,
      designation: t.designation || 'Teacher',
      department: t.department || 'General',
      subjects,
      subjectIds: staffSubjectIdsMap.get(t.id) || new Set<string>(),
      maxPeriods: staffMaxPeriodsMap.get(t.id) || 30,
    };
  });

  // Helper: map eligible teachers strictly by canonical subject_id first, with string/dept fallback
  function getEligibleTeachers(subject: string, subjectId?: string | null) {
    if (subjectId) {
      const byCanonicalId = teachers.filter((t) => t.subjectIds.has(subjectId));
      if (byCanonicalId.length > 0) return byCanonicalId;
    }

    const sLower = subject.toLowerCase();
    const eligible = teachers.filter((t) => {
      const deptLower = (t.department || '').toLowerCase();
      const matchSubject = t.subjects.some((ts) => {
        const tsLower = ts.toLowerCase();
        return tsLower.includes(sLower) || sLower.includes(tsLower);
      });
      const matchDept = deptLower.includes(sLower) || sLower.includes(deptLower);
      return matchSubject || matchDept;
    });
    return eligible.length > 0 ? eligible : teachers;
  }

  // Map each class and subject to a designated primary teacher
  const classSubjectTeacherMap: Record<string, any> = {};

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

  classrooms.forEach((c) => {
    const classKey = `Class ${c.assigned_grade} - ${c.assigned_section}`;
    const rules = getClassRules(c);

    rules.forEach((rule) => {
      const pairKey = `${classKey}__${rule.subject}`;
      const mapped = (c.mappedSubjects || []).find((ms: any) => ms.subject_name === rule.subject && ms.teacher_id);
      const assignedTeacher = mapped ? teachers.find((t) => t.id === mapped.teacher_id) : null;
      if (assignedTeacher) {
        classSubjectTeacherMap[pairKey] = assignedTeacher;
      } else {
        const subId = subjectIdLookup.get(`${c.id}::${rule.subject.toLowerCase()}`) || null;
        const eligible = getEligibleTeachers(rule.subject, subId);
        const hash = (classKey + rule.subject).split('').reduce((a, b) => a + b.charCodeAt(0), 0);
        classSubjectTeacherMap[pairKey] = eligible[hash % eligible.length];
      }
    });
  });

  // Tracking structures
  const teacherOccupancy = new Map<string, Set<string>>(); // `${day}-${periodNumber}` -> Set(teacher_id)
  const masterSlots: TimetableSlot[] = [];
  const teacherPeriodsCount: Record<string, number> = {};
  teachers.forEach((t) => {
    teacherPeriodsCount[t.id] = 0;
  });

  for (const day of TIMETABLE_DAYS) {
    for (const period of activePeriods) {
      teacherOccupancy.set(`${day}-${period.number}`, new Set());
    }
  }

  // Build subject pool for each class
  const classSubjectPools: Record<string, string[]> = {};
  classrooms.forEach((c) => {
    const rules = getClassRules(c);
    const pool: string[] = [];
    rules.forEach((req) => {
      for (let i = 0; i < req.periodsPerWeek; i++) {
        pool.push(req.subject);
      }
    });

    // Interleave subjects evenly across the 5 days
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

  let conflicts = 0;
  const conflictDetails: string[] = [];

  // Iterate over days and periods to schedule each class
  for (const day of TIMETABLE_DAYS) {
    for (const period of activePeriods) {
      const slotKey = `${day}-${period.number}`;
      const busyTeachers = teacherOccupancy.get(slotKey)!;

      for (const cls of classrooms) {
        const pool = classSubjectPools[cls.id];
        if (!pool || pool.length === 0) continue;

        const classKey = `Class ${cls.assigned_grade} - ${cls.assigned_section}`;

        let chosenSubjectIndex = -1;
        let chosenTeacher: any = null;

        // Try to pick a subject whose designated primary teacher is free at this slot
        for (let i = 0; i < pool.length; i++) {
          const candidateSubject = pool[i];
          const pairKey = `${classKey}__${candidateSubject}`;
          const designated = classSubjectTeacherMap[pairKey];

          if (designated && !busyTeachers.has(designated.id) && (teacherPeriodsCount[designated.id] || 0) < (designated.maxPeriods || 30)) {
            chosenSubjectIndex = i;
            chosenTeacher = designated;
            break;
          }
        }

        // If designated teacher is busy or at weekly cap, try other eligible qualified teachers under workload cap
        if (!chosenTeacher) {
          for (let i = 0; i < pool.length; i++) {
            const candidateSubject = pool[i];
            const candSubId = subjectIdLookup.get(`${cls.id}::${candidateSubject.toLowerCase()}`) || null;
            const eligible = getEligibleTeachers(candidateSubject, candSubId);
            const freeUnderCap = eligible.filter(
              (t) => !busyTeachers.has(t.id) && (teacherPeriodsCount[t.id] || 0) < (t.maxPeriods || 30)
            );
            const poolCandidates = freeUnderCap.length > 0 ? freeUnderCap : eligible.filter((t) => !busyTeachers.has(t.id));
            if (poolCandidates.length > 0) {
              poolCandidates.sort(
                (a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0)
              );
              chosenSubjectIndex = i;
              chosenTeacher = poolCandidates[0];
              break;
            }
          }
        }

        // Fallback if still free teacher needed
        if (!chosenTeacher) {
          const allFree = teachers.filter((t) => !busyTeachers.has(t.id));
          if (allFree.length > 0) {
            allFree.sort(
              (a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0)
            );
            chosenTeacher = allFree[0];
            chosenSubjectIndex = 0;
          } else {
            conflicts++;
            chosenTeacher = teachers[0];
            chosenSubjectIndex = 0;
            conflictDetails.push(`Collision at ${day} ${period.label} for ${classKey}`);
          }
        }

        const subject = pool.splice(chosenSubjectIndex, 1)[0];
        busyTeachers.add(chosenTeacher.id);
        teacherPeriodsCount[chosenTeacher.id] = (teacherPeriodsCount[chosenTeacher.id] || 0) + 1;

        masterSlots.push({
          class_id: cls.id || null,
          class_name: classKey,
          grade: cls.assigned_grade,
          section: cls.assigned_section,
          room_number: cls.room_number,
          day_of_week: day,
          period_number: period.number,
          time_slot: `${period.startTime} - ${period.endTime}`,
          start_time: period.startTime,
          end_time: period.endTime,
          subject: subject,
          subject_id: subjectIdLookup.get(`${cls.id}::${subject.toLowerCase()}`) || null,
          teacher_id: chosenTeacher.id,
          teacher_name: chosenTeacher.name,
          is_break: false,
        });
      }
    }
  }

  // Workload summary
  const teacherWorkloads: Record<string, { name: string; designation: string; periods: number; hours: number }> = {};
  teachers.forEach((t) => {
    const periods = teacherPeriodsCount[t.id] || 0;
    teacherWorkloads[t.id] = {
      name: t.name,
      designation: t.designation,
      periods,
      hours: Number((periods * 0.75).toFixed(1)),
    };
  });

  return {
    slots: masterSlots,
    conflicts,
    conflictDetails,
    totalPeriods: masterSlots.length,
    classesCount: classrooms.length,
    teachersCount: teachers.length,
    teacherWorkloads,
    generatedAt: new Date().toISOString(),
  };
}
