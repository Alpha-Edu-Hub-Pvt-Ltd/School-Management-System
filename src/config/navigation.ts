import type { ModuleKey } from '@/lib/auth/module-registry';

/**
 * Declarative navigation spec for `/institution/*` routes (Day 1 contract).
 * Consumed by `InstitutionSidebar`, `WorkspaceSwitcher`, and route-guard helpers
 * in later phases. Every `moduleKey` MUST exist in `@/lib/auth/module-registry`.
 */

export type NavSectionKey =
  | 'overview'
  | 'academics'
  | 'admissions_finance'
  | 'examinations'
  | 'hr_payroll'
  | 'campus_services'
  | 'governance';

export type WorkspaceKey =
  | 'admin'
  | 'principal'
  | 'academics'
  | 'admissions'
  | 'finance'
  | 'examinations'
  | 'hr'
  | 'payroll'
  | 'library'
  | 'smart_id';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Gauge'
  | 'UserPlus'
  | 'BookOpen'
  | 'GraduationCap'
  | 'Users2'
  | 'Calendar'
  | 'ClipboardList'
  | 'ShieldCheck'
  | 'Award'
  | 'FileSpreadsheet'
  | 'CreditCard'
  | 'Receipt'
  | 'Wallet'
  | 'CalendarDays'
  | 'Briefcase'
  | 'Library'
  | 'QrCode'
  | 'Megaphone'
  | 'BarChart2'
  | 'CheckSquare'
  | 'KeyRound'
  | 'History'
  | 'LifeBuoy'
  | 'Settings';

export interface NavSectionDefinition {
  readonly key: NavSectionKey;
  readonly label: string;
  readonly order: number;
}

export interface NavRouteSpec {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly section: NavSectionKey;
  readonly icon: NavIconName;
  /** Canonical module key from `module-registry.ts`; omit only for core shell routes. */
  readonly moduleKey?: ModuleKey;
  /** Legacy flag retained for migration reference during Day 6 sidebar rollout. */
  readonly legacyFeatureKey?: ModuleKey;
  /** RBAC permission key (`<module>:<action>`); omit for routes open to any authenticated staff. */
  readonly permission?: string;
  /** Workspaces in which this route is surfaced. */
  readonly workspaces: readonly WorkspaceKey[];
  /** Whether this item appears directly in the sidebar (false for detail/create sub-routes). */
  readonly sidebar: boolean;
  /** Exact route match only (e.g. `/institution`). */
  readonly exact?: boolean;
  /** Optional dynamic badge source key resolved by the sidebar. */
  readonly badgeKey?: 'studentCount' | 'staffCount' | 'pendingApprovals';
  /** Whether the target page is planned in a later day (not yet created on Day 1). */
  readonly planned?: boolean;
}

export const NAV_SECTIONS: readonly NavSectionDefinition[] = [
  { key: 'overview', label: 'CORE', order: 1 },
  { key: 'academics', label: 'ACADEMICS', order: 2 },
  { key: 'admissions_finance', label: 'ADMISSIONS & FINANCE', order: 3 },
  { key: 'examinations', label: 'EXAMS & GRADING', order: 4 },
  { key: 'hr_payroll', label: 'HR & PAYROLL', order: 5 },
  { key: 'campus_services', label: 'CAMPUS SERVICES', order: 6 },
  { key: 'governance', label: 'OPERATIONS & ACCESS', order: 7 },
] as const;

export const NAV_WORKSPACES: Record<WorkspaceKey, { readonly label: string; readonly landingRoute: string }> = {
  admin: { label: 'Campus Admin', landingRoute: '/institution' },
  principal: { label: 'Principal', landingRoute: '/institution/principal' },
  academics: { label: 'Academics', landingRoute: '/institution/classes' },
  admissions: { label: 'Admissions', landingRoute: '/institution/admissions' },
  finance: { label: 'Finance', landingRoute: '/institution/fees' },
  examinations: { label: 'Examinations', landingRoute: '/institution/examinations' },
  hr: { label: 'HR', landingRoute: '/institution/staff' },
  payroll: { label: 'Payroll', landingRoute: '/institution/payroll' },
  library: { label: 'Library', landingRoute: '/institution/library' },
  smart_id: { label: 'Smart ID', landingRoute: '/institution/smart-id' },
};

