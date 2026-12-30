import { z } from 'zod';
import { MAX_IMPORT_ROWS } from '@/lib/excel';

export const MAX_STAFF_IMPORT_ROWS = MAX_IMPORT_ROWS;

const optionalTrimmedString = (maxLen: number) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return undefined;
      const str = String(val).trim();
      return str === '' ? undefined : str.slice(0, maxLen);
    })
    .optional();

const optionalNonNegativeSalary = () =>
  z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .superRefine((val, ctx) => {
      if (val === null || val === undefined) return;
      if (typeof val === 'string' && val.trim() === '') return;
      const parsed =
        typeof val === 'number' ? val : Number(String(val).replace(/[₹$,\s]/g, ''));
      if (!Number.isFinite(parsed) || parsed < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Monthly salary must be a valid non-negative number',
        });
      }
    })
    .transform((val) => {
      if (val === null || val === undefined) return undefined;
      if (typeof val === 'string' && val.trim() === '') return undefined;
      return typeof val === 'number'
        ? val
        : Number(String(val).replace(/[₹$,\s]/g, ''));
    })
    .optional();

/**
 * Strict boundary validation schema for POST /api/institution/staff/bulk-upload.
 * Supports both Smart Staff Importer canonical fields and legacy fixed-header / batch UI keys.
 * Unknown tenant/security properties (e.g. institutionId, institution_id) are stripped unless explicitly disallowed on the outer payload.
 */
export const BulkStaffImportRowSchema = z
  .object({
    full_name: optionalTrimmedString(255),
    name: optionalTrimmedString(255),
    'Full Name': optionalTrimmedString(255),

    email: optionalTrimmedString(255),
    gmail: optionalTrimmedString(255),
    Gmail: optionalTrimmedString(255),
    'Personal Email': optionalTrimmedString(255),
    Email: optionalTrimmedString(255),

    phone: optionalTrimmedString(50),
    Phone: optionalTrimmedString(50),
    contact: optionalTrimmedString(50),

    staff_code: optionalTrimmedString(80),
    'Staff Code': optionalTrimmedString(80),
    registration_number: optionalTrimmedString(80),
    'Registration Number': optionalTrimmedString(80),
    employee_id: optionalTrimmedString(80),

    designation: optionalTrimmedString(100),
    Designation: optionalTrimmedString(100),
    designation_id: optionalTrimmedString(64),

    department: optionalTrimmedString(100),
    Department: optionalTrimmedString(100),

    staff_type: optionalTrimmedString(100),
    'Staff Type': optionalTrimmedString(100),

    portal_role: optionalTrimmedString(50),
    explicit_portal_role: optionalTrimmedString(50),
    'Portal Role': optionalTrimmedString(50),

    employment_type: optionalTrimmedString(100),
    'Employment Type': optionalTrimmedString(100),

    reporting_to: optionalTrimmedString(100),
    'Reporting To': optionalTrimmedString(100),

    monthly_salary: optionalNonNegativeSalary(),
    salary: optionalNonNegativeSalary(),
    'Monthly Salary': optionalNonNegativeSalary(),

    date_joined: optionalTrimmedString(32),
    joining_date: optionalTrimmedString(32),
    'Date of Joining': optionalTrimmedString(32),

    dob: optionalTrimmedString(32),
    DOB: optionalTrimmedString(32),
    'Date of Birth': optionalTrimmedString(32),

    gender: optionalTrimmedString(32),
    Gender: optionalTrimmedString(32),

    qualification: optionalTrimmedString(255),
    qualifications: optionalTrimmedString(255),
    address: optionalTrimmedString(1000),
    emergency_contact: optionalTrimmedString(50),
    blood_group: optionalTrimmedString(16),
    homeroom_class_id: optionalTrimmedString(64),
    password: optionalTrimmedString(128),
  });

export const BulkStaffImportPayloadSchema = z
  .object({
    staffMembers: z
      .array(BulkStaffImportRowSchema)
      .min(1, 'No faculty records provided for import.')
      .max(
        MAX_STAFF_IMPORT_ROWS,
        `A maximum of ${MAX_STAFF_IMPORT_ROWS} records can be imported per request.`
      ),
    onDuplicate: z.enum(['skip', 'error']).optional().default('skip'),
    sourceFormat: z.enum(['manual', 'smart_importer']).optional().default('manual'),
  })
  .strict();

export const StaffPreviewCandidateSchema = z
  .object({
    rowNumber: z.number().int().positive().max(MAX_STAFF_IMPORT_ROWS + 100),
    staff_code: optionalTrimmedString(80),
    email: optionalTrimmedString(255),
    designation: optionalTrimmedString(100),
    department: optionalTrimmedString(100),
    staff_type: optionalTrimmedString(100),
    portal_role: optionalTrimmedString(50),
    monthly_salary: optionalNonNegativeSalary(),
  })
  .strict();

export const StaffImportPreviewPayloadSchema = z
  .object({
    rows: z
      .array(StaffPreviewCandidateSchema)
      .min(1, 'At least one row is required for preview')
      .max(
        MAX_STAFF_IMPORT_ROWS,
        `Preview supports up to ${MAX_STAFF_IMPORT_ROWS} rows at a time`
      ),
  })
  .strict();

export type BulkStaffImportRowInput = z.infer<typeof BulkStaffImportRowSchema>;
export type BulkStaffImportPayload = z.infer<typeof BulkStaffImportPayloadSchema>;
export type StaffPreviewCandidate = z.infer<typeof StaffPreviewCandidateSchema>;
export type StaffImportPreviewPayload = z.infer<typeof StaffImportPreviewPayloadSchema>;
