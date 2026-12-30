import { MAX_IMPORT_ROWS } from '@/lib/excel';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeGenderValue,
  normalizeNumericValue,
  normalizePhoneValue,
  splitCombinedClassAndSection,
} from '@/lib/import/coercion';
import type {
  ImportFieldDefinition,
  ImportModuleSchema,
  RowTransformResult,
  ValidationIssue,
} from '@/lib/import/types';

export type StudentImportFieldKey =
  | 'full_name'
  | 'student_email'
  | 'parent_name'
  | 'parent_phone'
  | 'student_code'
  | 'class_grade'
  | 'section'
  | 'class_and_section'
  | 'roll_number'
  | 'dob'
  | 'gender'
  | 'blood_group'
  | 'parent_email'
  | 'emergency_contact'
  | 'address'
  | 'fee_status'
  | 'fee_amount_due'
  | 'fee_amount_paid'
  | 'attendance_percentage';

export interface NormalizedStudentImportRecord {
  student_code: string;
  full_name: string;
  student_email: string;
  class_grade: string;
  section: string;
  roll_number: string | null;
  dob: string | null;
  gender: string | null;
  blood_group: string | null;
  parent_name: string;
  parent_phone: string;
  parent_email: string | null;
  emergency_contact: string | null;
  address: string | null;
  fee_status?: string;
  fee_amount_due: number;
  fee_amount_paid: number;
  attendance_percentage: number;
}

