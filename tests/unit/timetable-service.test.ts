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
