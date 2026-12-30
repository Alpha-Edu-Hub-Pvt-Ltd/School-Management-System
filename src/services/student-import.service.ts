import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { isValidUUID } from '@/lib/tenant';
import { computeFeeStatus, resolveClassFeeAmount } from '@/lib/feeSync';
import { generateRandomPassword, sendStudentOnboardingEmail } from '@/lib/emailjs';
import { buildCampusLoginId } from '@/lib/campus-login-id';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeGenderValue,
  normalizePhoneValue,
  splitCombinedClassAndSection,
} from '@/lib/import/coercion';
import type {
  BulkStudentImportRowInput,
  StudentPreviewCandidate,
} from '@/lib/validations/student-import';

export interface ImportTenantInfo {
  id: string;
  name: string;
  domain?: string | null;
  nickname?: string | null;
  slug?: string | null;
}

interface TenantClassRow {
  id: string;
  class_grade: string;
  section: string;
  class_label: string | null;
}

interface ExistingStudentIdentityRow {
  id: string;
  full_name: string | null;
  student_code: string | null;
  student_email: string | null;
}

export interface StudentPreviewRowResolution {
  rowNumber: number;
  matchedClassId: string | null;
  matchedClassLabel: string | null;
  resolvedFeeDue: number | null;
  duplicateInDbCode: boolean;
  duplicateInDbEmail: boolean;
  existingStudentName: string | null;
}

export interface PreviewStudentImportResult {
  totalExistingStudents: number;
  availableClassCount: number;
  resolutions: StudentPreviewRowResolution[];
}

export interface BulkEnrolledStudentItem {
  full_name: string;
  student_code: string;
  username: string;
  temporary_password: string;
  delivery_target: string;
  email_dispatched: boolean;
}

export interface SkippedImportStudentItem {
  rowNumber: number;
  full_name: string;
  student_code: string;
  student_email: string;
  reason: string;
}

export interface BulkStudentImportResult {
  success: boolean;
  importedCount: number;
  skippedCount: number;
  emailsSentCount: number;
  results: BulkEnrolledStudentItem[];
  skippedRows: SkippedImportStudentItem[];
  totalReceived: number;
  errors: string[];
  error?: string;
  message: string;
}

interface StudentAccountAccessPayload {
  login_username: string;
  password_hash: string;
  must_change_password: boolean;
  credentials_dispatched: boolean;
  email_dispatched: boolean;
  email_dispatched_at: string | null;
  email_status: string;
  created_at: string;
}

interface ClassLookupIndex {
  byId: Map<string, TenantClassRow>;
  byExactGradeSection: Map<string, TenantClassRow>;
  byCompactGradeSection: Map<string, TenantClassRow>;
  singleSectionByCompactGrade: Map<string, TenantClassRow | null>;
}

function normalizeGradeExact(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeGradeCompact(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^(?:class|grade|std|standard)\s*/i, '')
    .replace(/(\d+)(?:st|nd|rd|th)\b/gi, '$1')
    .replace(/\s+/g, '');
}

function buildClassLookupIndex(classes: TenantClassRow[]): ClassLookupIndex {
  const byId = new Map<string, TenantClassRow>();
  const byExactGradeSection = new Map<string, TenantClassRow>();
  const byCompactGradeSection = new Map<string, TenantClassRow>();
  const singleSectionByCompactGrade = new Map<string, TenantClassRow | null>();

  for (const cls of classes) {
    byId.set(cls.id, cls);
    const exactGrade = normalizeGradeExact(cls.class_grade || '');
    const compactGrade = normalizeGradeCompact(cls.class_grade || '');
    const sec = String(cls.section || '').trim().toUpperCase();

    if (exactGrade) {
      byExactGradeSection.set(`${exactGrade}::${sec}`, cls);
    }
    if (compactGrade) {
      byCompactGradeSection.set(`${compactGrade}::${sec}`, cls);
      if (!singleSectionByCompactGrade.has(compactGrade)) {
        singleSectionByCompactGrade.set(compactGrade, cls);
      } else {
        singleSectionByCompactGrade.set(compactGrade, null);
      }
    }
  }

  return {
    byId,
    byExactGradeSection,
    byCompactGradeSection,
    singleSectionByCompactGrade,
  };
}