export const STUDENT_IMPORT_FIELDS: readonly ImportFieldDefinition<StudentImportFieldKey>[] = [
  {
    key: 'full_name',
    label: 'Student Full Name',
    required: true,
    category: 'Identity & Account',
    dataType: 'string',
    description: 'Full legal name stored in full_name',
    synonyms: [
      'Student Name',
      'Name of Student',
      'Name of the Student',
      'Pupil Name',
      'Full Name',
      'Student Full Name',
      'Learner Name',
      'Candidate Name',
      'Child Name',
      'Name',
    ],
    negativeHints: ['parent', 'guardian', 'father', 'mother', 'teacher', 'staff', 'school', 'class'],
    contextHints: ['student', 'pupil', 'learner', 'candidate'],
  },
  {
    key: 'student_email',
    label: 'Student Login Email',
    required: true,
    category: 'Identity & Account',
    dataType: 'email',
    description: 'Primary email for account creation and credential delivery',
    synonyms: [
      'Student Email',
      'Student Gmail',
      'Student Email ID',
      'Email',
      'Email ID',
      'Email Address',
      'E-mail',
      'Gmail',
      'Personal Email',
      'Login Email',
    ],
    negativeHints: ['parent', 'guardian', 'father', 'mother'],
    contextHints: ['student', 'pupil', 'login'],
  },
  {
    key: 'parent_name',
    label: 'Parent / Guardian Name',
    required: true,
    category: 'Guardian & Contact',
    dataType: 'string',
    description: 'Primary parent or guardian name',
    synonyms: [
      'Parent Name',
      'Guardian Name',
      'Father Name',
      'Father/Guardian Name',
      'Parent/Guardian Name',
      'Mother Name',
      'Fathers Name',
      'Parent Full Name',
      'Guardian',
      'Father',
    ],
    contextHints: ['parent', 'guardian', 'father', 'mother'],
  },
  {
    key: 'parent_phone',
    label: 'Parent / Guardian Phone',
    required: true,
    category: 'Guardian & Contact',
    dataType: 'phone',
    description: 'Primary guardian mobile / contact number',
    synonyms: [
      'Guardian Mobile',
      'Parent Contact',
      'Parent Phone',
      'Parent Mobile',
      'Parent Mobile No',
      'Guardian Phone',
      'Guardian Contact',
      'Father Mobile',
      'Father Phone',
      'Mother Mobile',
      'Mobile No',
      'Mobile Number',
      'Contact Number',
      'Phone Number',
      'Phone',
      'Contact',
      'WhatsApp Number',
    ],
    negativeHints: ['emergency', 'alt', 'alternate'],
    contextHints: ['parent', 'guardian', 'father', 'mother', 'mobile'],
  },
  {
    key: 'student_code',
    label: 'Admission / Registration No.',
    required: false,
    category: 'Identity & Account',
    dataType: 'string',
    description: 'Optional institutional registration code (auto-generated if blank)',
    synonyms: [
      'Admission No',
      'Admission Number',
      'Admission ID',
      'Registration Number',
      'Registration ID',
      'Registration No',
      'Reg ID',
      'Reg No',
      'Student Code',
      'Student ID',
      'Scholar No',
      'Scholar Number',
      'GR No',
      'GR Number',
      'Enrollment No',
      'Enrolment No',
      'APAAR ID',
    ],
  },
  {
    key: 'class_grade',
    label: 'Class / Grade',
    required: false,
    category: 'Academic',
    dataType: 'string',
    synonyms: ['Class Name', 'Class', 'Grade', 'Standard', 'Std', 'Class/Grade', 'Course'],
    negativeHints: ['teacher', 'room', 'roll'],
  },
  {
    key: 'section',
    label: 'Section',
    required: false,
    category: 'Academic',
    dataType: 'string',
    synonyms: ['Section', 'Sec', 'Division', 'Div', 'Batch', 'Wing'],
  },
  {
    key: 'class_and_section',
    label: 'Class & Section (Combined)',
    required: false,
    category: 'Academic',
    dataType: 'string',
    virtualGroup: true,
    description: 'Automatically splits combined values such as "Class 10 - A" or "10-B"',
    synonyms: [
      'Class & Section',
      'Class - Section',
      'Class/Section',
      'Class Section',
      'Grade & Section',
      'Grade - Section',
      'Std & Div',
      'Class Sec',
    ],
  },
  {
    key: 'roll_number',
    label: 'Roll Number',
    required: false,
    category: 'Academic',
    dataType: 'string',
    synonyms: ['Roll Number', 'Roll No', 'Roll', 'Class Roll No', 'Exam Roll No'],
  },
  {
    key: 'dob',
    label: 'Date of Birth',
    required: false,
    category: 'Personal Details',
    dataType: 'date',
    synonyms: ['DOB', 'D O B', 'Date of Birth', 'Birth Date', 'Birthdate', 'Student DOB'],
  },
  {
    key: 'gender',
    label: 'Gender',
    required: false,
    category: 'Personal Details',
    dataType: 'enum',
    synonyms: ['Gender', 'Sex', 'M/F'],
  },
  {
    key: 'blood_group',
    label: 'Blood Group',
    required: false,
    category: 'Personal Details',
    dataType: 'string',
    synonyms: ['Blood Group', 'Blood Type', 'BG'],
  },
  {
    key: 'parent_email',
    label: 'Parent Email',
    required: false,
    category: 'Guardian & Contact',
    dataType: 'email',
    synonyms: ['Parent Email', 'Guardian Email', 'Father Email', 'Mother Email', 'Parent Gmail'],
    contextHints: ['parent', 'guardian', 'father', 'mother'],
  },
  {
    key: 'emergency_contact',
    label: 'Emergency Contact',
    required: false,
    category: 'Guardian & Contact',
    dataType: 'phone',
    synonyms: [
      'Emergency Contact',
      'Emergency Phone',
      'Emergency Mobile',
      'Alternate Phone',
      'Alternate Contact',
      'Alt Phone',
    ],
  },
  {
    key: 'address',
    label: 'Home Address',
    required: false,
    category: 'Guardian & Contact',
    dataType: 'string',
    synonyms: [
      'Address',
      'Residential Address',
      'Home Address',
      'Postal Address',
      'Communication Address',
    ],
  },
  {
    key: 'fee_status',
    label: 'Fee Status',
    required: false,
    category: 'Fees & Attendance',
    dataType: 'enum',
    synonyms: ['Fee Status', 'Payment Status', 'Tuition Status'],
  },
  {
    key: 'fee_amount_due',
    label: 'Fee Due Amount',
    required: false,
    category: 'Fees & Attendance',
    dataType: 'number',
    synonyms: ['Fee Due Amount', 'Fee Amount Due', 'Fee Due', 'Balance Fee', 'Pending Fee', 'Amount Due'],
  },
  {
    key: 'fee_amount_paid',
    label: 'Fee Paid Amount',
    required: false,
    category: 'Fees & Attendance',
    dataType: 'number',
    synonyms: ['Fee Paid Amount', 'Fee Amount Paid', 'Fee Paid', 'Paid Amount', 'Amount Paid'],
  },
  {
    key: 'attendance_percentage',
    label: 'Attendance Percentage',
    required: false,
    category: 'Fees & Attendance',
    dataType: 'number',
    synonyms: ['Attendance', 'Attendance Percentage', 'Attendance %', 'Present %'],
  },
];

