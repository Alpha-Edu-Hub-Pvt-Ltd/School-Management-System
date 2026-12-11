import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildClassExportMatrix,
  ClassExportColumnConfig,
  DEFAULT_CLASS_EXPORT_COLUMNS,
} from '@/lib/classExportUtils';

const SAMPLE_STUDENTS = [
  {
    id: 'stu-2',
    roll_number: 2,
    full_name: 'Zoya Khan',
    student_code: 'STU-002',
    class_grade: 'Class 10',
    section: 'A',
    student_email: 'zoya@school.in',
    gender: 'Female',
    parent_name: 'Imran Khan',
    parent_phone: '9876543211',
    attendance_metrics: { percentage: 96, present_days: 24, total_days: 25 },
    assignment_metrics: { attempted_count: 5 },
    fee_status: 'paid',
    fee_amount_due: 0,
  },
  {
    id: 'stu-1',
    roll_number: 1,
    full_name: 'Aarav Sharma',
    student_code: 'STU-001',
    class_grade: 'Class 10',
    section: 'A',
    student_email: 'aarav@school.in',
    gender: 'Male',
    parent_name: 'Raj Sharma',
    parent_phone: '9876543210',
    attendance_metrics: { percentage: 84, present_days: 21, total_days: 25 },
    assignment_metrics: { attempted_count: 4 },
    fee_status: 'due',
    fee_amount_due: 3500,
  },
];

test('buildClassExportMatrix supports minimal Roll Number + Student Name selection', () => {
  const minimalCols: ClassExportColumnConfig = {
    ...DEFAULT_CLASS_EXPORT_COLUMNS,
    roll_number: true,
    full_name: true,
    student_code: false,
    class_section: false,
    student_email: false,
    gender: false,
    parent_name: false,
    parent_phone: false,
    attendance_pct: false,
    attendance_days: false,
    assignments_attempted: false,
    fee_status: false,
    include_results: false,
    result_total_marks: false,
    result_percentage: false,
    result_grade_pass: false,
    result_rank: false,
    result_subject_wise: false,
  };

  const result = buildClassExportMatrix({
    students: SAMPLE_STUDENTS,
    classLabel: 'Class 10-A',
    assignmentsCount: 5,
    columns: minimalCols,
    selectedExamIds: [],
    examinations: [],
    studentExamMarks: [],
  });

  assert.deepEqual(result.headers, ['Roll No.', 'Student Name']);
  // Sorted by Roll No. ascending (1 before 2)
  assert.deepEqual(result.matrix, [
    [1, 'Aarav Sharma'],
    [2, 'Zoya Khan'],
  ]);
});

test('buildClassExportMatrix appends selected exam totals, percentages, subject marks, and class ranks', () => {
  const resultCols: ClassExportColumnConfig = {
    ...DEFAULT_CLASS_EXPORT_COLUMNS,
    roll_number: true,
    full_name: true,
    student_code: true,
    attendance_pct: false,
    assignments_attempted: false,
    include_results: true,
    result_total_marks: true,
    result_percentage: true,
    result_grade_pass: true,
    result_rank: true,
    result_subject_wise: true,
  };

  const result = buildClassExportMatrix({
    students: SAMPLE_STUDENTS,
    classLabel: 'Class 10-A',
    columns: resultCols,
    selectedExamIds: ['exam-1'],
    examinations: [{ id: 'exam-1', title: 'Half Yearly' }],
    studentExamMarks: [
      { student_id: 'stu-1', exam_id: 'exam-1', subject: 'Mathematics', obtained_marks: 78, max_marks: 100, is_pass: true },
      { student_id: 'stu-1', exam_id: 'exam-1', subject: 'Science', obtained_marks: 82, max_marks: 100, is_pass: true },
      { student_id: 'stu-2', exam_id: 'exam-1', subject: 'Mathematics', obtained_marks: 95, max_marks: 100, is_pass: true },
      { student_id: 'stu-2', exam_id: 'exam-1', subject: 'Science', obtained_marks: 91, max_marks: 100, is_pass: true },
    ],
  });

  assert.deepEqual(result.headers, [
    'Roll No.',
    'Student Name',
    'Registration / Code',
    'Mathematics',
    'Science',
    'Marks (Obt/Max)',
    'Result %',
    'Grade / Result',
    'Rank',
  ]);
  assert.deepEqual(result.matrix[0], [
    1,
    'Aarav Sharma',
    'STU-001',
    '78/100',
    '82/100',
    '160/200',
    '80%',
    'B1 (PASS)',
    '#2',
  ]);
  assert.deepEqual(result.matrix[1], [
    2,
    'Zoya Khan',
    'STU-002',
    '95/100',
    '91/100',
    '186/200',
    '93%',
    'A1 (PASS)',
    '#1',
  ]);
});

test('buildClassExportMatrix appends extra empty columns cleanly from slider count', () => {
  const colsWithExtra: ClassExportColumnConfig = {
    ...DEFAULT_CLASS_EXPORT_COLUMNS,
    roll_number: true,
    full_name: true,
    student_code: false,
    attendance_pct: false,
    assignments_attempted: false,
    include_results: false,
    extra_empty_columns: 2,
    extra_empty_labels: ['Signature', ''],
  };

  const result = buildClassExportMatrix({
    students: SAMPLE_STUDENTS,
    classLabel: 'Class 10-A',
    columns: colsWithExtra,
    selectedExamIds: [],
    examinations: [],
    studentExamMarks: [],
  });

  assert.deepEqual(result.headers, ['Roll No.', 'Student Name', 'Signature', '']);
  assert.deepEqual(result.matrix, [
    [1, 'Aarav Sharma', '', ''],
    [2, 'Zoya Khan', '', ''],
  ]);
});
