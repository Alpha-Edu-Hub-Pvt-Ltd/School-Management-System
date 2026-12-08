import test from 'node:test';
import assert from 'node:assert/strict';

import { doesDepartmentMatchSubject } from '@/lib/timetableGenerator';
import { validateSlotsNoClashes, calcRealWeeklyHours } from '@/lib/timetableService';
import {
  gradeToRoman,
  parseSubjectRoman,
  formatSubjectWithRoman,
  extractActiveRomanGrades,
} from '@/lib/subjectGrades';
import { evaluateTimetablePreflight } from '@/lib/timetablePreflight';

test('doesDepartmentMatchSubject maps school departments to related subjects', () => {
  assert.equal(doesDepartmentMatchSubject('Science', 'Physics'), true);
  assert.equal(doesDepartmentMatchSubject('Science', 'Chemistry'), true);
  assert.equal(doesDepartmentMatchSubject('Science', 'Biology'), true);
  assert.equal(doesDepartmentMatchSubject('Science', 'History'), false);

  assert.equal(doesDepartmentMatchSubject('Humanities', 'History'), true);
  assert.equal(doesDepartmentMatchSubject('Social Science', 'Geography'), true);
  assert.equal(doesDepartmentMatchSubject('Commerce', 'Accountancy'), true);
  assert.equal(doesDepartmentMatchSubject('Computer Science', 'Coding'), true);
  assert.equal(doesDepartmentMatchSubject('Mathematics', 'Algebra'), true);
});

test('validateSlotsNoClashes detects faculty, room, and class conflicts while allowing TBD rooms and breaks', () => {
  const cleanSlots = [
    {
      class_name: 'Class 10 - A',
      grade: '10',
      section: 'A',
      room_number: '101',
      day_of_week: 'Monday',
      period_number: 1,
      subject: 'Mathematics',
      teacher_id: 't1',
      teacher_name: 'Teacher One',
      is_break: false,
    },
    {
      class_name: 'Class 10 - B',
      grade: '10',
      section: 'B',
      room_number: '102',
      day_of_week: 'Monday',
      period_number: 1,
      subject: 'Physics',
      teacher_id: 't2',
      teacher_name: 'Teacher Two',
      is_break: false,
    },
  ];
  assert.equal(validateSlotsNoClashes(cleanSlots), null);

  const facultyClash = [
    ...cleanSlots,
    {
      class_name: 'Class 9 - A',
      grade: '9',
      section: 'A',
      room_number: 'TBD',
      day_of_week: 'Monday',
      period_number: 1,
      subject: 'Chemistry',
      teacher_id: 't1',
      teacher_name: 'Teacher One',
      is_break: false,
    },
  ];
  assert.match(String(validateSlotsNoClashes(facultyClash)), /Faculty clash/);

  const roomClash = [
    cleanSlots[0],
    {
      ...cleanSlots[1],
      room_number: '101',
    },
  ];
  assert.match(String(validateSlotsNoClashes(roomClash)), /Room clash/);

  const classDoubleBooked = [
    cleanSlots[0],
    {
      ...cleanSlots[0],
      teacher_id: 't2',
      teacher_name: 'Teacher Two',
      room_number: '102',
      subject: 'English',
    },
  ];
  assert.match(String(validateSlotsNoClashes(classDoubleBooked)), /Class double-booking/);
});

test('calcRealWeeklyHours totals exact slot durations in hours', () => {
  const hrs = calcRealWeeklyHours([
    { start_time: '08:30 AM', end_time: '09:15 AM' },
    { start_time: '09:15 AM', end_time: '10:00 AM' },
    { start_time: '10:15 AM', end_time: '10:45 AM' },
  ]);
  assert.equal(hrs, '2.0 Hours');
});

test('subjectGrades handles Roman class designations cleanly and idempotently', () => {
  assert.equal(gradeToRoman('Class 6'), 'VI');
  assert.equal(gradeToRoman('12'), 'XII');
  assert.equal(gradeToRoman('IX'), 'IX');

  assert.deepEqual(parseSubjectRoman('Science VI'), {
    baseSubject: 'Science',
    romanGrade: 'VI',
    gradeNumber: 6,
  });
  assert.deepEqual(parseSubjectRoman('Computer Science XII'), {
    baseSubject: 'Computer Science',
    romanGrade: 'XII',
    gradeNumber: 12,
  });
  assert.deepEqual(parseSubjectRoman('Mathematics'), {
    baseSubject: 'Mathematics',
    romanGrade: null,
    gradeNumber: null,
  });

  assert.equal(formatSubjectWithRoman('Science', 'Class 6'), 'Science VI');
  assert.equal(formatSubjectWithRoman('Science VI', 'Class 6'), 'Science VI');
  assert.deepEqual(
    extractActiveRomanGrades([{ class_grade: 'Class 12' }, { class_grade: 'Class 6' }, { class_grade: 'Class 6' }]),
    ['VI', 'XII']
  );
});

