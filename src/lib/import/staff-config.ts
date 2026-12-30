import { MAX_IMPORT_ROWS } from '@/lib/excel';
import {
  normalizeStaffPortalRole,
  type StaffPortalRole,
} from '@/lib/auth/portal-roles';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeGenderValue,
  normalizeNumericValue,
  normalizePhoneValue,
} from '@/lib/import/coercion';
import type {
  ImportFieldDefinition,
  ImportModuleSchema,
  RowTransformResult,
  ValidationIssue,
} from '@/lib/import/types';

export type StaffImportFieldKey =
  | 'full_name'
  | 'email'
  | 'phone'
  | 'staff_code'
  | 'designation'
  | 'department'
  | 'staff_type'
  | 'portal_role'
  | 'monthly_salary'
  | 'date_joined'
  | 'dob'
  | 'gender'
  | 'qualification'
  | 'address'
  | 'employment_type'
  | 'reporting_to'
  | 'emergency_contact'
  | 'blood_group';

export interface NormalizedStaffImportRecord {
  staff_code: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  staff_type: string;
  portal_role: StaffPortalRole;
  explicit_portal_role: string | null;
  monthly_salary: number;
  date_joined: string | null;
  dob: string | null;
  gender: string | null;
  qualification: string | null;
  address: string | null;
  employment_type: string;
  reporting_to: string;
  emergency_contact: string | null;
  blood_group: string | null;
}

const EXPLICIT_ROLE_TOKENS = new Set([
  'TEACHER',
  'FACULTY',
  'FINANCE',
  'ACCOUNTANT',
  'ACCOUNTS',
  'ADMISSIONS',
  'ADMISSION',
  'EXAM_CONTROLLER',
  'EXAM',
  'EXAMINATION',
  'OPERATIONS',
  'CAMPUS_OPS',
  'LIBRARIAN',
  'DRIVER',
  'CONDUCTOR',
  'TRANSPORT',
]);

export function isRecognizedPortalRoleToken(raw: string): boolean {
  const token = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return token === '' || EXPLICIT_ROLE_TOKENS.has(token);
}

export function isPlausibleCatalogLabel(value: string, maxLen = 100): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > maxLen) return false;
  if (/[<>]/.test(trimmed)) return false;
  // Purely numeric IDs or punctuation without letters are not valid department/designation labels
  if (/^\d+$/.test(trimmed)) return false;
  return /[a-zA-Z]/.test(trimmed);
}

