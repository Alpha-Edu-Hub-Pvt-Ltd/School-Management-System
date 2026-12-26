import type { ModuleKey } from './module-registry';
import type { UserRole } from './rbac';

export type PortalKey =
  | 'super-admin'
  | 'institution-admin'
  | 'principal'
  | 'admissions'
  | 'finance'
  | 'academics'
  | 'attendance'
  | 'examination'
  | 'hr-payroll'
  | 'library'
  | 'student'
  | 'teacher';

export type PortalCategory = 'executive' | 'department' | 'campus';

export interface PortalDefinition {
  readonly key: PortalKey;
  readonly workspaceKey: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly dashboardHref: string;
  readonly loginHref: string;
  readonly category: PortalCategory;
  readonly authMethod: 'google_oauth' | 'credentials';
  readonly accent: 'blue' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate' | 'cyan' | 'violet';
  readonly iconName:
    | 'ShieldCheck'
    | 'Building2'
    | 'Crown'
    | 'UserPlus'
    | 'CreditCard'
    | 'BookOpen'
    | 'CalendarCheck2'
    | 'Award'
    | 'Briefcase'
    | 'Library'
    | 'GraduationCap'
    | 'ChalkboardTeacher';
  /** Tenant module flag that must be enabled (fail-closed) when specified. */
  readonly requiredModule?: ModuleKey;
  /** Optional secondary module flag (e.g. HR & Payroll accepts either hr or payroll). */
  readonly alternateModule?: ModuleKey;
  /** Roles allowed to access this portal at the base identity layer. */
  readonly allowedRoles: readonly UserRole[];
  /** Optional granular capability codes (any match suffices; admin roles bypass after module gate). */
  readonly requiredPermissions: readonly string[];
  /** Optional role slugs that grant access in multi-role RBAC. */
  readonly roleSlugs: readonly string[];
}

