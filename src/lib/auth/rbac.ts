/**
 * Role-Based Access Control (RBAC) & Principle of Least Privilege
 * Defines isolated user roles, granular permissions, and route boundary matrices under CIA Triad.
 */

export type UserRole =
  | 'super_admin'
  | 'institution_admin'
  | 'accountant'
  | 'finance'
  | 'admissions'
  | 'exam_controller'
  | 'operations'
  | 'faculty';

export type Permission =
  // Super Admin Platform Permissions (Confidentiality & Integrity of Platform Root)
  | 'platform:manage'
  | 'tenants:provision'
  | 'tenants:delete'
  | 'tenants:manage_capacity'
  | 'billing:manage'
  | 'audit:read_all'
  | 'system:health_inspect'
  | 'ai:autonomous_execute'
  // Institution Admin Permissions (Confidentiality & Integrity of Single Campus Tenant)
  | 'institution:read'
  | 'institution:update'
  | 'students:read'
  | 'students:write'
  | 'staff:read'
  | 'staff:write'
  | 'timetable:manage'
  | 'infrastructure:manage'
  | 'notices:write'
  | 'fees:manage'
  | 'finance:manage'
  | 'admissions:manage'
  | 'exams:manage'
  | 'results:manage'
  | 'duties:manage'
  | 'attendance:read_all'
  // Faculty Permissions (Principle of Least Privilege for Educators)
  | 'classes:view_assigned'
  | 'attendance:mark'
  | 'marks:enter'
  | 'notices:view'
  | 'timetable:view_assigned';

export interface UserSession {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  institutionId?: string;
  institutionName?: string;
  issuedAt: number;
  expiresAt: number;
}

// Immutable Permission Matrix for each Isolated User Role
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  super_admin: [
    'platform:manage',
    'tenants:provision',
    'tenants:delete',
    'tenants:manage_capacity',
    'billing:manage',
    'audit:read_all',
    'system:health_inspect',
    'ai:autonomous_execute',
    'institution:read',
    'institution:update',
    'students:read',
    'students:write',
    'staff:read',
    'staff:write',
    'timetable:manage',
    'infrastructure:manage',
    'notices:write',
    'fees:manage',
    'attendance:read_all',
    'classes:view_assigned',
    'attendance:mark',
    'marks:enter',
    'notices:view',
    'timetable:view_assigned',
  ],
  institution_admin: [
    'institution:read',
    'institution:update',
    'students:read',
    'students:write',
    'staff:read',
    'staff:write',
    'timetable:manage',
    'infrastructure:manage',
    'notices:write',
    'fees:manage',
    'finance:manage',
    'admissions:manage',
    'exams:manage',
    'results:manage',
    'duties:manage',
    'attendance:read_all',
    'classes:view_assigned',
    'attendance:mark',
    'marks:enter',
    'notices:view',
    'timetable:view_assigned',
  ],
  accountant: [
    'institution:read',
    'fees:manage',
    'finance:manage',
    'notices:view',
  ],
  finance: [
    'institution:read',
    'students:read',
    'fees:manage',
    'finance:manage',
    'notices:view',
  ],
  admissions: [
    'institution:read',
    'students:read',
    'students:write',
    'admissions:manage',
    'notices:view',
  ],
  operations: [
    'institution:read',
    'notices:view',
  ],
  exam_controller: [
    'institution:read',
    'students:read',
    'exams:manage',
    'results:manage',
    'duties:manage',
    'marks:enter',
    'notices:view',
  ],
  faculty: [
    'classes:view_assigned',
    'attendance:mark',
    'marks:enter',
    'notices:view',
    'timetable:view_assigned',
  ],
};

/**
 * Route Authorization Matrix: Enforces strict physical URL segregation per role.
 */
export const ROUTE_ACCESS_RULES: Array<{
  pattern: RegExp;
  allowedRoles: readonly UserRole[];
  description: string;
}> = [
  {
    pattern: /^\/api\/audit-logs(\/.*)?$/,
    allowedRoles: ['super_admin'],
    description: 'Platform Audit & Security Logs (Confidentiality)',
  },
  {
    pattern: /^\/api\/institutions(\/.*)?$/,
    allowedRoles: ['super_admin'],
    description: 'Tenant Provisioning & Global Quota Controls',
  },
  {
    pattern: /^\/api\/institution(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin'],
    description: 'Campus Management & Student/Staff Roster APIs',
  },
  {
    pattern: /^\/institution(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin', 'accountant', 'finance', 'admissions', 'exam_controller'],
    description: 'Institutional Admin Dashboard & Shared Role Submodules',
  },
  {
    pattern: /^\/finance(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin', 'accountant', 'finance'],
    description: 'Finance Department Portal',
  },
  {
    pattern: /^\/admissions(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin', 'admissions'],
    description: 'Admissions Department Portal',
  },
  {
    pattern: /^\/exam-controller(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin', 'exam_controller'],
    description: 'Examination Controller Portal',
  },
  {
    pattern: /^\/teacher(\/.*)?$/,
    allowedRoles: ['super_admin', 'institution_admin', 'faculty'],
    description: 'Faculty Workspace & Grading Cockpit',
  },
  {
    pattern: /^\/$/,
    allowedRoles: ['super_admin'],
    description: 'Platform Super Admin Console',
  },
];

/**
 * Checks if a specific role possesses a permission.
 */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  return permissions ? permissions.includes(permission) : false;
}

/**
 * Determines whether a given role is authorized to access a target path.
 */
export function isRouteAuthorized(role: UserRole, pathname: string): {
  authorized: boolean;
  requiredRoles?: readonly UserRole[];
  description?: string;
} {
  // Static assets and internal health endpoints are public to authenticated callers
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/health') ||
    pathname.startsWith('/api/auth') ||
    pathname.includes('.')
  ) {
    return { authorized: true };
  }

  for (const rule of ROUTE_ACCESS_RULES) {
    if (rule.pattern.test(pathname)) {
      const authorized = rule.allowedRoles.includes(role);
      return {
        authorized,
        requiredRoles: rule.allowedRoles,
        description: rule.description,
      };
    }
  }

  return { authorized: true };
}
