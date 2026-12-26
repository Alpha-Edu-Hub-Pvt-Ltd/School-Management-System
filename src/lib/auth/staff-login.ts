import crypto from 'crypto';
import { isKnownModuleKey, type ModuleKey } from './module-registry';

export const DEPARTMENT_MODULE_MAP: Readonly<Record<string, ModuleKey | null>> = {
  administration: null,
  principal: 'principal_dashboard',
  principal_dashboard: 'principal_dashboard',
  academics: 'core_academics',
  core_academics: 'core_academics',
  academic_coordinator: 'core_academics',
  admissions: 'admissions',
  admission_officer: 'admissions',
  finance: 'finance',
  accountant: 'finance',
  examinations: 'examinations',
  exam_controller: 'examinations',
  hr: 'hr',
  hr_manager: 'hr',
  payroll: 'payroll',
  payroll_officer: 'payroll',
  attendance: 'attendance',
  attendance_clerk: 'attendance',
  library: 'library',
  librarian: 'library',
  smart_id: 'smart_id',
  reception: 'reception',
  receptionist: 'smart_id',
  student_web_portal: 'student_web_portal',
  teacher: null,
  faculty: null,
};

export const WORKSPACE_MODULE_MAP: Readonly<Record<string, ModuleKey | null>> = {
  institution: null,
  principal: 'principal_dashboard',
  admissions: 'admissions',
  finance: 'finance',
  academics: 'core_academics',
  examinations: 'examinations',
  hr: 'hr',
  payroll: 'payroll',
  attendance: 'attendance',
  library: 'library',
  smart_id: 'smart_id',
  teacher: null,
  student: 'student_web_portal',
};

const DEPARTMENT_DISPLAY_SLUG: Record<string, string> = {
  administration: 'admin',
  principal: 'principal',
  principal_dashboard: 'principal',
  academics: 'academics',
  core_academics: 'academics',
  admissions: 'admissions',
  admission_officer: 'admissions',
  finance: 'finance',
  accountant: 'finance',
  examinations: 'exams',
  exam_controller: 'exams',
  hr: 'hr',
  hr_manager: 'hr',
  payroll: 'payroll',
  payroll_officer: 'payroll',
  attendance: 'attendance',
  attendance_clerk: 'attendance',
  library: 'library',
  librarian: 'library',
  smart_id: 'smartid',
  teacher: 'teacher',
  faculty: 'teacher',
};

export function normalizeDepartmentSlug(raw: string | null | undefined): string {
  const clean = String(raw || 'teacher')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (DEPARTMENT_DISPLAY_SLUG[clean]) return DEPARTMENT_DISPLAY_SLUG[clean];
  return clean.replace(/_/g, '').slice(0, 14) || 'staff';
}

export function buildSchoolShortTag(institutionName?: string | null, institutionSlug?: string | null): string {
  const raw = (institutionName || institutionSlug || 'School').trim();
  const firstWord = raw.split(/[\s\-_]+/).find((part) => /^[a-zA-Z0-9]+$/.test(part)) || 'School';
  const cleaned = firstWord.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'School';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

/**
 * Generates a unique department login ID in the format `<seq>@<dept><School>`,
 * e.g., `123@financeAlpha`.
 */
export function generateDepartmentLoginId(input: {
  sequence: number;
  department?: string | null;
  institutionName?: string | null;
  institutionSlug?: string | null;
}): string {
  const seq = Math.max(1, Math.floor(input.sequence));
  const dept = normalizeDepartmentSlug(input.department);
  const school = buildSchoolShortTag(input.institutionName, input.institutionSlug);
  return `${seq}@${dept}${school}`;
}

export function hashInvitationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createInvitationToken(ttlHours: number = 48): {
  rawToken: string;
  tokenHash: string;
  expiresAt: string;
} {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();
  return { rawToken, tokenHash, expiresAt };
}

export function verifyInvitationToken(
  rawToken: string | null | undefined,
  storedHash: string | null | undefined,
  storedExpiresAt: string | null | undefined
): boolean {
  if (!rawToken || !storedHash || !storedExpiresAt) return false;
  const expiresMs = new Date(storedExpiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) return false;
  const candidateHash = hashInvitationToken(rawToken.trim());
  try {
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function buildInviteUrl(origin: string, rawToken: string, type: 'staff' | 'admin'): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}/accept-invite?token=${encodeURIComponent(rawToken)}&type=${type}`;
}

/**
 * Ensures a School Admin never grants permissions for modules disabled by Super Admin
 * or reserved platform-level permissions outside their authority.
 */
export function findDisallowedPermissionsForTenant(
  permissionCodes: readonly string[],
  enabledModules: Record<string, boolean>
): { code: string; reason: 'reserved' | 'module_disabled' }[] {
  const violations: { code: string; reason: 'reserved' | 'module_disabled' }[] = [];
  for (const raw of permissionCodes) {
    const code = raw.trim();
    if (!code) continue;
    if (code === '*' || code.startsWith('platform:') || code.startsWith('superadmin:')) {
      violations.push({ code, reason: 'reserved' });
      continue;
    }
    const mod = code.split(':')[0];
    if (mod === 'rbac') continue; // School Admin can manage tenant RBAC inside enabled modules
    if (isKnownModuleKey(mod) && enabledModules[mod] !== true) {
      violations.push({ code, reason: 'module_disabled' });
    }
  }
  return violations;
}

export function isWorkspaceEnabledForTenant(
  workspaceKey: string | null | undefined,
  enabledModules: Record<string, boolean>
): boolean {
  if (!workspaceKey) return true;
  const required = WORKSPACE_MODULE_MAP[workspaceKey.toLowerCase()];
  if (required === undefined || required === null) return true;
  return enabledModules[required] === true;
}