export const STAFF_IMPORT_FIELDS: readonly ImportFieldDefinition<StaffImportFieldKey>[] = [
  {
    key: 'full_name',
    label: 'Full Name',
    required: true,
    category: 'Identity & Account',
    dataType: 'string',
    description: 'Legal full name stored in full_name',
    synonyms: [
      'Full Name',
      'Employee Name',
      'Staff Name',
      'Faculty Name',
      'Teacher Name',
      'Name of Employee',
      'Name of Staff',
      'Name of Faculty',
      'Staff Full Name',
      'Emp Name',
      'Member Name',
      'Name',
    ],
    negativeHints: [
      'school',
      'institution',
      'department',
      'company',
      'emergency',
      'reporting',
      'father',
      'mother',
      'spouse',
    ],
    contextHints: ['employee', 'staff', 'faculty', 'teacher', 'personal'],
  },
  {
    key: 'email',
    label: 'Email Address',
    required: true,
    category: 'Identity & Account',
    dataType: 'email',
    description: 'Primary personal/official email for credential delivery',
    synonyms: [
      'Email',
      'Gmail',
      'Email Address',
      'Official Email',
      'Work Email',
      'Personal Email',
      'Personal Gmail',
      'Staff Email',
      'Faculty Email',
      'Employee Email',
      'E-mail',
      'Email ID',
      'Mail ID',
      'Work Mail',
    ],
    negativeHints: ['parent', 'guardian', 'student', 'emergency', 'recovery'],
    contextHints: ['employee', 'staff', 'faculty', 'work', 'official', 'personal'],
  },
  {
    key: 'phone',
    label: 'Phone / Mobile',
    required: true,
    category: 'Identity & Account',
    dataType: 'phone',
    description: 'Primary mobile or contact number',
    synonyms: [
      'Phone',
      'Mobile',
      'Contact Number',
      'Mobile Number',
      'Mobile No',
      'Phone Number',
      'Phone No',
      'Contact No',
      'Cell Number',
      'WhatsApp Number',
      'Personal Mobile',
    ],
    negativeHints: ['emergency', 'alt', 'alternate', 'parent', 'guardian', 'office'],
    contextHints: ['employee', 'staff', 'faculty', 'mobile', 'contact'],
  },
  {
    key: 'staff_code',
    label: 'Employee / Staff ID',
    required: false,
    category: 'Identity & Account',
    dataType: 'string',
    description: 'Optional institutional registration code (auto-generated if blank)',
    synonyms: [
      'Employee ID',
      'Staff ID',
      'Employee Code',
      'Staff Code',
      'Emp ID',
      'Emp Code',
      'Registration Number',
      'Registration No',
      'Reg ID',
      'Reg No',
      'Faculty ID',
      'Faculty Code',
    ],
    negativeHints: ['student', 'pan', 'aadhar', 'aadhaar', 'pf', 'uan', 'tax'],
  },
  {
    key: 'designation',
    label: 'Designation / Job Title',
    required: false,
    category: 'Role & Employment',
    dataType: 'string',
    synonyms: [
      'Designation',
      'Job Title',
      'Position',
      'Job Role',
      'Post',
      'Role Title',
      'Cadre',
      'Rank',
    ],
    negativeHints: ['student', 'portal', 'access', 'class'],
  },
  {
    key: 'department',
    label: 'Department / Division',
    required: false,
    category: 'Role & Employment',
    dataType: 'string',
    synonyms: [
      'Department',
      'Division',
      'Dept',
      'Subject',
      'Primary Subject',
      'Academic Department',
      'Faculty Department',
      'Section Division',
      'Wing',
    ],
    negativeHints: ['student', 'fee', 'class'],
  },
  {
    key: 'staff_type',
    label: 'Staff Category',
    required: false,
    category: 'Role & Employment',
    dataType: 'enum',
    synonyms: [
      'Staff Type',
      'Employee Type',
      'Staff Category',
      'Faculty Type',
      'Teaching / Non-Teaching',
    ],
    negativeHints: ['employment', 'contract'],
  },
  {
    key: 'portal_role',
    label: 'Portal Access Role',
    required: false,
    category: 'Role & Employment',
    dataType: 'enum',
    synonyms: ['Portal Role', 'Access Role', 'System Role', 'Module Role'],
    negativeHints: ['job', 'title'],
  },
  {
    key: 'monthly_salary',
    label: 'Monthly Salary',
    required: false,
    category: 'Compensation & Dates',
    dataType: 'number',
    synonyms: [
      'Salary',
      'Monthly Salary',
      'Pay',
      'Basic Pay',
      'Gross Salary',
      'Compensation',
      'CTC',
      'Remuneration',
      'Wages',
      'Salary INR',
    ],
    negativeHints: ['fee', 'tuition', 'deduction', 'tax'],
  },
  {
    key: 'date_joined',
    label: 'Date of Joining',
    required: false,
    category: 'Compensation & Dates',
    dataType: 'date',
    synonyms: [
      'Date of Joining',
      'Joining Date',
      'DOJ',
      'D O J',
      'Start Date',
      'Hire Date',
      'Appointment Date',
      'Joined On',
    ],
    negativeHints: ['birth', 'dob', 'resign', 'exit'],
  },
  {
    key: 'dob',
    label: 'Date of Birth',
    required: false,
    category: 'Personal Details',
    dataType: 'date',
    synonyms: ['Date of Birth', 'DOB', 'D O B', 'Birth Date', 'Birthdate', 'Staff DOB'],
    negativeHints: ['join', 'doj', 'hire'],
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
    key: 'qualification',
    label: 'Qualification / Education',
    required: false,
    category: 'Role & Employment',
    dataType: 'string',
    synonyms: [
      'Qualification',
      'Qualifications',
      'Education',
      'Degree',
      'Highest Qualification',
      'Academic Qualification',
    ],
  },
  {
    key: 'address',
    label: 'Address',
    required: false,
    category: 'Personal Details',
    dataType: 'string',
    synonyms: [
      'Address',
      'Residential Address',
      'Home Address',
      'Current Address',
      'Permanent Address',
      'Postal Address',
    ],
  },
  {
    key: 'employment_type',
    label: 'Employment Type',
    required: false,
    category: 'Role & Employment',
    dataType: 'string',
    synonyms: [
      'Employment Type',
      'Work Type',
      'Contract Type',
      'Tenure',
      'Full/Part Time',
    ],
  },
  {
    key: 'reporting_to',
    label: 'Reporting To',
    required: false,
    category: 'Role & Employment',
    dataType: 'string',
    synonyms: ['Reporting To', 'Reports To', 'Supervisor', 'Manager', 'HOD', 'Reporting Authority'],
  },
  {
    key: 'emergency_contact',
    label: 'Emergency Contact',
    required: false,
    category: 'Personal Details',
    dataType: 'phone',
    synonyms: [
      'Emergency Contact',
      'Emergency Phone',
      'Emergency Mobile',
      'Alternate Phone',
      'Alternate Contact',
    ],
  },
  {
    key: 'blood_group',
    label: 'Blood Group',
    required: false,
    category: 'Personal Details',
    dataType: 'string',
    synonyms: ['Blood Group', 'Blood Type', 'BG'],
  },
];