const ALL_STAFF_WORKSPACES: readonly WorkspaceKey[] = [
  'admin',
  'principal',
  'academics',
  'admissions',
  'finance',
  'examinations',
  'hr',
  'payroll',
  'library',
  'smart_id',
];

export const INSTITUTION_NAV_ITEMS: readonly NavRouteSpec[] = [
  // ── Overview ────────────────────────────────────────────────────────────────
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/institution',
    section: 'overview',
    icon: 'LayoutDashboard',
    workspaces: ALL_STAFF_WORKSPACES,
    sidebar: true,
    exact: true,
  },
  {
    id: 'principal',
    label: 'Principal Overview',
    href: '/institution/principal',
    section: 'overview',
    icon: 'Gauge',
    moduleKey: 'principal_dashboard',
    permission: 'principal_dashboard:view',
    workspaces: ['principal', 'admin'],
    sidebar: true,
    planned: true,
  },

  // ── Academics ───────────────────────────────────────────────────────────────
  {
    id: 'classes',
    label: 'Classes',
    href: '/institution/classes',
    section: 'academics',
    icon: 'BookOpen',
    moduleKey: 'core_academics',
    permission: 'core_academics:view',
    workspaces: ['admin', 'principal', 'academics'],
    sidebar: true,
  },
  {
    id: 'students',
    label: 'Students',
    href: '/institution/students',
    section: 'academics',
    icon: 'GraduationCap',
    moduleKey: 'core_academics',
    permission: 'core_academics:view',
    workspaces: ['admin', 'principal', 'academics', 'admissions', 'finance', 'examinations', 'library', 'smart_id'],
    sidebar: true,
    badgeKey: 'studentCount',
  },
  {
    id: 'students-onboard',
    label: 'Onboard Student',
    href: '/institution/students/onboard',
    section: 'academics',
    icon: 'GraduationCap',
    moduleKey: 'core_academics',
    permission: 'core_academics:create',
    workspaces: ['admin', 'admissions', 'academics'],
    sidebar: false,
  },
  {
    id: 'students-detail',
    label: 'Student Profile',
    href: '/institution/students/[id]',
    section: 'academics',
    icon: 'GraduationCap',
    moduleKey: 'core_academics',
    permission: 'core_academics:view',
    workspaces: ['admin', 'principal', 'academics', 'admissions', 'finance', 'examinations', 'library', 'smart_id'],
    sidebar: false,
  },
  {
    id: 'timetable',
    label: 'Timetable',
    href: '/institution/timetable',
    section: 'academics',
    icon: 'Calendar',
    moduleKey: 'core_academics',
    permission: 'core_academics:view',
    workspaces: ['admin', 'principal', 'academics'],
    sidebar: true,
  },
  {
    id: 'assignments',
    label: 'Assignments',
    href: '/institution/assignments',
    section: 'academics',
    icon: 'ClipboardList',
    moduleKey: 'core_academics',
    permission: 'core_academics:view',
    workspaces: ['admin', 'principal', 'academics'],
    sidebar: false,
  },
  {
    id: 'attendance',
    label: 'Attendance',
    href: '/institution/attendance',
    section: 'academics',
    icon: 'ShieldCheck',
    moduleKey: 'attendance',
    permission: 'attendance:view',
    workspaces: ['admin', 'principal', 'academics'],
    sidebar: true,
  },

  // ── Admissions & Finance ────────────────────────────────────────────────────
  {
    id: 'admissions',
    label: 'Admissions',
    href: '/institution/admissions',
    section: 'admissions_finance',
    icon: 'UserPlus',
    moduleKey: 'admissions',
    permission: 'admissions:view',
    workspaces: ['admin', 'principal', 'admissions'],
    sidebar: true,
    planned: true,
  },
  {
    id: 'fees',
    label: 'Fees',
    href: '/institution/fees',
    section: 'admissions_finance',
    icon: 'CreditCard',
    moduleKey: 'finance',
    permission: 'finance:view',
    workspaces: ['admin', 'principal', 'finance'],
    sidebar: true,
  },
  {
    id: 'payment',
    label: 'Payment Checkout',
    href: '/institution/payment',
    section: 'admissions_finance',
    icon: 'CreditCard',
    moduleKey: 'finance',
    permission: 'finance:view',
    workspaces: ['admin', 'finance'],
    sidebar: false,
  },
  {
    id: 'billing',
    label: 'Billing',
    href: '/institution/billing',
    section: 'admissions_finance',
    icon: 'Receipt',
    permission: 'finance:view',
    workspaces: ['admin', 'finance'],
    sidebar: true,
  },

  // ── Examinations ────────────────────────────────────────────────────────────
  {
    id: 'examinations',
    label: 'Examinations',
    href: '/institution/examinations',
    section: 'examinations',
    icon: 'Award',
    moduleKey: 'examinations',
    permission: 'examinations:view',
    workspaces: ['admin', 'principal', 'examinations', 'academics'],
    sidebar: true,
  },
  {
    id: 'examinations-studio',
    label: 'Exam Studio',
    href: '/institution/examinations/studio',
    section: 'examinations',
    icon: 'Award',
    moduleKey: 'examinations',
    permission: 'examinations:edit',
    workspaces: ['admin', 'examinations'],
    sidebar: false,
  },
  {
    id: 'results',
    label: 'Results',
    href: '/institution/results',
    section: 'examinations',
    icon: 'FileSpreadsheet',
    moduleKey: 'examinations',
    permission: 'examinations:view',
    workspaces: ['admin', 'principal', 'examinations', 'academics'],
    sidebar: true,
  },

  // ── HR & Payroll (strictly split permissions) ───────────────────────────────
  {
    id: 'staff',
    label: 'Faculty & Staff',
    href: '/institution/staff',
    section: 'hr_payroll',
    icon: 'Users2',
    moduleKey: 'hr',
    permission: 'hr:view',
    workspaces: ['admin', 'principal', 'hr'],
    sidebar: true,
    badgeKey: 'staffCount',
  },
  {
    id: 'staff-onboard',
    label: 'Onboard Staff',
    href: '/institution/staff/onboard',
    section: 'hr_payroll',
    icon: 'Users2',
    moduleKey: 'hr',
    permission: 'hr:create',
    workspaces: ['admin', 'hr'],
    sidebar: false,
  },
  {
    id: 'staff-detail',
    label: 'Staff Profile',
    href: '/institution/staff/[id]',
    section: 'hr_payroll',
    icon: 'Users2',
    moduleKey: 'hr',
    permission: 'hr:view',
    workspaces: ['admin', 'principal', 'hr'],
    sidebar: false,
  },
  {
    id: 'leaves',
    label: 'Leaves',
    href: '/institution/leaves',
    section: 'hr_payroll',
    icon: 'CalendarDays',
    moduleKey: 'hr',
    legacyFeatureKey: 'leave_management',
    permission: 'hr:view',
    workspaces: ['admin', 'principal', 'hr'],
    sidebar: true,
  },
  {
    id: 'duties',
    label: 'Duties',
    href: '/institution/duties',
    section: 'hr_payroll',
    icon: 'Briefcase',
    moduleKey: 'hr',
    permission: 'hr:view',
    workspaces: ['admin', 'principal', 'hr', 'examinations'],
    sidebar: true,
  },
  {
    id: 'payroll',
    label: 'Payroll',
    href: '/institution/payroll',
    section: 'hr_payroll',
    icon: 'Wallet',
    moduleKey: 'payroll',
    permission: 'payroll:view',
    workspaces: ['admin', 'principal', 'payroll'],
    sidebar: true,
  },

  // ── Campus Services ─────────────────────────────────────────────────────────
  {
    id: 'library',
    label: 'Library',
    href: '/institution/library',
    section: 'campus_services',
    icon: 'Library',
    moduleKey: 'library',
    permission: 'library:view',
    workspaces: ['admin', 'principal', 'library'],
    sidebar: true,
    planned: true,
  },
  {
    id: 'smart-id',
    label: 'Smart ID (QR)',
    href: '/institution/smart-id',
    section: 'campus_services',
    icon: 'QrCode',
    moduleKey: 'smart_id',
    permission: 'smart_id:view',
    workspaces: ['admin', 'principal', 'smart_id', 'library'],
    sidebar: true,
    planned: true,
  },

  // ── Operations, Approvals & Access ──────────────────────────────────────────
  {
    id: 'approvals',
    label: 'Approvals',
    href: '/institution/approvals',
    section: 'governance',
    icon: 'CheckSquare',
    moduleKey: 'approval_workflows',
    permission: 'approval_workflows:view',
    workspaces: ['admin', 'principal', 'finance', 'hr', 'payroll', 'examinations'],
    sidebar: true,
    badgeKey: 'pendingApprovals',
    planned: true,
  },
  {
    id: 'access',
    label: 'Access & Roles',
    href: '/institution/access',
    section: 'governance',
    icon: 'KeyRound',
    permission: 'access:manage',
    workspaces: ['admin', 'principal'],
    sidebar: true,
    planned: true,
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    href: '/institution/audit-logs',
    section: 'governance',
    icon: 'History',
    permission: 'audit:view',
    workspaces: ['admin', 'principal'],
    sidebar: true,
    planned: true,
  },
  {
    id: 'notices',
    label: 'Notices',
    href: '/institution/notices',
    section: 'governance',
    icon: 'Megaphone',
    workspaces: ALL_STAFF_WORKSPACES,
    sidebar: true,
  },
  {
    id: 'reports',
    label: 'Reports',
    href: '/institution/reports',
    section: 'governance',
    icon: 'BarChart2',
    workspaces: ['admin', 'principal', 'academics', 'finance', 'examinations', 'hr', 'payroll'],
    sidebar: true,
  },
  {
    id: 'support',
    label: 'Support',
    href: '/institution/support',
    section: 'governance',
    icon: 'LifeBuoy',
    workspaces: ALL_STAFF_WORKSPACES,
    sidebar: true,
  },
  {
    id: 'settings',
    label: 'Settings',
    href: '/institution/settings',
    section: 'governance',
    icon: 'Settings',
    permission: 'settings:manage',
    workspaces: ['admin'],
    sidebar: true,
  },
] as const;

