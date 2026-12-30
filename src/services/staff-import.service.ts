import bcrypt from 'bcryptjs';
import { fallbackOnOptionalError, getDbPool, query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { isValidUUID } from '@/lib/tenant';
import { normalizeStaffPortalRole, type StaffPortalRole } from '@/lib/auth/portal-roles';
import {
  formatTeacherUsername,
  generateRandomPassword,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';
import { formatStaffCode, getNextGlobalStaffSequence } from '@/lib/staffCodes';
import {
  isValidEmailFormat,
  isValidPhoneFormat,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeGenderValue,
  normalizeNumericValue,
  normalizePhoneValue,
} from '@/lib/import/coercion';
import {
  isPlausibleCatalogLabel,
  isRecognizedPortalRoleToken,
} from '@/lib/import/staff-config';
import type {
  BulkStaffImportRowInput,
  StaffPreviewCandidate,
} from '@/lib/validations/staff-import';
import type { ImportTenantInfo } from '@/services/student-import.service';

interface ExistingStaffIdentityRow {
  id: string;
  full_name: string | null;
  staff_code: string | null;
  email: string | null;
}

interface TenantDesignationRow {
  id: string;
  name: string;
  staff_type: string | null;
  department: string | null;
}

interface TenantHomeroomClassRow {
  id: string;
  class_grade: string;
  section: string;
  class_label: string | null;
  room_number: string | null;
  homeroom_teacher_id: string | null;
}

export interface StaffPreviewRowResolution {
  rowNumber: number;
  duplicateInDbCode: boolean;
  duplicateInDbEmail: boolean;
  existingStaffName: string | null;
  matchedDesignation: string | null;
  hasDesignationCatalog: boolean;
  designationInCatalog: boolean;
  matchedDepartment: string | null;
  departmentInCatalog: boolean;
  resolvedPortalRole: StaffPortalRole;
}

export interface PreviewStaffImportResult {
  totalExistingStaff: number;
  hasDesignationCatalog: boolean;
  availableDesignationCount: number;
  availableDepartmentCount: number;
  resolutions: StaffPreviewRowResolution[];
}

export interface BulkImportedStaffItem {
  full_name: string;
  email: string;
  username: string;
  registration_number: string;
  temporary_password: string;
  portal_role: StaffPortalRole;
  email_dispatched: boolean;
  email_message: string;
}

export interface SkippedImportStaffItem {
  rowNumber: number;
  full_name: string;
  staff_code: string;
  email: string;
  reason: string;
}

export interface BulkStaffImportResult {
  success: boolean;
  totalProcessed: number;
  insertedCount: number;
  skippedCount: number;
  emailsSentCount: number;
  errors?: string[];
  error?: string;
  message: string;
  results: BulkImportedStaffItem[];
  skippedRows: SkippedImportStaffItem[];
}

const STANDARD_DEPARTMENTS = [
  'general',
  'mathematics',
  'science',
  'physics',
  'chemistry',
  'biology',
  'english',
  'hindi',
  'kannada',
  'social studies',
  'computer science',
  'accounts',
  'accounts & billing',
  'finance',
  'admissions',
  'admissions & enrolment',
  'examinations',
  'examination cell',
  'operations',
  'transport',
  'library',
  'physical education',
  'administration',
  'academic instruction',
];

async function loadTenantStaffImportContext(instId: string): Promise<{
  existingByCode: Map<string, ExistingStaffIdentityRow>;
  existingByEmail: Map<string, ExistingStaffIdentityRow>;
  designationsById: Map<string, TenantDesignationRow>;
  designationsByName: Map<string, TenantDesignationRow>;
  departmentsByName: Map<string, string>;
  classesById: Map<string, TenantHomeroomClassRow>;
  totalExistingStaff: number;
}> {
  const [existingStaff, designations, subjects, classes] = await Promise.all([
    query<ExistingStaffIdentityRow>(
      `SELECT id, full_name, staff_code, LOWER(email) AS email
       FROM institutional_staff
       WHERE institution_id = $1;`,
      [instId]
    ),
    query<TenantDesignationRow>(
      `SELECT id, TRIM(name) AS name, staff_type, department
       FROM institutional_designations
       WHERE institution_id = $1 AND is_active = true;`,
      [instId]
    ).catch(fallbackOnOptionalError<TenantDesignationRow[]>([])),
    query<{ name: string }>(
      `SELECT DISTINCT TRIM(name) AS name
       FROM institutional_subjects
       WHERE institution_id = $1 AND is_active = true AND TRIM(COALESCE(name, '')) <> '';`,
      [instId]
    ).catch(fallbackOnOptionalError<{ name: string }[]>([])),
    query<TenantHomeroomClassRow>(
      `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
       FROM institutional_classes
       WHERE institution_id = $1 AND COALESCE(is_active, true) = true;`,
      [instId]
    ).catch(fallbackOnOptionalError<TenantHomeroomClassRow[]>([])),
  ]);

  const existingByCode = new Map<string, ExistingStaffIdentityRow>();
  const existingByEmail = new Map<string, ExistingStaffIdentityRow>();
  const departmentsByName = new Map<string, string>();

  for (const std of STANDARD_DEPARTMENTS) {
    departmentsByName.set(std, std.replace(/\b\w/g, (c) => c.toUpperCase()));
  }

  for (const row of existingStaff) {
    const codeKey = String(row.staff_code || '').trim().toLowerCase();
    const emailKey = String(row.email || '').trim().toLowerCase();
    if (codeKey && !existingByCode.has(codeKey)) existingByCode.set(codeKey, row);
    if (emailKey && !existingByEmail.has(emailKey)) existingByEmail.set(emailKey, row);
  }

  for (const sub of subjects) {
    const clean = String(sub.name || '').trim();
    if (clean) departmentsByName.set(clean.toLowerCase(), clean);
  }

  const designationsById = new Map<string, TenantDesignationRow>();
  const designationsByName = new Map<string, TenantDesignationRow>();
  for (const d of designations) {
    designationsById.set(d.id, d);
    const key = String(d.name || '').trim().toLowerCase();
    if (key) designationsByName.set(key, d);
    if (d.department) {
      const dept = d.department.trim();
      if (dept) departmentsByName.set(dept.toLowerCase(), dept);
    }
  }

  const classesById = new Map<string, TenantHomeroomClassRow>();
  for (const c of classes) {
    classesById.set(c.id, c);
  }

  return {
    existingByCode,
    existingByEmail,
    designationsById,
    designationsByName,
    departmentsByName,
    classesById,
    totalExistingStaff: existingStaff.length,
  };
}

/**
 * Resolves tenant DB duplicates, portal roles, and department/designation catalog
 * alignment for Smart Staff Template Importer preview without modifying DB state.
 */
export async function previewStaffImportBatch(
  instId: string,
  rows: StaffPreviewCandidate[]
): Promise<PreviewStaffImportResult> {
  const ctx = await loadTenantStaffImportContext(instId);
  const hasDesignationCatalog = ctx.designationsByName.size > 0;
  const resolutions: StaffPreviewRowResolution[] = [];

  for (const row of rows) {
    const codeKey = String(row.staff_code ?? '').trim().toLowerCase();
    const emailKey = normalizeEmailValue(row.email ?? '');
    const codeMatch = codeKey ? ctx.existingByCode.get(codeKey) : undefined;
    const emailMatch = emailKey ? ctx.existingByEmail.get(emailKey) : undefined;

    const rawDesignation = String(row.designation ?? '').trim();
    const desigMatch = rawDesignation
      ? ctx.designationsByName.get(rawDesignation.toLowerCase())
      : undefined;

    const rawDepartment = String(row.department ?? '').trim();
    const deptMatch = rawDepartment
      ? ctx.departmentsByName.get(rawDepartment.toLowerCase())
      : undefined;

    const resolvedPortalRole = normalizeStaffPortalRole(
      row.portal_role,
      row.staff_type,
      desigMatch?.name || rawDesignation
    );

    resolutions.push({
      rowNumber: row.rowNumber,
      duplicateInDbCode: Boolean(codeMatch),
      duplicateInDbEmail: Boolean(emailMatch),
      existingStaffName: codeMatch?.full_name || emailMatch?.full_name || null,
      matchedDesignation: desigMatch?.name ?? null,
      hasDesignationCatalog,
      designationInCatalog: !hasDesignationCatalog || !rawDesignation || Boolean(desigMatch),
      matchedDepartment: deptMatch ?? null,
      departmentInCatalog: !rawDepartment || Boolean(deptMatch),
      resolvedPortalRole,
    });
  }

  return {
    totalExistingStaff: ctx.totalExistingStaff,
    hasDesignationCatalog,
    availableDesignationCount: ctx.designationsByName.size,
    availableDepartmentCount: ctx.departmentsByName.size,
    resolutions,
  };
}

interface PreparedStaffRow {
  rowNumber: number;
  fullName: string;
  personalEmail: string;
  phone: string;
  staffCode: string;
  isManualCode: boolean;
  loginUsername: string;
  rawPassword: string;
  designation: string;
  staffType: string;
  resolvedPortalRole: StaffPortalRole;
  department: string;
  employmentType: string;
  reportingTo: string;
  monthlySalary: number;
  dateJoined: string | null;
  personalDetails: Record<string, unknown>;
  employmentDetails: Record<string, unknown>;
  academicDuties: Record<string, unknown>;
  homeroomClass: TenantHomeroomClassRow | null;
  accountAccess: Record<string, unknown>;
}

/**
 * Shared tenant-scoped staff bulk ingestion service consumed by Smart Staff Template Importer,
 * legacy fixed-header uploads, and batch manual onboarding (`/institution/staff/onboard`).
 */
export async function bulkImportStaff(params: {
  instId: string;
  tenant: ImportTenantInfo;
  actorName: string;
  actorEmail: string;
  staffMembers: BulkStaffImportRowInput[];
  onDuplicate: 'skip' | 'error';
}): Promise<BulkStaffImportResult> {
  const { instId, tenant, actorName, actorEmail, staffMembers, onDuplicate } = params;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [ctx, initialSeq] = await Promise.all([
    loadTenantStaffImportContext(instId),
    getNextGlobalStaffSequence(),
  ]);

  let nextSeq = initialSeq;
  const seenCodes = new Set<string>(ctx.existingByCode.keys());
  const seenEmails = new Set<string>(ctx.existingByEmail.keys());
  const claimedHomerooms = new Set<string>();

  const errors: string[] = [];
  const skippedRows: SkippedImportStaffItem[] = [];
  const preparedRows: PreparedStaffRow[] = [];

  for (let i = 0; i < staffMembers.length; i++) {
    const row = staffMembers[i];
    const rowNumber = i + 1;

    const fullName = String(
      row.full_name || row['Full Name'] || row.name || ''
    ).trim();
    if (!fullName) {
      errors.push(`Row ${rowNumber}: Missing faculty full name.`);
      continue;
    }

    const personalEmail = normalizeEmailValue(
      String(
        row.email ||
          row['Gmail'] ||
          row['Personal Email'] ||
          row['Email'] ||
          row.gmail ||
          ''
      )
    );
    if (!personalEmail) {
      errors.push(`Row ${rowNumber} (${fullName}): Missing personal email / Gmail address.`);
      continue;
    }
    if (!isValidEmailFormat(personalEmail)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid email address "${personalEmail}".`);
      continue;
    }
    if (seenEmails.has(personalEmail)) {
      const reason = `Email "${personalEmail}" is already registered in this institution.`;
      if (onDuplicate === 'skip') {
        skippedRows.push({
          rowNumber,
          full_name: fullName,
          staff_code: String(row.staff_code || row.registration_number || row['Registration Number'] || row.employee_id || 'Auto').trim(),
          email: personalEmail,
          reason,
        });
      }
      errors.push(`Row ${rowNumber} (${fullName}): ${reason}`);
      continue;
    }

    const providedRegNo = String(
      row.registration_number ||
        row['Registration Number'] ||
        row.staff_code ||
        row['Staff Code'] ||
        row.employee_id ||
        ''
    ).trim();

    if (providedRegNo && seenCodes.has(providedRegNo.toLowerCase())) {
      const reason = `Registration ID "${providedRegNo}" already exists in this institution.`;
      if (onDuplicate === 'skip') {
        skippedRows.push({
          rowNumber,
          full_name: fullName,
          staff_code: providedRegNo,
          email: personalEmail,
          reason,
        });
      }
      errors.push(`Row ${rowNumber} (${fullName}): ${reason}`);
      continue;
    }

    const phone = normalizePhoneValue(
      String(row.phone || row['Phone'] || row.contact || '')
    );
    if (!phone) {
      errors.push(`Row ${rowNumber} (${fullName}): Missing phone number.`);
      continue;
    }
    if (!isValidPhoneFormat(phone)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid phone number "${phone}".`);
      continue;
    }

    const rawSalary = row.monthly_salary ?? row['Monthly Salary'] ?? row.salary;
    let monthlySalary = 0;
    if (rawSalary !== undefined && rawSalary !== null && String(rawSalary).trim() !== '') {
      const parsedSalary = normalizeNumericValue(String(rawSalary));
      if (!parsedSalary.valid || parsedSalary.value === null || parsedSalary.value < 0) {
        errors.push(`Row ${rowNumber} (${fullName}): Invalid monthly salary "${String(rawSalary)}".`);
        continue;
      }
      monthlySalary = parsedSalary.value;
    }

    const rawDob = String(row.dob || row['DOB'] || row['Date of Birth'] || '').trim();
    const parsedDob = normalizeDateValue(rawDob);
    if (rawDob && !parsedDob.valid) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid date of birth "${rawDob}".`);
      continue;
    }
    if (parsedDob.isoDate && parsedDob.isoDate > todayIso) {
      errors.push(`Row ${rowNumber} (${fullName}): Date of birth "${parsedDob.isoDate}" cannot be in the future.`);
      continue;
    }

    const rawJoined = String(
      row.date_joined || row.joining_date || row['Date of Joining'] || ''
    ).trim();
    const parsedJoined = normalizeDateValue(rawJoined);
    if (rawJoined && !parsedJoined.valid) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid joining date "${rawJoined}".`);
      continue;
    }
    if (parsedDob.isoDate && parsedJoined.isoDate && parsedJoined.isoDate <= parsedDob.isoDate) {
      errors.push(`Row ${rowNumber} (${fullName}): Joining date must be after date of birth.`);
      continue;
    }

    const rawPortalRole = String(row.portal_role || row['Portal Role'] || '').trim();
    if (rawPortalRole && !isRecognizedPortalRoleToken(rawPortalRole)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid portal role "${rawPortalRole}".`);
      continue;
    }

    const rawDesigId = row.designation_id ? String(row.designation_id).trim() : '';
    let matchedDesigFromId: TenantDesignationRow | undefined;
    if (rawDesigId) {
      if (!isValidUUID(rawDesigId)) {
        errors.push(`Row ${rowNumber} (${fullName}): Invalid designation reference.`);
        continue;
      }
      matchedDesigFromId = ctx.designationsById.get(rawDesigId);
      if (!matchedDesigFromId) {
        errors.push(`Row ${rowNumber} (${fullName}): Selected designation does not belong to this institution.`);
        continue;
      }
    }

    const rawDesignation = String(
      matchedDesigFromId?.name || row.designation || row['Designation'] || ''
    ).trim();
    if (rawDesignation && !isPlausibleCatalogLabel(rawDesignation, 100)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid designation "${rawDesignation}".`);
      continue;
    }

    const rawDepartment = String(row.department || row['Department'] || '').trim();
    if (rawDepartment && !isPlausibleCatalogLabel(rawDepartment, 100)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid department "${rawDepartment}".`);
      continue;
    }

    const rawEmergency = normalizePhoneValue(String(row.emergency_contact || ''));
    if (rawEmergency && !isValidPhoneFormat(rawEmergency)) {
      errors.push(`Row ${rowNumber} (${fullName}): Invalid emergency contact "${rawEmergency}".`);
      continue;
    }

    const rawHomeroomId = row.homeroom_class_id ? String(row.homeroom_class_id).trim() : '';
    let homeroomClass: TenantHomeroomClassRow | null = null;
    if (rawHomeroomId) {
      if (!isValidUUID(rawHomeroomId)) {
        errors.push(`Row ${rowNumber} (${fullName}): Invalid homeroom class identifier.`);
        continue;
      }
      const clsMatch = ctx.classesById.get(rawHomeroomId);
      if (!clsMatch) {
        errors.push(`Row ${rowNumber} (${fullName}): Selected homeroom class does not belong to this institution.`);
        continue;
      }
      if (clsMatch.homeroom_teacher_id || claimedHomerooms.has(clsMatch.id)) {
        errors.push(`Row ${rowNumber} (${fullName}): Homeroom class "${clsMatch.class_label || `${clsMatch.class_grade} - ${clsMatch.section}`}" already has a homeroom teacher.`);
        continue;
      }
      homeroomClass = clsMatch;
    }

    const canonicalDesig = rawDesignation
      ? ctx.designationsByName.get(rawDesignation.toLowerCase())?.name ?? rawDesignation
      : 'Teacher';
    const canonicalDept = rawDepartment
      ? ctx.departmentsByName.get(rawDepartment.toLowerCase()) ?? rawDepartment
      : matchedDesigFromId?.department || 'General';
    const staffType =
      String(row.staff_type || row['Staff Type'] || matchedDesigFromId?.staff_type || '').trim() ||
      'Teacher';
    const resolvedPortalRole = normalizeStaffPortalRole(
      rawPortalRole || undefined,
      staffType,
      canonicalDesig
    );
    const employmentType =
      String(row.employment_type || row['Employment Type'] || 'Full-time').trim() || 'Full-time';
    const reportingTo =
      String(row.reporting_to || row['Reporting To'] || '').trim() || 'Principal';

    const isManualCode = Boolean(providedRegNo);
    let staffCode = providedRegNo || formatStaffCode(nextSeq++);
    while (!isManualCode && seenCodes.has(staffCode.toLowerCase())) {
      staffCode = formatStaffCode(nextSeq++);
    }
    const loginUsername = formatTeacherUsername(staffCode, tenant);
    const rawPassword = String(row.password || '').trim() || generateRandomPassword(10);

    const gender = normalizeGenderValue(String(row.gender || row['Gender'] || ''));
    const qualification = String(row.qualification || row.qualifications || '').trim() || null;
    const address = String(row.address || '').trim() || null;
    const bloodGroup = String(row.blood_group || '').trim() || null;

    const personalDetails: Record<string, unknown> = {
      ...(parsedDob.isoDate ? { dob: parsedDob.isoDate } : {}),
      ...(gender ? { gender } : {}),
      ...(bloodGroup ? { blood_group: bloodGroup } : {}),
      ...(rawEmergency ? { emergency_contact: rawEmergency } : {}),
      ...(address ? { address } : {}),
    };
    const employmentDetails: Record<string, unknown> = {
      ...(qualification ? { qualifications: qualification } : {}),
    };
    const academicDuties: Record<string, unknown> = homeroomClass
      ? {
          homeroomClassId: homeroomClass.id,
          homeroomClass:
            homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
          roomNumber: homeroomClass.room_number || null,
        }
      : {};

    seenCodes.add(staffCode.toLowerCase());
    seenEmails.add(personalEmail);
    if (homeroomClass) claimedHomerooms.add(homeroomClass.id);

    preparedRows.push({
      rowNumber,
      fullName,
      personalEmail,
      phone,
      staffCode,
      isManualCode,
      loginUsername,
      rawPassword,
      designation: canonicalDesig,
      staffType,
      resolvedPortalRole,
      department: canonicalDept,
      employmentType,
      reportingTo,
      monthlySalary,
      dateJoined: parsedJoined.isoDate,
      personalDetails,
      employmentDetails,
      academicDuties,
      homeroomClass,
      accountAccess: {},
    });
  }

  // Under all-or-nothing mode (`error`), abort cleanly with 0 DB mutations if ANY row failed validation
  if (onDuplicate === 'error' && errors.length > 0) {
    return {
      success: false,
      totalProcessed: staffMembers.length,
      insertedCount: 0,
      skippedCount: 0,
      emailsSentCount: 0,
      errors: errors.slice(0, 20),
      error: errors[0],
      message: errors[0],
      results: [],
      skippedRows: [],
    };
  }

  // Hash passwords before opening any DB transaction to minimize lock duration
  const nowIso = new Date().toISOString();
  for (const item of preparedRows) {
    const passwordHash = await bcrypt.hash(item.rawPassword, 12);
    item.accountAccess = {
      login_username: item.loginUsername,
      password_hash: passwordHash,
      must_change_password: true,
      credentials_dispatched: false,
      email_dispatched: false,
      email_dispatched_at: null,
      created_at: nowIso,
    };
  }

  const insertedRecords: Array<{ prepared: PreparedStaffRow; id: string }> = [];
  let invalidatedClassCache = false;

  const insertSinglePrepared = async (
    item: PreparedStaffRow,
    execQuery: <T = Record<string, unknown>>(sql: string, values?: unknown[]) => Promise<T[]>
  ) => {
    let staffCode = item.staffCode;
    let loginUsername = item.loginUsername;
    const accessPayload = { ...item.accountAccess };
    let insertedId = '';

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await execQuery<{ id: string }>(
          `
          INSERT INTO institutional_staff (
            institution_id, staff_code, full_name, email, phone, designation,
            staff_type, portal_role, department, employment_type, reporting_to, monthly_salary,
            date_joined, personal_details, employment_details, academic_duties, account_access, status
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11, $12,
            COALESCE($13::date, CURRENT_DATE), $14::jsonb, $15::jsonb, $16::jsonb, $17, 'active'
          )
          RETURNING id;
          `,
          [
            instId,
            staffCode,
            item.fullName,
            item.personalEmail,
            item.phone,
            item.designation,
            item.staffType,
            item.resolvedPortalRole,
            item.department,
            item.employmentType,
            item.reportingTo,
            item.monthlySalary,
            item.dateJoined,
            JSON.stringify(item.personalDetails),
            JSON.stringify(item.employmentDetails),
            JSON.stringify(item.academicDuties),
            JSON.stringify(accessPayload),
          ]
        );
        insertedId = res[0]?.id || '';
        item.staffCode = staffCode;
        item.loginUsername = loginUsername;
        item.accountAccess = accessPayload;
        break;
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505' && !item.isManualCode && attempt < 4) {
          nextSeq = Math.max(nextSeq, await getNextGlobalStaffSequence());
          staffCode = formatStaffCode(nextSeq++);
          loginUsername = formatTeacherUsername(staffCode, tenant);
          accessPayload.login_username = loginUsername;
          continue;
        }
        throw err;
      }
    }

    if (item.homeroomClass && insertedId) {
      await execQuery(
        `UPDATE institutional_classes
         SET homeroom_teacher_id = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3 AND homeroom_teacher_id IS NULL;`,
        [insertedId, item.homeroomClass.id, instId]
      );
      invalidatedClassCache = true;
    }

    return insertedId;
  };

  const pool = getDbPool() as {
    connect?: () => Promise<{
      query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
      release: () => void;
    }>;
  };

  if (onDuplicate === 'error' && preparedRows.length > 0 && typeof pool?.connect === 'function') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const clientQuery = async <T = Record<string, unknown>>(text: string, values?: unknown[]) => {
        const r = await client.query(text, values);
        return r.rows as T[];
      };

      for (const item of preparedRows) {
        const insertedId = await insertSinglePrepared(item, clientQuery);
        insertedRecords.push({ prepared: item, id: insertedId });
      }

      await client.query(
        `UPDATE institutions
         SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
         WHERE id = $1;`,
        [instId]
      );
      await client.query('COMMIT');
    } catch (txErr: unknown) {
      await client.query('ROLLBACK').catch(() => {});
      const pgErr = txErr as { code?: string };
      const friendly =
        pgErr?.code === '23505'
          ? 'Duplicate faculty registration ID or email encountered during atomic import. No records were created.'
          : 'Atomic faculty import failed cleanly without partial database changes.';
      return {
        success: false,
        totalProcessed: staffMembers.length,
        insertedCount: 0,
        skippedCount: 0,
        emailsSentCount: 0,
        errors: [friendly],
        error: friendly,
        message: friendly,
        results: [],
        skippedRows: [],
      };
    } finally {
      client.release();
    }
  } else {
    for (const item of preparedRows) {
      try {
        const insertedId = await insertSinglePrepared(item, query);
        insertedRecords.push({ prepared: item, id: insertedId });
      } catch (rowErr: unknown) {
        const pgErr = rowErr as { code?: string };
        if (pgErr?.code === '23505') {
          errors.push(
            `Row ${item.rowNumber} (${item.fullName}): Registration ID "${item.staffCode}" already exists in this institution.`
          );
        } else {
          console.error(`Bulk staff onboarding row ${item.rowNumber} error:`, rowErr);
          errors.push(`Row ${item.rowNumber} (${item.fullName}): Failed to save faculty record.`);
        }
      }
    }

    if (insertedRecords.length > 0) {
      await query(
        `UPDATE institutions
         SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
         WHERE id = $1;`,
        [instId]
      );
    }
  }

  // Dispatch onboarding emails post-commit so rolled-back batches never notify users
  let emailsSentCount = 0;
  const results: BulkImportedStaffItem[] = [];

  for (const { prepared: item, id: insertedId } of insertedRecords) {
    let emailSuccess = false;
    let emailMessage = 'Saved';
    try {
      const emailRes = await sendFacultyOnboardingEmail({
        toName: item.fullName,
        toEmail: item.personalEmail,
        username: item.loginUsername,
        password: item.rawPassword,
        registrationNumber: item.staffCode,
        institutionName: tenant.name,
        designation: item.designation,
        department: item.department,
        portalRole: item.resolvedPortalRole,
      });
      emailSuccess = emailRes.success;
      emailMessage = emailRes.message;

      if (emailRes.success && insertedId) {
        emailsSentCount++;
        const nextAccess = {
          ...item.accountAccess,
          credentials_dispatched: true,
          email_dispatched: true,
          email_dispatched_at: new Date().toISOString(),
        };
        await query(
          `UPDATE institutional_staff SET account_access = $1 WHERE id = $2 AND institution_id = $3;`,
          [JSON.stringify(nextAccess), insertedId, instId]
        );
      }
    } catch (emailErr) {
      console.error(`Email dispatch error for staff ${item.fullName}:`, emailErr);
    }

    results.push({
      full_name: item.fullName,
      email: item.personalEmail,
      username: item.loginUsername,
      registration_number: item.staffCode,
      temporary_password: item.rawPassword,
      portal_role: item.resolvedPortalRole,
      email_dispatched: emailSuccess,
      email_message: emailMessage,
    });
  }

  invalidateCache(`api_institution_staff_${instId}`);
  invalidateCache('api_institution_staff_');
  if (invalidatedClassCache) {
    invalidateCache('api_institution_classes_');
  }
  invalidateCache('api_institution_data_');
  invalidateCache('api_dashboard');
  invalidateCache('api_mobile_bundle_faculty_');

  if (insertedRecords.length > 0) {
    await logSecurityEvent({
      actorName: actorName || 'Institutional Administrator',
      actorEmail: actorEmail || tenant.domain || 'admin@institution.edu.in',
      action: 'BULK_IMPORT_STAFF',
      entity: 'institutional_staff',
      details: `[${instId}] Bulk imported ${insertedRecords.length} faculty members into ${tenant.name} (skipped: ${skippedRows.length}, errors: ${errors.length})`,
      ciaPillar: 'INTEGRITY',
      institutionId: instId,
    });
  }

  if (insertedRecords.length === 0 && errors.length > 0) {
    return {
      success: false,
      totalProcessed: staffMembers.length,
      insertedCount: 0,
      skippedCount: skippedRows.length,
      emailsSentCount: 0,
      errors: errors.slice(0, 20),
      error: errors[0],
      message: errors[0],
      results: [],
      skippedRows: skippedRows.slice(0, 50),
    };
  }

  return {
    success: true,
    totalProcessed: staffMembers.length,
    insertedCount: insertedRecords.length,
    skippedCount: skippedRows.length,
    emailsSentCount,
    errors: errors.length > 0 ? errors.slice(0, 20) : undefined,
    message:
      skippedRows.length > 0
        ? `Successfully onboarded ${insertedRecords.length} faculty member(s) (${skippedRows.length} duplicates skipped, ${emailsSentCount} credentials dispatched).`
        : `Successfully onboarded ${insertedRecords.length} faculty members! ${emailsSentCount} onboarding credentials dispatched.`,
    results: results.slice(0, 100),
    skippedRows: skippedRows.slice(0, 50),
  };
}