function resolveTenantClass(
  index: ClassLookupIndex,
  explicitClassId: string | null,
  rawGrade: string,
  rawSection: string
): {
  classId: string | null;
  classGrade: string;
  section: string;
  label: string | null;
  invalidExplicitClassId: boolean;
} {
  const trimmedExplicit = typeof explicitClassId === 'string' ? explicitClassId.trim() : '';
  if (trimmedExplicit) {
    if (!isValidUUID(trimmedExplicit)) {
      return {
        classId: null,
        classGrade: rawGrade.trim(),
        section: rawSection.trim(),
        label: null,
        invalidExplicitClassId: true,
      };
    }
    const byUuid = index.byId.get(trimmedExplicit);
    if (!byUuid) {
      return {
        classId: null,
        classGrade: rawGrade.trim(),
        section: rawSection.trim(),
        label: null,
        invalidExplicitClassId: true,
      };
    }
    return {
      classId: byUuid.id,
      classGrade: byUuid.class_grade,
      section: byUuid.section,
      label: byUuid.class_label || `${byUuid.class_grade} - ${byUuid.section}`,
      invalidExplicitClassId: false,
    };
  }

  let cleanGrade = rawGrade.trim();
  let cleanSection = rawSection.trim();
  if (cleanGrade && !cleanSection) {
    const split = splitCombinedClassAndSection(cleanGrade);
    if (split.section) {
      cleanGrade = split.classGrade;
      cleanSection = split.section;
    }
  }
  const secUpper = cleanSection.toUpperCase();

  if (cleanGrade) {
    const exact = index.byExactGradeSection.get(`${normalizeGradeExact(cleanGrade)}::${secUpper}`);
    if (exact) {
      return {
        classId: exact.id,
        classGrade: exact.class_grade,
        section: exact.section,
        label: exact.class_label || `${exact.class_grade} - ${exact.section}`,
        invalidExplicitClassId: false,
      };
    }

    const compactGrade = normalizeGradeCompact(cleanGrade);
    if (compactGrade) {
      const compactMatch = index.byCompactGradeSection.get(`${compactGrade}::${secUpper}`);
      if (compactMatch) {
        return {
          classId: compactMatch.id,
          classGrade: compactMatch.class_grade,
          section: compactMatch.section,
          label: compactMatch.class_label || `${compactMatch.class_grade} - ${compactMatch.section}`,
          invalidExplicitClassId: false,
        };
      }

      if (!secUpper) {
        const soleClass = index.singleSectionByCompactGrade.get(compactGrade);
        if (soleClass) {
          return {
            classId: soleClass.id,
            classGrade: soleClass.class_grade,
            section: soleClass.section,
            label: soleClass.class_label || `${soleClass.class_grade} - ${soleClass.section}`,
            invalidExplicitClassId: false,
          };
        }
      }
    }
  }

  return {
    classId: null,
    classGrade: cleanGrade,
    section: cleanSection,
    label: null,
    invalidExplicitClassId: false,
  };
}

async function loadTenantImportContext(instId: string): Promise<{
  classIndex: ClassLookupIndex;
  availableClassCount: number;
  existingByCode: Map<string, ExistingStudentIdentityRow>;
  existingByEmail: Map<string, ExistingStudentIdentityRow>;
  totalExistingStudents: number;
}> {
  const [classes, existingStudents] = await Promise.all([
    query<TenantClassRow>(
      `SELECT id, class_grade, section, class_label
       FROM institutional_classes
       WHERE institution_id = $1 AND COALESCE(is_active, true) = true
       ORDER BY class_grade ASC, section ASC;`,
      [instId]
    ),
    query<ExistingStudentIdentityRow>(
      `SELECT id, full_name, student_code, student_email
       FROM institutional_students
       WHERE institution_id = $1 AND deleted_at IS NULL;`,
      [instId]
    ),
  ]);

  const existingByCode = new Map<string, ExistingStudentIdentityRow>();
  const existingByEmail = new Map<string, ExistingStudentIdentityRow>();

  for (const stu of existingStudents) {
    const codeKey = String(stu.student_code || '').trim().toLowerCase();
    const emailKey = String(stu.student_email || '').trim().toLowerCase();
    if (codeKey && !existingByCode.has(codeKey)) existingByCode.set(codeKey, stu);
    if (emailKey && !existingByEmail.has(emailKey)) existingByEmail.set(emailKey, stu);
  }

  return {
    classIndex: buildClassLookupIndex(classes),
    availableClassCount: classes.length,
    existingByCode,
    existingByEmail,
    totalExistingStudents: existingStudents.length,
  };
}