export interface NavigationFilterContext {
  enabledModules: Partial<Record<ModuleKey, boolean>>;
  permissions: readonly string[];
  workspace: WorkspaceKey;
  /** When false (default), routes marked `planned` are excluded from sidebar rendering. */
  includePlanned?: boolean;
}

/**
 * Matches a pathname against a route spec href, supporting `[param]` segments.
 */
function matchesHrefPattern(pattern: string, pathname: string, exact = false): boolean {
  const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  const cleanPattern = pattern.replace(/\/+$/, '') || '/';
  if (exact) return cleanPath === cleanPattern;

  const patternParts = cleanPattern.split('/');
  const pathParts = cleanPath.split('/');
  if (pathParts.length < patternParts.length) return false;

  for (let i = 0; i < patternParts.length; i++) {
    const seg = patternParts[i];
    if (seg.startsWith('[') && seg.endsWith(']')) {
      if (!pathParts[i]) return false;
      continue;
    }
    if (seg !== pathParts[i]) return false;
  }
  return true;
}

/**
 * Finds the most specific navigation spec for a given `/institution/*` pathname.
 */
export function getNavigationForRoute(pathname: string): NavRouteSpec | undefined {
  let best: NavRouteSpec | undefined;
  let bestScore = -1;

  for (const item of INSTITUTION_NAV_ITEMS) {
    if (!matchesHrefPattern(item.href, pathname, item.exact)) continue;
    const score = item.href.length + (item.exact ? 1000 : 0);
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Fail-closed sidebar filter: requires the workspace to match, any declared
 * `moduleKey` to be explicitly `true`, and any declared `permission` to be granted.
 */
export function filterNavigation(
  ctx: NavigationFilterContext,
  items: readonly NavRouteSpec[] = INSTITUTION_NAV_ITEMS
): NavRouteSpec[] {
  const permSet = new Set(ctx.permissions);
  const includePlanned = ctx.includePlanned === true;

  return items.filter((item) => {
    if (!item.sidebar) return false;
    if (item.planned && !includePlanned) return false;
    if (!item.workspaces.includes(ctx.workspace)) return false;
    if (item.moduleKey && ctx.enabledModules[item.moduleKey] !== true) return false;
    if (item.permission && !permSet.has(item.permission)) return false;
    return true;
  });
}