export function validateStaffImportRow(
  mappedValues: Partial<Record<StaffImportFieldKey, string>>
): RowTransformResult<NormalizedStaffImportRecord> {
  const issues: ValidationIssue[] = [];

  const fullName = String(mappedValues.full_name ?? '').trim();
  if (!fullName) {
    issues.push({
      fieldKey: 'full_name',
      fieldLabel: 'Full Name',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required staff full name',
    });
  }

  const email = normalizeEmailValue(mappedValues.email ?? '');
  if (!email) {
    issues.push({
      fieldKey: 'email',
      fieldLabel: 'Email Address',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required email address',
    });
  } else if (!isValidEmailFormat(email)) {
    issues.push({
      fieldKey: 'email',
      fieldLabel: 'Email Address',
      severity: 'error',
      code: 'INVALID_EMAIL',
      message: `Invalid email format "${email}"`,
    });
  }

  const phone = normalizePhoneValue(mappedValues.phone ?? '');
  if (!phone) {
    issues.push({
      fieldKey: 'phone',
      fieldLabel: 'Phone / Mobile',
      severity: 'error',
      code: 'REQUIRED_MISSING',
      message: 'Missing required phone number',
    });
  } else if (!isValidPhoneFormat(phone)) {
    issues.push({
      fieldKey: 'phone',
      fieldLabel: 'Phone / Mobile',
      severity: 'error',
      code: 'INVALID_PHONE',
      message: `Invalid phone number "${phone}"`,
    });
  }

  const rawSalary = String(mappedValues.monthly_salary ?? '').trim();
  const salaryRes = normalizeNumericValue(rawSalary);
  if (rawSalary && (!salaryRes.valid || salaryRes.value === null)) {
    issues.push({
      fieldKey: 'monthly_salary',
      fieldLabel: 'Monthly Salary',
      severity: 'error',
      code: 'INVALID_NUMBER',
      message: `Invalid monthly salary "${rawSalary}"`,
    });
  } else if (salaryRes.value !== null && salaryRes.value < 0) {
    issues.push({
      fieldKey: 'monthly_salary',
      fieldLabel: 'Monthly Salary',
      severity: 'error',
      code: 'NEGATIVE_NUMBER',
      message: 'Monthly salary cannot be negative',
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
      message: `Invalid date of birth "${rawDob}"`,
    });
  } else if (normalizedDob.isoDate && normalizedDob.isoDate > new Date().toISOString().slice(0, 10)) {
    issues.push({
      fieldKey: 'dob',
      fieldLabel: 'Date of Birth',
      severity: 'error',
      code: 'INVALID_DATE',
      message: `Date of birth "${normalizedDob.isoDate}" cannot be in the future`,
    });
  }

  const rawJoining = String(mappedValues.date_joined ?? '').trim();
  const normalizedJoining = normalizeDateValue(rawJoining);
  if (rawJoining && !normalizedJoining.valid) {
    issues.push({
      fieldKey: 'date_joined',
      fieldLabel: 'Date of Joining',
      severity: 'error',
      code: 'INVALID_DATE',
      message: `Invalid joining date "${rawJoining}"`,
    });
  } else if (
    normalizedDob.isoDate &&
    normalizedJoining.isoDate &&
    normalizedJoining.isoDate <= normalizedDob.isoDate
  ) {
    issues.push({
      fieldKey: 'date_joined',
      fieldLabel: 'Date of Joining',
      severity: 'error',
      code: 'INVALID_DATE',
      message: 'Joining date must be after date of birth',
    });
  }

  const rawDesignation = String(mappedValues.designation ?? '').trim();
  if (rawDesignation && !isPlausibleCatalogLabel(rawDesignation, 100)) {
    issues.push({
      fieldKey: 'designation',
      fieldLabel: 'Designation / Job Title',
      severity: 'error',
      code: 'INVALID_DESIGNATION',
      message: `Invalid designation "${rawDesignation}"`,
    });
  }

  const rawDepartment = String(mappedValues.department ?? '').trim();
  if (rawDepartment && !isPlausibleCatalogLabel(rawDepartment, 100)) {
    issues.push({
      fieldKey: 'department',
      fieldLabel: 'Department / Division',
      severity: 'error',
      code: 'INVALID_DEPARTMENT',
      message: `Invalid department "${rawDepartment}"`,
    });
  }

  const rawPortalRole = String(mappedValues.portal_role ?? '').trim();
  if (rawPortalRole && !isRecognizedPortalRoleToken(rawPortalRole)) {
    issues.push({
      fieldKey: 'portal_role',
      fieldLabel: 'Portal Access Role',
      severity: 'error',
      code: 'INVALID_PORTAL_ROLE',
      message: `Unrecognized portal role "${rawPortalRole}"`,
    });
  }

  const rawEmergency = normalizePhoneValue(mappedValues.emergency_contact ?? '');
  if (rawEmergency && !isValidPhoneFormat(rawEmergency)) {
    issues.push({
      fieldKey: 'emergency_contact',
      fieldLabel: 'Emergency Contact',
      severity: 'warning',
      code: 'INVALID_PHONE',
      message: `Unrecognized emergency contact "${rawEmergency}"`,
    });
  }

  const staffType = String(mappedValues.staff_type ?? '').trim() || 'Teacher';
  const designation = rawDesignation || 'Teacher';
  const department = rawDepartment || 'General';
  const portalRole = normalizeStaffPortalRole(
    rawPortalRole || undefined,
    staffType,
    designation
  );

  return {
    record: {
      staff_code: String(mappedValues.staff_code ?? '').trim(),
      full_name: fullName,
      email,
      phone,
      designation,
      department,
      staff_type: staffType,
      portal_role: portalRole,
      explicit_portal_role: rawPortalRole || null,
      monthly_salary: salaryRes.valid && salaryRes.value !== null ? Math.max(0, salaryRes.value) : 0,
      date_joined: normalizedJoining.isoDate,
      dob: normalizedDob.isoDate,
      gender: normalizeGenderValue(mappedValues.gender ?? ''),
      qualification: String(mappedValues.qualification ?? '').trim() || null,
      address: String(mappedValues.address ?? '').trim() || null,
      employment_type: String(mappedValues.employment_type ?? '').trim() || 'Full-time',
      reporting_to: String(mappedValues.reporting_to ?? '').trim() || 'Principal',
      emergency_contact: rawEmergency || null,
      blood_group: String(mappedValues.blood_group ?? '').trim() || null,
    },
    issues,
  };
}

export const STAFF_IMPORT_SCHEMA: ImportModuleSchema<
  StaffImportFieldKey,
  NormalizedStaffImportRecord
> = {
  moduleId: 'staff',
  moduleLabel: 'Staff & Faculty Smart Import',
  maxRows: MAX_IMPORT_ROWS,
  fields: STAFF_IMPORT_FIELDS,
  requiredFields: [
    { fieldKey: 'full_name', label: 'Full Name' },
    { fieldKey: 'email', label: 'Email Address' },
    { fieldKey: 'phone', label: 'Phone / Mobile' },
  ],
  validateRow: (mappedValues) => validateStaffImportRow(mappedValues),
  getDuplicateCheckValues: (record) => [
    ...(record.staff_code
      ? [{ key: 'staff_code', label: 'Employee / Staff ID', value: record.staff_code }]
      : []),
    ...(record.email
      ? [{ key: 'email', label: 'Email Address', value: record.email }]
      : []),
  ],
};

export const STAFF_ALL_KNOWN_ALIASES: readonly string[] = STAFF_IMPORT_FIELDS.flatMap((field) => [
  field.label,
  ...field.synonyms,
]);