export const PORTAL_REGISTRY: readonly PortalDefinition[] = [
  {
    key: 'super-admin',
    workspaceKey: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Multi-tenant platform governance, module activation, billing, and root audit controls.',
    dashboardHref: '/new-superadmin',
    loginHref: '/login?portal=super-admin',
    category: 'executive',
    authMethod: 'google_oauth',
    accent: 'slate',
    iconName: 'ShieldCheck',
    allowedRoles: ['super_admin'],
    requiredPermissions: ['*'],
    roleSlugs: ['super_admin'],
  },
  {
    key: 'institution-admin',
    workspaceKey: 'institution',
    label: 'Institution Admin',
    shortLabel: 'Campus Admin',
    description: 'Overall school dashboard, staff access control, custom roles, approvals, and settings.',
    dashboardHref: '/institution',
    loginHref: '/login?portal=institution-admin',
    category: 'executive',
    authMethod: 'credentials',
    accent: 'blue',
    iconName: 'Building2',
    allowedRoles: ['super_admin', 'institution_admin'],
    requiredPermissions: [],
    roleSlugs: ['super_admin', 'institution_admin'],
  },
  {
    key: 'principal',
    workspaceKey: 'principal',
    label: 'Principal',
    shortLabel: 'Principal',
    description: 'Executive school overview, attendance trends, fee collection, approvals, and insights.',
    dashboardHref: '/institution/principal',
    loginHref: '/login?portal=principal',
    category: 'executive',
    authMethod: 'credentials',
    accent: 'indigo',
    iconName: 'Crown',
    requiredModule: 'principal_dashboard',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: ['principal_dashboard:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'principal'],
  },
  {
    key: 'admissions',
    workspaceKey: 'admissions',
    label: 'Admissions',
    shortLabel: 'Admissions',
    description: 'Enquiries, applications, verification, atomic enrollment, and Finance handoff queue.',
    dashboardHref: '/institution/admissions',
    loginHref: '/login?portal=admissions',
    category: 'department',
    authMethod: 'credentials',
    accent: 'cyan',
    iconName: 'UserPlus',
    requiredModule: 'admissions',
    allowedRoles: ['super_admin', 'institution_admin', 'accountant', 'faculty'],
    requiredPermissions: ['admissions:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'admission_officer'],
  },
  {
    key: 'finance',
    workspaceKey: 'finance',
    label: 'Finance',
    shortLabel: 'Finance',
    description: 'Fee structures, collection, admission handoffs, discounts, refunds, and reconciliation.',
    dashboardHref: '/institution/fees',
    loginHref: '/login?portal=finance',
    category: 'department',
    authMethod: 'credentials',
    accent: 'emerald',
    iconName: 'CreditCard',
    requiredModule: 'finance',
    allowedRoles: ['super_admin', 'institution_admin', 'accountant'],
    requiredPermissions: ['finance:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'accountant'],
  },
  {
    key: 'academics',
    workspaceKey: 'academics',
    label: 'Academics',
    shortLabel: 'Academics',
    description: 'Classes, sections, subjects, academic calendar, timetable, and faculty allocation.',
    dashboardHref: '/institution/classes',
    loginHref: '/login?portal=academics',
    category: 'department',
    authMethod: 'credentials',
    accent: 'blue',
    iconName: 'BookOpen',
    requiredModule: 'core_academics',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: ['core_academics:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'academic_coordinator'],
  },
  {
    key: 'attendance',
    workspaceKey: 'attendance',
    label: 'Attendance',
    shortLabel: 'Attendance',
    description: 'Daily and period attendance registers, late arrivals, and correction workflows.',
    dashboardHref: '/institution/attendance',
    loginHref: '/login?portal=attendance',
    category: 'department',
    authMethod: 'credentials',
    accent: 'amber',
    iconName: 'CalendarCheck2',
    requiredModule: 'attendance',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: ['attendance:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'attendance_clerk'],
  },
  {
    key: 'examination',
    workspaceKey: 'examinations',
    label: 'Examination Controller',
    shortLabel: 'Examinations',
    description: 'Exam schedules, seating, hall tickets, invigilation duties, marks, and result publishing.',
    dashboardHref: '/institution/examinations',
    loginHref: '/login?portal=examination',
    category: 'department',
    authMethod: 'credentials',
    accent: 'violet',
    iconName: 'Award',
    requiredModule: 'examinations',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: ['examinations:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'exam_controller'],
  },
  {
    key: 'hr-payroll',
    workspaceKey: 'hr',
    label: 'HR & Payroll',
    shortLabel: 'HR & Payroll',
    description: 'Staff records, attendance, leave approvals, duties, salary structures, and payslips.',
    dashboardHref: '/institution/staff',
    loginHref: '/login?portal=hr-payroll',
    category: 'department',
    authMethod: 'credentials',
    accent: 'rose',
    iconName: 'Briefcase',
    requiredModule: 'hr',
    alternateModule: 'payroll',
    allowedRoles: ['super_admin', 'institution_admin', 'accountant', 'faculty'],
    requiredPermissions: ['hr:view', 'payroll:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'hr_manager', 'payroll_officer'],
  },
  {
    key: 'library',
    workspaceKey: 'library',
    label: 'Library',
    shortLabel: 'Library',
    description: 'Book catalog, physical copies, issue/return loans, overdue fines, and QR scans.',
    dashboardHref: '/institution/library',
    loginHref: '/login?portal=library',
    category: 'department',
    authMethod: 'credentials',
    accent: 'amber',
    iconName: 'Library',
    requiredModule: 'library',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: ['library:view'],
    roleSlugs: ['super_admin', 'institution_admin', 'librarian'],
  },
  {
    key: 'teacher',
    workspaceKey: 'teacher',
    label: 'Teacher',
    shortLabel: 'Teacher',
    description: 'Assigned classes, timetable, attendance marking, assignments, study materials, and marks.',
    dashboardHref: '/new-teacher',
    loginHref: '/login?portal=teacher',
    category: 'campus',
    authMethod: 'credentials',
    accent: 'emerald',
    iconName: 'ChalkboardTeacher',
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    requiredPermissions: [],
    roleSlugs: ['super_admin', 'institution_admin', 'teacher', 'faculty'],
  },
  {
    key: 'student',
    workspaceKey: 'student',
    label: 'Student',
    shortLabel: 'Student',
    description: 'Personal dashboard, attendance, notices, library records, and zero-PII digital Smart ID.',
    dashboardHref: '/student',
    loginHref: '/login?portal=student',
    category: 'campus',
    authMethod: 'credentials',
    accent: 'blue',
    iconName: 'GraduationCap',
    requiredModule: 'student_web_portal',
    allowedRoles: ['student'],
    requiredPermissions: ['student_web_portal:view'],
    roleSlugs: ['student'],
  },
] as const;

export const PORTAL_MAP: Record<string, PortalDefinition> = Object.fromEntries(
  PORTAL_REGISTRY.map((p) => [p.key, p])
);

export function getPortalByKey(key: string | null | undefined): PortalDefinition | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  return PORTAL_MAP[normalized] || null;
}

/**
 * Prevents open redirects by strictly allowing single-leading-slash relative app paths.
 */
export function sanitizeInternalRedirect(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('://')) return null;
  return trimmed;
}

export interface PortalAccessContext {
  role: UserRole;
  roleSlugs?: readonly string[];
  erpPermissions?: readonly string[];
  enabledModules?: Record<string, boolean>;
}

function hasAnyCapability(
  required: readonly string[],
  granted: readonly string[]
): boolean {
  if (required.length === 0) return true;
  const set = new Set(granted);
  if (set.has('*')) return true;
  return required.some((code) => {
    if (set.has(code)) return true;
    const mod = code.split(':')[0];
    return Boolean(mod && set.has(`${mod}:*`));
  });
}

/**
 * Enforces identity role, tenant MODULE_REGISTRY activation (fail-closed),
 * and capability-based RBAC permissions for a given portal.
 */
export function canAccessPortal(
  portal: PortalDefinition,
  ctx: PortalAccessContext
): boolean {
  const { role, roleSlugs = [], erpPermissions = [], enabledModules = {} } = ctx;

  if (portal.key === 'super-admin') {
    return role === 'super_admin';
  }

  // Must match an allowed identity role
  if (!portal.allowedRoles.includes(role)) {
    return false;
  }

  // Student portal is strictly for student accounts
  if (portal.key === 'student' && role !== 'student') {
    return false;
  }

  // Module flag check (strict fail-closed for non-super-admin roles)
  if (role !== 'super_admin') {
    if (portal.requiredModule) {
      const primaryEnabled = enabledModules[portal.requiredModule] === true;
      const altEnabled = portal.alternateModule ? enabledModules[portal.alternateModule] === true : false;
      if (!primaryEnabled && !altEnabled) {
        return false;
      }
    }
  }

  // Admin roles inside the tenant have access to all enabled campus portals
  if (role === 'super_admin' || role === 'institution_admin') {
    return true;
  }

  // Special case: HR & Payroll portal routes Payroll-only officers to /institution/payroll
  if (portal.requiredPermissions.length === 0) {
    return true;
  }

  const normalizedSlugs = new Set(roleSlugs.map((s) => s.toLowerCase()));
  const hasSlugMatch = portal.roleSlugs.some((slug) => normalizedSlugs.has(slug));
  const hasPermMatch = hasAnyCapability(portal.requiredPermissions, erpPermissions);

  return hasSlugMatch || hasPermMatch;
}

export function resolveAuthorizedPortalKeys(ctx: PortalAccessContext): PortalKey[] {
  return PORTAL_REGISTRY.filter((p) => canAccessPortal(p, ctx)).map((p) => p.key);
}

/**
 * Returns the exact destination URL for an authorized portal, adapting HR & Payroll
 * to /institution/payroll for payroll-only officers when hr is disabled.
 */
export function getPortalDashboardUrl(
  portal: PortalDefinition,
  ctx: PortalAccessContext
): string {
  if (
    portal.key === 'hr-payroll' &&
    ctx.role !== 'super_admin' &&
    ctx.enabledModules?.hr !== true &&
    ctx.enabledModules?.payroll === true
  ) {
    return '/institution/payroll';
  }
  return portal.dashboardHref;
}

/**
 * Computes a safe post-login redirect honoring a requested portal ONLY when
 * the authenticated user holds the required role, capability, and enabled module flag.
 */
export function resolvePostLoginRedirect(
  requestedPortalKey: string | null | undefined,
  ctx: PortalAccessContext,
  fallbackUrl: string
): { redirectUrl: string; workspaceKey: string | null; portalDenied: boolean } {
  const requested = getPortalByKey(requestedPortalKey);
  if (requested) {
    if (canAccessPortal(requested, ctx)) {
      return {
        redirectUrl: getPortalDashboardUrl(requested, ctx),
        workspaceKey: requested.workspaceKey,
        portalDenied: false,
      };
    }
    return {
      redirectUrl: fallbackUrl,
      workspaceKey: null,
      portalDenied: true,
    };
  }

  // No explicit portal requested: preserve smart defaults for each role
  if (ctx.role === 'super_admin') {
    return { redirectUrl: '/new-superadmin', workspaceKey: 'super_admin', portalDenied: false };
  }
  if (ctx.role === 'institution_admin') {
    return { redirectUrl: '/institution', workspaceKey: 'institution', portalDenied: false };
  }
  if (ctx.role === 'student') {
    const stuPortal = getPortalByKey('student')!;
    if (canAccessPortal(stuPortal, ctx)) {
      return { redirectUrl: '/student', workspaceKey: 'student', portalDenied: false };
    }
  }
  if (ctx.role === 'accountant') {
    const finPortal = getPortalByKey('finance')!;
    if (canAccessPortal(finPortal, ctx)) {
      return { redirectUrl: '/institution/fees', workspaceKey: 'finance', portalDenied: false };
    }
    return { redirectUrl: '/institution', workspaceKey: 'institution', portalDenied: false };
  }

  return { redirectUrl: fallbackUrl, workspaceKey: null, portalDenied: false };
}