/**
 * Resolves tenant class IDs, class fee defaults, and existing active student duplicates
 * for Smart Template Importer preflight preview without writing any DB records.
 */
export async function previewStudentImportBatch(
  instId: string,
  rows: StudentPreviewCandidate[]
): Promise<PreviewStudentImportResult> {
  const ctx = await loadTenantImportContext(instId);
  const feeCache = new Map<string, number | null>();
  const resolutions: StudentPreviewRowResolution[] = [];

  for (const row of rows) {
    const matchedClass = resolveTenantClass(
      ctx.classIndex,
      null,
      row.class_grade ?? '',
      row.section ?? ''
    );

    const codeKey = String(row.student_code ?? '').trim().toLowerCase();
    const emailKey = String(row.student_email ?? '').trim().toLowerCase();
    const codeMatch = codeKey ? ctx.existingByCode.get(codeKey) : undefined;
    const emailMatch = emailKey ? ctx.existingByEmail.get(emailKey) : undefined;

    let resolvedFeeDue: number | null =
      typeof row.fee_amount_due === 'number' ? row.fee_amount_due : null;
    const feePaid = typeof row.fee_amount_paid === 'number' ? row.fee_amount_paid : 0;

    if ((resolvedFeeDue === null || resolvedFeeDue === 0) && feePaid === 0 && (matchedClass.classId || matchedClass.classGrade)) {
      const feeKey = `${matchedClass.classId ?? ''}::${matchedClass.classGrade.toLowerCase()}`;
      let cachedFee = feeCache.get(feeKey);
      if (cachedFee === undefined) {
        cachedFee = await resolveClassFeeAmount({
          instId,
          classId: matchedClass.classId,
          classGrade: matchedClass.classGrade,
        });
        feeCache.set(feeKey, cachedFee);
      }
      if (cachedFee && cachedFee > 0) {
        resolvedFeeDue = cachedFee;
      }
    }

    resolutions.push({
      rowNumber: row.rowNumber,
      matchedClassId: matchedClass.classId,
      matchedClassLabel: matchedClass.label,
      resolvedFeeDue,
      duplicateInDbCode: Boolean(codeMatch),
      duplicateInDbEmail: Boolean(emailMatch),
      existingStudentName: codeMatch?.full_name || emailMatch?.full_name || null,
    });
  }

  return {
    totalExistingStudents: ctx.totalExistingStudents,
    availableClassCount: ctx.availableClassCount,
    resolutions,
  };
}

/**
 * Unified tenant-scoped student bulk ingestion service shared by Smart Template Importer
 * and manual batch onboarding (`/institution/students/onboard`).
 */
