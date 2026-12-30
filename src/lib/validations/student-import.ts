import { z } from 'zod';
import { MAX_IMPORT_ROWS } from '@/lib/excel';

export const MAX_STUDENT_IMPORT_ROWS = MAX_IMPORT_ROWS;

const optionalTrimmedString = (maxLen: number) =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return undefined;
      const str = String(val).trim();
      return str === '' ? undefined : str.slice(0, maxLen);
    })
    .optional();

const optionalNonNegativeNumber = () =>
  z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .superRefine((val, ctx) => {
      if (val === null || val === undefined) return;
      if (typeof val === 'string' && val.trim() === '') return;
      const parsed = typeof val === 'number' ? val : Number(String(val).replace(/[₹$,\s]/g, ''));
      if (!Number.isFinite(parsed) || parsed < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Numeric fee and attendance values must be valid non-negative numbers',
        });
      }
    })
    .transform((val) => {
      if (val === null || val === undefined) return undefined;
      if (typeof val === 'string' && val.trim() === '') return undefined;
      return typeof val === 'number' ? val : Number(String(val).replace(/[₹$,\s]/g, ''));
    })
    .optional();

/**
 * Boundary validation schema for rows accepted by POST /api/institution/students/bulk-upload.
 * Preserves compatibility with manual batch onboarding (`/institution/students/onboard`)
 * while strictly validating fields mapped by the Smart Template Importer.
 */
export const BulkStudentImportRowSchema = z.object({
  full_name: optionalTrimmedString(255),
  name: optionalTrimmedString(255),
  student_code: optionalTrimmedString(80),
  registration_id: optionalTrimmedString(80),
  student_email: optionalTrimmedString(255),
  email: optionalTrimmedString(255),
  gmail: optionalTrimmedString(255),
  class_id: optionalTrimmedString(64),
  class_grade: optionalTrimmedString(50),
  class: optionalTrimmedString(50),
  section: optionalTrimmedString(20),
  roll_number: optionalTrimmedString(50),
  roll_no: optionalTrimmedString(50),
  dob: optionalTrimmedString(32),
  date_of_birth: optionalTrimmedString(32),
  gender: optionalTrimmedString(32),
  blood_group: optionalTrimmedString(16),
  parent_name: optionalTrimmedString(255),
  guardian_name: optionalTrimmedString(255),
  parent_phone: optionalTrimmedString(50),
  phone: optionalTrimmedString(50),
  parent_email: optionalTrimmedString(255),
  emergency_contact: optionalTrimmedString(100),
  address: optionalTrimmedString(1000),
  fee_status: optionalTrimmedString(32),
  fee_amount_due: optionalNonNegativeNumber(),
  fee_amount_paid: optionalNonNegativeNumber(),
  attendance_percentage: optionalNonNegativeNumber(),
  attendance: optionalNonNegativeNumber(),
  password: optionalTrimmedString(128),
});

export const BulkStudentImportPayloadSchema = z
  .object({
    students: z
      .array(BulkStudentImportRowSchema)
      .min(1, 'No student records provided for import')
      .max(MAX_STUDENT_IMPORT_ROWS, `A maximum of ${MAX_STUDENT_IMPORT_ROWS} records can be imported per request`),
    onDuplicate: z.enum(['skip', 'error']).optional().default('skip'),
    sourceFormat: z.enum(['manual', 'smart_importer']).optional().default('manual'),
  })
  .strict();

export const StudentPreviewCandidateSchema = z.object({
  rowNumber: z.number().int().positive().max(MAX_STUDENT_IMPORT_ROWS + 100),
  student_code: optionalTrimmedString(80),
  student_email: optionalTrimmedString(255),
  class_grade: optionalTrimmedString(50),
  section: optionalTrimmedString(20),
  fee_amount_due: optionalNonNegativeNumber(),
  fee_amount_paid: optionalNonNegativeNumber(),
});

export const StudentImportPreviewPayloadSchema = z
  .object({
    rows: z
      .array(StudentPreviewCandidateSchema)
      .min(1, 'At least one row is required for preview')
      .max(MAX_STUDENT_IMPORT_ROWS, `Preview supports up to ${MAX_STUDENT_IMPORT_ROWS} rows at a time`),
  })
  .strict();

export type BulkStudentImportRowInput = z.infer<typeof BulkStudentImportRowSchema>;
export type BulkStudentImportPayload = z.infer<typeof BulkStudentImportPayloadSchema>;
export type StudentPreviewCandidate = z.infer<typeof StudentPreviewCandidateSchema>;
export type StudentImportPreviewPayload = z.infer<typeof StudentImportPreviewPayloadSchema>;