function normalizeFeeStatusToken(raw: string): string | undefined {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return undefined;
  if (v === 'paid' || v === 'cleared' || v === 'full') return 'paid';
  if (v === 'partial' || v === 'partially paid') return 'partial';
  if (v === 'due' || v === 'pending' || v === 'overdue') return 'due';
  if (v === 'unpaid' || v === 'not paid') return 'unpaid';
  return undefined;
}

export function validateStudentImportRow(
  mappedValues: Partial<Record<StudentImportFieldKey, string>>
): RowTransformResult<NormalizedStudentImportRecord> {
  const issues: ValidationIssue[] = [];

  const fullName = String(mappedValues.full_name ?? '').trim();
  if (!fullName) {
    issues.push({
      fieldKey: 'full_name',
      fieldLabel: 'Student Full Name',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required student full name',
    });
  }

  const studentEmail = normalizeEmailValue(mappedValues.student_email ?? '');
  if (!studentEmail) {
    issues.push({
      fieldKey: 'student_email',
      fieldLabel: 'Student Login Email',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required student email',
    });
  } else if (!isValidEmailFormat(studentEmail)) {
    issues.push({
      fieldKey: 'student_email',
      fieldLabel: 'Student Login Email',
      severity: 'error',
      code: 'INVALID_EMAIL',
      message: `Invalid email format "${studentEmail}"`,
    });
  }

  const parentName = String(mappedValues.parent_name ?? '').trim();
  if (!parentName) {
    issues.push({
      fieldKey: 'parent_name',
      fieldLabel: 'Parent / Guardian Name',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required parent / guardian name',
    });
  }

  const parentPhone = normalizePhoneValue(mappedValues.parent_phone ?? '');
  if (!parentPhone) {
    issues.push({
      fieldKey: 'parent_phone',
      fieldLabel: 'Parent / Guardian Phone',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required parent / guardian phone',
    });
  } else if (!isValidPhoneFormat(parentPhone)) {
    issues.push({
      fieldKey: 'parent_phone',
      fieldLabel: 'Parent / Guardian Phone',
      severity: 'error',
      code: 'INVALID_PHONE',
      message: `Invalid parent / guardian phone "${parentPhone}"`,
    });
  }

  let classGrade = String(mappedValues.class_grade ?? '').trim();
  let section = String(mappedValues.section ?? '').trim();
  const combinedClass = String(mappedValues.class_and_section ?? '').trim();
  if (combinedClass && (!classGrade || !section)) {
    const split = splitCombinedClassAndSection(combinedClass);
    if (!classGrade) classGrade = split.classGrade;
    if (!section) section = split.section;
  } else if (classGrade && !section) {
    const splitFromGrade = splitCombinedClassAndSection(classGrade);
    if (splitFromGrade.section) {
      classGrade = splitFromGrade.classGrade;
      section = splitFromGrade.section;
    }
  }

  if (!classGrade) {
    issues.push({
      fieldKey: 'class_grade',
      fieldLabel: 'Class / Grade',
      severity: 'warning',
      code: 'CLASS_UNASSIGNED',
      message: 'Class / grade is blank; student will require manual class assignment',
    });
  }

  const rawDob = String(mappedValues.dob ?? '').trim();
  const normalizedDob = normalizeDateValue(rawDob);
  if (rawDob && !normalizedDob.valid) {
    issues.push({
      fieldKey: 'dob',
      fieldLabel: 'Date of Birth',
      severity: 'error',
      code: 'INVALID_DATE',
      message: `Unrecognized date of birth "${rawDob}"`,
    });
  }

  const rawParentEmail = normalizeEmailValue(mappedValues.parent_email ?? '');
  if (rawParentEmail && !isValidEmailFormat(rawParentEmail)) {
    issues.push({
      fieldKey: 'parent_email',
      fieldLabel: 'Parent Email',
      severity: 'error',
      code: 'INVALID_EMAIL',
      message: `Invalid parent email "${rawParentEmail}"`,
    });
  }

  const dueRes = normalizeNumericValue(mappedValues.fee_amount_due ?? '');
  if (mappedValues.fee_amount_due && !dueRes.valid) {
    issues.push({
      fieldKey: 'fee_amount_due',
      fieldLabel: 'Fee Due Amount',
      severity: 'error',
      code: 'INVALID_NUMBER',
      message: `Invalid fee due amount "${mappedValues.fee_amount_due}"`,
    });
  } else if (dueRes.value !== null && dueRes.value < 0) {
    issues.push({
      fieldKey: 'fee_amount_due',
      fieldLabel: 'Fee Due Amount',
      severity: 'error',
      code: 'NEGATIVE_NUMBER',
      message: 'Fee due amount cannot be negative',
    });
  }

  const paidRes = normalizeNumericValue(mappedValues.fee_amount_paid ?? '');
  if (mappedValues.fee_amount_paid && !paidRes.valid) {
    issues.push({
      fieldKey: 'fee_amount_paid',
      fieldLabel: 'Fee Paid Amount',
      severity: 'error',
      code: 'INVALID_NUMBER',
      message: `Invalid fee paid amount "${mappedValues.fee_amount_paid}"`,
    });
  } else if (paidRes.value !== null && paidRes.value < 0) {
    issues.push({
      fieldKey: 'fee_amount_paid',
      fieldLabel: 'Fee Paid Amount',
      severity: 'error',
      code: 'NEGATIVE_NUMBER',
      message: 'Fee paid amount cannot be negative',
    });
  }

  const attRes = normalizeNumericValue(mappedValues.attendance_percentage ?? '');
  if (mappedValues.attendance_percentage && !attRes.valid) {
    issues.push({
      fieldKey: 'attendance_percentage',
      fieldLabel: 'Attendance Percentage',
      severity: 'warning',
      code: 'INVALID_NUMBER',
      message: `Ignored invalid attendance value "${mappedValues.attendance_percentage}"`,
    });
  }

  const rawEmergency = normalizePhoneValue(mappedValues.emergency_contact ?? '');
  const feeStatusToken = normalizeFeeStatusToken(mappedValues.fee_status ?? '');
  const clampedAttendance =
    attRes.valid && attRes.value !== null
      ? Math.min(100, Math.max(0, attRes.value))
      : 100;

  return {
    record: {
      student_code: String(mappedValues.student_code ?? '').trim(),
      full_name: fullName,
      student_email: studentEmail,
      class_grade: classGrade,
      section,
      roll_number: String(mappedValues.roll_number ?? '').trim() || null,
      dob: normalizedDob.isoDate,
      gender: normalizeGenderValue(mappedValues.gender ?? ''),
      blood_group: String(mappedValues.blood_group ?? '').trim() || null,
      parent_name: parentName,
      parent_phone: parentPhone,
      parent_email: rawParentEmail || null,
      emergency_contact: rawEmergency || null,
      address: String(mappedValues.address ?? '').trim() || null,
      ...(feeStatusToken ? { fee_status: feeStatusToken } : {}),
      fee_amount_due: dueRes.valid && dueRes.value !== null ? Math.max(0, dueRes.value) : 0,
      fee_amount_paid: paidRes.valid && paidRes.value !== null ? Math.max(0, paidRes.value) : 0,
      attendance_percentage: clampedAttendance,
    },
    issues,
  };
}