export async function bulkImportStudents(params: {
  instId: string;
  tenant: ImportTenantInfo;
  actorName: string;
  actorEmail: string;
  students: BulkStudentImportRowInput[];
  onDuplicate: 'skip' | 'error';
}): Promise<BulkStudentImportResult> {
  const { instId, tenant, actorName, actorEmail, students, onDuplicate } = params;

  const yearPrefix = new Date().getFullYear().toString().slice(-2);
  const [countRes, ctx] = await Promise.all([
    query<{ cnt: number; max_num: number | null }>(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(
                MAX(
                  CASE
                    WHEN student_code ~ $2 THEN SUBSTRING(student_code FROM LENGTH($3) + 1)::int
                    ELSE NULL
                  END
                ),
                100
              ) AS max_num
       FROM institutional_students
       WHERE institution_id = $1;`,
      [instId, `^${yearPrefix}[0-9]+$`, yearPrefix]
    ),
    loadTenantImportContext(instId),
  ]);

  let currentNum = Math.max(
    parseInt(String(countRes[0]?.cnt ?? 0), 10) + 100,
    parseInt(String(countRes[0]?.max_num ?? 100), 10)
  );

  const feeCache = new Map<string, number | null>();
  const batchSeenCodes = new Set<string>();
  const batchSeenEmails = new Set<string>();

  if (onDuplicate === 'error') {
    const preErrors: string[] = [];
    const preCodes = new Set<string>();
    const preEmails = new Set<string>();

    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      const rowNumber = i + 1;
      const fullName = String(s.full_name || s.name || '').trim();
      if (!fullName) {
        preErrors.push(`Row ${rowNumber}: Missing student name`);
        continue;
      }

      const studentEmail = normalizeEmailValue(s.student_email || s.email || s.gmail || '');
      const parentName = String(s.parent_name || s.guardian_name || '').trim();
      const parentPhone = normalizePhoneValue(s.parent_phone || s.phone || '');

      if (!studentEmail || !parentName || !parentPhone) {
        preErrors.push(
          `Row ${rowNumber}: Missing required permanent fields (full_name, student_email, parent_name, parent_phone)`
        );
        continue;
      }
      if (!isValidEmailFormat(studentEmail)) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Invalid student email "${studentEmail}"`);
        continue;
      }
      if (!isValidPhoneFormat(parentPhone)) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Invalid parent phone "${parentPhone}"`);
        continue;
      }

      const explicitCode = String(s.student_code || s.registration_id || '').trim();
      const explicitCodeLower = explicitCode.toLowerCase();
      if (explicitCodeLower && (ctx.existingByCode.has(explicitCodeLower) || preCodes.has(explicitCodeLower))) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Registration ID "${explicitCode}" already exists`);
        continue;
      }
      if (ctx.existingByEmail.has(studentEmail) || preEmails.has(studentEmail)) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Email "${studentEmail}" is already registered in this institution`);
        continue;
      }

      const rawDob = String(s.dob || s.date_of_birth || '').trim();
      const normalizedDob = normalizeDateValue(rawDob);
      if (rawDob && !normalizedDob.valid) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Invalid date of birth "${rawDob}"`);
        continue;
      }

      const normalizedParentEmail = normalizeEmailValue(s.parent_email || '');
      if (normalizedParentEmail && !isValidEmailFormat(normalizedParentEmail)) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Invalid parent email "${normalizedParentEmail}"`);
        continue;
      }

      const resolvedClass = resolveTenantClass(
        ctx.classIndex,
        s.class_id ?? null,
        String(s.class_grade || s.class || ''),
        String(s.section || '')
      );
      if (resolvedClass.invalidExplicitClassId) {
        preErrors.push(`Row ${rowNumber} (${fullName}): Selected class does not belong to this institution`);
        continue;
      }

      if (explicitCodeLower) preCodes.add(explicitCodeLower);
      preEmails.add(studentEmail);
    }

    if (preErrors.length > 0) {
      return {
        success: false,
        importedCount: 0,
        skippedCount: 0,
        emailsSentCount: 0,
        results: [],
        skippedRows: [],
        totalReceived: students.length,
        errors: preErrors.slice(0, 20),
        error: preErrors[0],
        message: preErrors[0],
      };
    }
  }

  let insertedCount = 0;
  let skippedCount = 0;
  let emailsSentCount = 0;
  const errors: string[] = [];
  const results: BulkEnrolledStudentItem[] = [];
  const skippedRows: SkippedImportStudentItem[] = [];
  let invalidatedClassCache = false;

  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    const rowNumber = i + 1;
    const fullName = String(s.full_name || s.name || '').trim();
    if (!fullName) {
      errors.push(`Row ${rowNumber}: Missing student name`);
      continue;
    }

    const studentEmail = normalizeEmailValue(s.student_email || s.email || s.gmail || '');
    const parentName = String(s.parent_name || s.guardian_name || '').trim();
    const parentPhone = normalizePhoneValue(s.parent_phone || s.phone || '');

    if (!studentEmail || !parentName || !parentPhone) {
      errors.push(
        `Row ${rowNumber}: Missing required permanent fields (full_name, student_email, parent_name, parent_phone)`
      );
      continue;
    }

    if (!isValidEmailFormat(studentEmail)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid student email "${studentEmail}"`);
      continue;
    }

    if (!isValidPhoneFormat(parentPhone)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid parent phone "${parentPhone}"`);
      continue;
    }

    const explicitCode = String(s.student_code || s.registration_id || '').trim();
    const explicitCodeLower = explicitCode.toLowerCase();

    if (explicitCodeLower && (ctx.existingByCode.has(explicitCodeLower) || batchSeenCodes.has(explicitCodeLower))) {
      const reason = `Registration ID "${explicitCode}" already exists`;
      if (onDuplicate === 'skip') {
        skippedCount++;
        skippedRows.push({
          rowNumber,
          full_name: fullName,
          student_code: explicitCode,
          student_email: studentEmail,
          reason,
        });
      } else {
        errors.push(`Row ${rowNumber} (${fullName}): ${reason}`);
      }
      continue;
    }

    if (ctx.existingByEmail.has(studentEmail) || batchSeenEmails.has(studentEmail)) {
      const reason = `Email "${studentEmail}" is already registered in this institution`;
      if (onDuplicate === 'skip') {
        skippedCount++;
        skippedRows.push({
          rowNumber,
          full_name: fullName,
          student_code: explicitCode || 'Auto',
          student_email: studentEmail,
          reason,
        });
      } else {
        errors.push(`Row ${rowNumber} (${fullName}): ${reason}`);
      }
      continue;
    }

    const rawDob = String(s.dob || s.date_of_birth || '').trim();
    const normalizedDob = normalizeDateValue(rawDob);
    if (rawDob && !normalizedDob.valid) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid date of birth "${rawDob}"`);
      continue;
    }

    const normalizedParentEmail = normalizeEmailValue(s.parent_email || '');
    if (normalizedParentEmail && !isValidEmailFormat(normalizedParentEmail)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid parent email "${normalizedParentEmail}"`);
      continue;
    }

    const resolvedClass = resolveTenantClass(
      ctx.classIndex,
      s.class_id ?? null,
      String(s.class_grade || s.class || ''),
      String(s.section || '')
    );
    if (resolvedClass.invalidExplicitClassId) {
      errors.push(`Row ${rowNumber} (${fullName}): Selected class does not belong to this institution`);
      continue;
    }

    let studentCode = explicitCode;
    if (!studentCode) {
      do {
        currentNum++;
        studentCode = `${yearPrefix}${currentNum}`;
      } while (
        ctx.existingByCode.has(studentCode.toLowerCase()) ||
        batchSeenCodes.has(studentCode.toLowerCase())
      );
    }

    const rollNumber = String(s.roll_number || s.roll_no || '').trim() || null;
    const gender = normalizeGenderValue(s.gender || '');
    const bloodGroup = s.blood_group || null;
    const emergencyContact = normalizePhoneValue(s.emergency_contact || '') || parentPhone;
    const address = s.address || null;
    const feeAmountPaid = Math.max(0, Number(s.fee_amount_paid ?? 0) || 0);
    let feeAmountDue = Math.max(0, Number(s.fee_amount_due ?? 0) || 0);

    if (feeAmountDue === 0 && feeAmountPaid === 0 && (resolvedClass.classId || resolvedClass.classGrade)) {
      const feeKey = `${resolvedClass.classId ?? ''}::${resolvedClass.classGrade.toLowerCase()}`;
      let classFee = feeCache.get(feeKey);
      if (classFee === undefined) {
        classFee = await resolveClassFeeAmount({
          instId,
          classId: resolvedClass.classId,
          classGrade: resolvedClass.classGrade,
        });
        feeCache.set(feeKey, classFee);
      }
      if (classFee && classFee > 0) {
        feeAmountDue = classFee;
      }
    }

    const feeStatus = s.fee_status
      ? String(s.fee_status).toLowerCase()
      : computeFeeStatus({ feeAmountDue, feeAmountPaid });
    const rawAttendance = Number(s.attendance_percentage ?? s.attendance ?? 100);
    const attendance = Number.isFinite(rawAttendance)
      ? Math.min(100, Math.max(0, rawAttendance))
      : 100;

    const rawPassword = s.password || generateRandomPassword(10);
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const loginUsername = buildCampusLoginId(studentCode, tenant);

    const accountAccess: StudentAccountAccessPayload = {
      login_username: loginUsername,
      password_hash: passwordHash,
      must_change_password: true,
      credentials_dispatched: false,
      email_dispatched: false,
      email_dispatched_at: null,
      email_status: 'pending',
      created_at: new Date().toISOString(),
    };

    try {
      const insertRes = await query<{ id: string }>(
        `
        INSERT INTO institutional_students (
          institution_id, student_code, full_name, student_email, class_id, class_grade, section,
          roll_number, dob, gender, blood_group, parent_name, parent_phone, parent_email,
          emergency_contact, address, fee_status, fee_amount_due, fee_amount_paid,
          fee_history, grievances, remarks, attendance_percentage, status, account_access, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17, $18, $19,
          '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $20, 'active', $21, NOW(), NOW()
        ) RETURNING id;
        `,
        [
          instId,
          studentCode,
          fullName,
          studentEmail,
          resolvedClass.classId,
          resolvedClass.classGrade,
          resolvedClass.section,
          rollNumber,
          normalizedDob.isoDate,
          gender,
          bloodGroup,
          parentName,
          parentPhone,
          normalizedParentEmail || null,
          emergencyContact,
          address,
          feeStatus,
          feeAmountDue,
          feeAmountPaid,
          attendance,
          JSON.stringify(accountAccess),
        ]
      );

      if (resolvedClass.classId) {
        invalidatedClassCache = true;
      }

      const insertedId = insertRes[0]?.id;
      insertedCount++;
      batchSeenCodes.add(studentCode.toLowerCase());
      batchSeenEmails.add(studentEmail);
      const createdIdentity = {
        id: insertedId || '',
        full_name: fullName,
        student_code: studentCode,
        student_email: studentEmail,
      };
      ctx.existingByCode.set(studentCode.toLowerCase(), createdIdentity);
      ctx.existingByEmail.set(studentEmail, createdIdentity);

      const deliveryTarget = studentEmail || normalizedParentEmail || '';
      if (
        deliveryTarget &&
        deliveryTarget.includes('@') &&
        !deliveryTarget.endsWith('@student.alphaeduhub.com')
      ) {
        try {
          const emailRes = await sendStudentOnboardingEmail({
            toName: fullName,
            toEmail: deliveryTarget,
            username: loginUsername,
            password: rawPassword,
            registrationNumber: studentCode,
            institutionName: tenant.name,
            classGrade: resolvedClass.classGrade || undefined,
            section: resolvedClass.section || undefined,
            rollNumber: rollNumber || undefined,
            parentName,
          });

          if (emailRes.success) {
            emailsSentCount++;
            accountAccess.credentials_dispatched = true;
            accountAccess.email_dispatched = true;
            accountAccess.email_dispatched_at = new Date().toISOString();
            accountAccess.email_status = 'delivered';
          } else {
            accountAccess.email_status = emailRes.message;
          }

          if (insertedId) {
            await query(
              `UPDATE institutional_students SET account_access = $1 WHERE id = $2 AND institution_id = $3;`,
              [JSON.stringify(accountAccess), insertedId, instId]
            );
          }
        } catch (emailErr: unknown) {
          console.error(`Email dispatch error for student ${fullName}:`, emailErr);
        }
      }

      results.push({
        full_name: fullName,
        student_code: studentCode,
        username: loginUsername,
        temporary_password: rawPassword,
        delivery_target: deliveryTarget || 'Saved in Database',
        email_dispatched: accountAccess.email_dispatched,
      });
    } catch (insertErr: unknown) {
      const msg = insertErr instanceof Error ? insertErr.message : 'Insert failed';
      errors.push(`Row ${rowNumber} (${fullName}): ${msg}`);
    }
  }

  await query(
    `UPDATE institutions
     SET student_count = (SELECT COUNT(*) FROM institutional_students WHERE institution_id = $1 AND deleted_at IS NULL)
     WHERE id = $1;`,
    [instId]
  );

  invalidateCache(`api_institution_students_${instId}`);
  invalidateCache(`api_institution_data_${instId}`);
  invalidateCache('api_institution_students');
  invalidateCache('api_institution_data');
  invalidateCache('api_dashboard');
  if (invalidatedClassCache) {
    invalidateCache('api_institution_classes_');
  }

  await logSecurityEvent({
    actorName: actorName || 'Institutional Administrator',
    actorEmail: actorEmail || tenant.domain || 'admin@institution.edu.in',
    action: 'BULK_IMPORT_STUDENTS',
    entity: 'institutional_students',
    details: `[${instId}] Bulk imported ${insertedCount} students into ${tenant.name} (skipped: ${skippedCount}, errors: ${errors.length})`,
    ciaPillar: 'INTEGRITY',
    institutionId: instId,
  });

  return {
    success: true,
    importedCount: insertedCount,
    skippedCount,
    emailsSentCount,
    results: results.slice(0, 50),
    skippedRows: skippedRows.slice(0, 50),
    totalReceived: students.length,
    errors: errors.slice(0, 20),
    message:
      skippedCount > 0
        ? `Successfully enrolled ${insertedCount} students (${skippedCount} duplicates skipped, ${emailsSentCount} credentials dispatched).`
        : `Successfully enrolled ${insertedCount} students into the institutional directory (${emailsSentCount} credentials dispatched via Gmail).`,
  };
}