test('evaluateTimetablePreflight passes cleanly when classes, students, Roman teachers, and curricula align', () => {
  const report = evaluateTimetablePreflight({
    classes: [
      {
        id: 'c1',
        class_grade: 'Class 6',
        section: 'A',
        class_label: 'Class 6 - A',
        room_number: '101',
        homeroom_teacher_id: 't1',
      },
    ],
    students: [
      { id: 's1', full_name: 'Riya', class_id: 'c1', class_grade: 'Class 6', section: 'A' },
    ],
    teachers: [
      {
        id: 't1',
        full_name: 'Ms. Priya',
        department: 'Science',
        primary_subjects: ['Science VI'],
        secondary_subjects: [],
        subject_ids: ['sub1'],
        max_periods_per_week: 30,
      },
    ],
    classSubjects: [
      {
        class_id: 'c1',
        subject_id: 'sub1',
        subject_name: 'Science',
        periods_per_week: 6,
      },
    ],
    periodSlots: [
      { slot_order: 1, label: 'P1', is_break: false },
      { slot_order: 2, label: 'P2', is_break: false },
      { slot_order: 3, label: 'P3', is_break: false },
      { slot_order: 4, label: 'Break', is_break: true },
      { slot_order: 5, label: 'P4', is_break: false },
    ],
    config: {
      working_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      saturday_periods_limit: 4,
      max_consecutive_periods: 3,
      lab_rooms: [],
    },
  });

  assert.equal(report.status, 'ready');
  assert.equal(report.canGenerate, true);
  assert.equal(report.summary.ghostSectionsCount, 0);
  assert.equal(report.summary.zeroStudentClasses, 0);
  assert.equal(report.summary.uncoveredSubjectPairs, 0);
  assert.equal(report.checks.every((c) => c.status === 'pass'), true);
});

test('evaluateTimetablePreflight flags ghost sections, empty sections, missing subjects, and Class VI vs Class XII isolation', () => {
  const report = evaluateTimetablePreflight({
    classes: [
      {
        id: 'c12',
        class_grade: 'Class 12',
        section: 'A',
        class_label: 'Class 12 - A',
        room_number: '201',
        homeroom_teacher_id: 't_sci6',
      },
      {
        id: 'c10_empty',
        class_grade: 'Class 10',
        section: 'Z',
        class_label: 'Class 10 - Z',
        room_number: '202',
        homeroom_teacher_id: null,
      },
    ],
    students: [
      { id: 's1', class_id: 'c12', class_grade: 'Class 12', section: 'A' },
      { id: 's2', class_id: null, class_grade: 'Class 9', section: 'D' }, // ghost section not in classes
    ],
    teachers: [
      {
        id: 't_sci6',
        full_name: 'Mr. Junior Sci',
        department: 'Science',
        primary_subjects: ['Science VI'],
        secondary_subjects: [],
        subject_ids: [],
        max_periods_per_week: 10,
      },
      {
        id: 't_empty',
        full_name: 'Ms. Unconfigured',
        department: '',
        primary_subjects: [],
        secondary_subjects: [],
        subject_ids: [],
        max_periods_per_week: 30,
      },
    ],
    classSubjects: [
      {
        class_id: 'c12',
        subject_id: 'sub_phys12',
        subject_name: 'Physics',
        periods_per_week: 18,
      },
    ],
    periodSlots: [
      { slot_order: 1, label: 'P1', is_break: false },
      { slot_order: 2, label: 'P2', is_break: false },
    ],
    config: {
      working_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      saturday_periods_limit: 2,
      max_consecutive_periods: 3,
      lab_rooms: [],
    },
  });

  assert.equal(report.status, 'warning');
  assert.equal(report.canGenerate, true);
  assert.equal(report.summary.ghostSectionsCount, 1);
  assert.equal(report.summary.zeroStudentClasses, 1);
  // Junior Science VI teacher must NOT match Senior Class 12 Physics
  assert.ok(report.summary.uncoveredSubjectPairs >= 1);
  const coverageCheck = report.checks.find((c) => c.id === 'subject_teacher_coverage');
  assert.equal(coverageCheck?.status, 'warn');
  assert.ok(coverageCheck?.issues.some((i) => i.label === 'Class 12 - A • Physics'));

  const ghostCheck = report.checks.find((c) => c.id === 'no_ghost_sections');
  assert.equal(ghostCheck?.status, 'warn');
  assert.ok(ghostCheck?.issues.some((i) => i.label.includes('9-D')));
  assert.ok(ghostCheck?.issues.some((i) => i.label.includes('Class 10 - Z')));

  const teacherCheck = report.checks.find((c) => c.id === 'teacher_subjects');
  assert.equal(teacherCheck?.status, 'warn');
  assert.ok(teacherCheck?.issues.some((i) => i.label === 'Ms. Unconfigured'));
});
