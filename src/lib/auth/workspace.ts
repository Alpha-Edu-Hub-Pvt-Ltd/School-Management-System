import type { ModuleKey } from './module-registry';

export interface WorkspaceDefinition {
  key: string;
  label: string;
  href: string;
  moduleKey?: ModuleKey;
  roleSlugs: readonly string[];
}

export const WORKSPACE_REGISTRY: Record<string, WorkspaceDefinition> = {
  institution: {
    key: 'institution',
    label: 'Institution Admin',
    href: '/institution',
    roleSlugs: ['institution_admin', 'super_admin'],
  },
  principal: {
    key: 'principal',
    label: 'Principal Desk',
    href: '/institution/principal',
    moduleKey: 'principal_dashboard',
    roleSlugs: ['principal'],
  },
  admissions: {
    key: 'admissions',
    label: 'Admissions',
    href: '/institution/admissions',
    moduleKey: 'admissions',
    roleSlugs: ['admission_officer'],
  },
  finance: {
    key: 'finance',
    label: 'Finance & Accounts',
    href: '/institution/fees',
    moduleKey: 'finance',
    roleSlugs: ['accountant'],
  },
  academics: {
    key: 'academics',
    label: 'Academics',
    href: '/institution/classes',
    moduleKey: 'core_academics',
    roleSlugs: ['academic_coordinator'],
  },
  examinations: {
    key: 'examinations',
    label: 'Examinations',
    href: '/institution/examinations',
    moduleKey: 'examinations',
    roleSlugs: ['exam_controller'],
  },
  hr: {
    key: 'hr',
    label: 'HR Management',
    href: '/institution/staff',
    moduleKey: 'hr',
    roleSlugs: ['hr_manager'],
  },
  payroll: {
    key: 'payroll',
    label: 'Payroll',
    href: '/institution/staff?tab=payroll',
    moduleKey: 'payroll',
    roleSlugs: ['payroll_officer'],
  },
  attendance: {
    key: 'attendance',
    label: 'Attendance',
    href: '/institution/attendance',
    moduleKey: 'attendance',
    roleSlugs: ['attendance_clerk'],
  },
  library: {
    key: 'library',
    label: 'Library',
    href: '/institution/library',
    moduleKey: 'library',
    roleSlugs: ['librarian'],
  },
  smart_id: {
    key: 'smart_id',
    label: 'Smart ID Desk',
    href: '/institution/smart-id',
    moduleKey: 'smart_id',
    roleSlugs: ['receptionist', 'librarian', 'attendance_clerk', 'exam_controller', 'accountant'],
  },
  teacher: {
    key: 'teacher',
    label: 'Teacher Portal',
    href: '/teacher',
    roleSlugs: ['teacher', 'faculty'],
  },
  student: {
    key: 'student',
    label: 'Student Portal',
    href: '/student',
    moduleKey: 'student_web_portal',
    roleSlugs: ['student'],
  },
};

export interface ResolvedWorkspaceOption {
  key: string;
  label: string;
  href: string;
  roleSlug?: string;
}

export function resolveAuthorizedWorkspaces(
  roleSlugs: readonly string[],
  enabledModules: Record<string, boolean>
): ResolvedWorkspaceOption[] {
  const normalized = new Set(roleSlugs.map((s) => s.toLowerCase()));
  const isAdmin = normalized.has('super_admin') || normalized.has('institution_admin');
  const results: ResolvedWorkspaceOption[] = [];

  for (const def of Object.values(WORKSPACE_REGISTRY)) {
    if (def.moduleKey && !enabledModules[def.moduleKey]) continue;
    if (isAdmin) {
      if (def.key === 'student') continue;
      results.push({ key: def.key, label: def.label, href: def.href });
      continue;
    }
    const matchingSlug = def.roleSlugs.find((slug) => normalized.has(slug));
    if (matchingSlug) {
      results.push({ key: def.key, label: def.label, href: def.href, roleSlug: matchingSlug });
    }
  }

  return results;
}

export function getDefaultLandingRoute(
  roleSlugs: readonly string[],
  enabledModules: Record<string, boolean>,
  preferredWorkspace?: string | null
): string {
  const workspaces = resolveAuthorizedWorkspaces(roleSlugs, enabledModules);
  if (preferredWorkspace) {
    const preferred = workspaces.find((w) => w.key === preferredWorkspace);
    if (preferred) return preferred.href;
  }
  const normalized = new Set(roleSlugs.map((s) => s.toLowerCase()));
  if (normalized.has('super_admin')) return '/new-superadmin';
  if (normalized.has('institution_admin')) return '/institution';
  if (workspaces.length > 0) return workspaces[0].href;
  if (normalized.has('student')) return '/student';
  if (normalized.has('accountant')) return '/institution/fees';
  if (normalized.has('teacher') || normalized.has('faculty')) return '/teacher';
  return '/login';
}

export function inferLegacyStaffJwtRole(row: {
  designation?: string | null;
  department?: string | null;
  staff_type?: string | null;
  role_slug?: string | null;
}): 'ACCOUNTANT' | 'TEACHER' {
  const slug = String(row.role_slug || '').toLowerCase();
  if (slug === 'accountant' || slug === 'payroll_officer') return 'ACCOUNTANT';
  const combined = `${row.designation || ''} ${row.department || ''} ${row.staff_type || ''}`.toLowerCase();
  if (/\b(accountant|accounts\s+officer|bursar|cashier|finance\s+officer)\b/.test(combined)) {
    return 'ACCOUNTANT';
  }
  return 'TEACHER';
}