export const STUDENT_IMPORT_SCHEMA: ImportModuleSchema<
  StudentImportFieldKey,
  NormalizedStudentImportRecord
> = {
  moduleId: 'student',
  moduleLabel: 'Student Directory Bulk Import',
  maxRows: MAX_IMPORT_ROWS,
  fields: STUDENT_IMPORT_FIELDS,
  requiredFields: [
    { fieldKey: 'full_name', label: 'Student Full Name' },
    { fieldKey: 'student_email', label: 'Student Login Email' },
    { fieldKey: 'parent_name', label: 'Parent / Guardian Name' },
    { fieldKey: 'parent_phone', label: 'Parent / Guardian Phone' },
  ],
  validateRow: (mappedValues) => validateStudentImportRow(mappedValues),
  getDuplicateCheckValues: (record) => [
    ...(record.student_code
      ? [{ key: 'student_code', label: 'Admission / Reg No.', value: record.student_code }]
      : []),
    ...(record.student_email
      ? [{ key: 'student_email', label: 'Student Login Email', value: record.student_email }]
      : []),
  ],
};

export const STUDENT_ALL_KNOWN_ALIASES: readonly string[] = STUDENT_IMPORT_FIELDS.flatMap((field) => [
  field.label,
  ...field.synonyms,
]);
