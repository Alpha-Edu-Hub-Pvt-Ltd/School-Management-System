export const PLATFORM_PERMISSIONS = [
  'institutions:manage',
  'onboarding:manage',
  'payments:manage',
  'support:manage',
  'audit:read',
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export type PlatformPermissionRequirement =
  | PlatformPermission
  | 'ROOT_OWNER'
  | 'any_assigned';

export const PLATFORM_ROLES = [
  'super_admin',
  'admin',
  'support_lead',
  'auditor',
] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const PLATFORM_STATUSES = [
  'invited',
  'active',
  'suspended',
  'inactive',
] as const;

export type PlatformStatus = (typeof PLATFORM_STATUSES)[number];

export const PLATFORM_ROLE_LABELS: Record<PlatformRole, string> = {
  super_admin: 'Super Administrator',
  admin: 'Platform Operations Admin',
  support_lead: 'Billing & Support Specialist',
  auditor: 'Compliance Auditor',
};

export const PLATFORM_PERMISSION_LABELS: Record<PlatformPermission, { label: string; description: string }> = {
  'institutions:manage': {
    label: 'Institutions Management',
    description: 'View, create, update, archive-free configure, and switch between school tenants (deletion & credential rotation remain Root Owner only).',
  },
  'onboarding:manage': {
    label: 'Onboarding & Approvals',
    description: 'Review and approve or reject incoming institution onboarding requests.',
  },
  'payments:manage': {
    label: 'Billing & Subscriptions',
    description: 'View platform subscriptions, revenue summaries, and billing history.',
  },
  'support:manage': {
    label: 'Support & Tickets',
    description: 'View and respond to contact inquiries, support queries, and grievance tickets.',
  },
  'audit:read': {
    label: 'Audit & System Health',
    description: 'View platform audit logs, recent activity feeds, and system health telemetry.',
  },
};

export const PLATFORM_ACCESS_SCOPES = [
  'Pending Root Owner Permission Assignment',
  'Full Access (All Tenants & Infrastructure)',
  'Tenant Provisioning & Support',
  'Billing & Invoicing Read-Write',
  'Audit Trail & Security Logs Only',
  'Custom Scoped Access',
] as const;

const PERMISSION_SET = new Set<string>(PLATFORM_PERMISSIONS);
const ROLE_SET = new Set<string>(PLATFORM_ROLES);
const STATUS_SET = new Set<string>(PLATFORM_STATUSES);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidPlatformPermission(value: unknown): value is PlatformPermission {
  return typeof value === 'string' && PERMISSION_SET.has(value);
}

export function isValidPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && ROLE_SET.has(value.trim().toLowerCase());
}

export function isValidPlatformStatus(value: unknown): value is PlatformStatus {
  return typeof value === 'string' && STATUS_SET.has(value.trim().toLowerCase());
}

/**
 * Normalizes a persisted DB JSONB permissions value strictly against the
 * canonical allowlist. Unknown strings, wildcards, or malformed values are dropped
 * so authorization always fails closed.
 */
export function normalizePlatformPermissions(raw: unknown): PlatformPermission[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  } else {
    return [];
  }

  const deduped = new Set<PlatformPermission>();
  for (const item of list) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (PERMISSION_SET.has(trimmed)) {
        deduped.add(trimmed as PlatformPermission);
      }
    }
  }
  return PLATFORM_PERMISSIONS.filter((p) => deduped.has(p));
}

export function hasPlatformPermissionValue(
  permissions: readonly string[] | undefined,
  required: PlatformPermissionRequirement,
  isRootOwner: boolean
): boolean {
  if (isRootOwner) return true;
  if (required === 'ROOT_OWNER') return false;
  const list = Array.isArray(permissions) ? permissions : [];
  if (required === 'any_assigned') {
    return list.some((p) => PERMISSION_SET.has(p));
  }
  return list.includes(required);
}

export function normalizePlatformEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function formatPlatformRoleLabel(role: string | null | undefined): string {
  const key = String(role || '').trim().toLowerCase() as PlatformRole;
  return PLATFORM_ROLE_LABELS[key] || 'Unrecognized Role';
}

export function deriveDefaultAccessScope(
  role: PlatformRole,
  permissions: PlatformPermission[]
): string {
  if (permissions.length === 0) {
    return 'Pending Root Owner Permission Assignment';
  }
  if (permissions.length === PLATFORM_PERMISSIONS.length) {
    return role === 'super_admin'
      ? 'Full Access (All Tenants & Infrastructure)'
      : 'Custom Scoped Access';
  }
  if (role === 'auditor' && permissions.length === 1 && permissions[0] === 'audit:read') {
    return 'Audit Trail & Security Logs Only';
  }
  if (role === 'support_lead' && permissions.every((p) => p === 'payments:manage' || p === 'support:manage')) {
    return 'Billing & Invoicing Read-Write';
  }
  if (role === 'admin' && !permissions.includes('payments:manage')) {
    return 'Tenant Provisioning & Support';
  }
  return 'Custom Scoped Access';
}

export function validatePlatformPermissionsInput(
  raw: unknown
): { ok: true; permissions: PlatformPermission[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Permissions must be an explicit array of allowed permission keys.' };
  }
  const unique = new Set<PlatformPermission>();
  for (const item of raw) {
    if (typeof item !== 'string' || !PERMISSION_SET.has(item.trim())) {
      return {
        ok: false,
        error: `Invalid permission "${String(item)}". Allowed permissions: ${PLATFORM_PERMISSIONS.join(', ')}.`,
      };
    }
    unique.add(item.trim() as PlatformPermission);
  }
  return { ok: true, permissions: PLATFORM_PERMISSIONS.filter((p) => unique.has(p)) };
}

export function validateInvitePlatformUserInput(body: unknown):
  | {
      ok: true;
      fullName: string;
      email: string;
      role: PlatformRole;
      permissions: PlatformPermission[];
      accessScope: string;
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }
  const data = body as Record<string, unknown>;
  const fullName = String(data.fullName ?? data.name ?? '').trim();
  const email = normalizePlatformEmail(String(data.email ?? ''));
  const rawRole = String(data.role ?? '').trim().toLowerCase();
  const rawScope = typeof data.accessScope === 'string'
    ? data.accessScope.trim()
    : typeof data.access === 'string'
      ? data.access.trim()
      : '';

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: 'Full name must be between 2 and 120 characters.' };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return { ok: false, error: 'A valid email address is required.' };
  }
  if (!isValidPlatformRole(rawRole)) {
    return {
      ok: false,
      error: `Invalid platform role. Allowed roles: ${PLATFORM_ROLES.join(', ')}.`,
    };
  }
  if (rawScope.length > 120) {
    return { ok: false, error: 'Access scope must be 120 characters or fewer.' };
  }

  // Require explicit permission selection — never auto-grant full Super Admin permissions.
  if (data.permissions === undefined) {
    return {
      ok: false,
      error: 'Explicit permissions array is required when inviting a platform user.',
    };
  }
  const permCheck = validatePlatformPermissionsInput(data.permissions);
  if (!permCheck.ok) return permCheck;

  const role = rawRole as PlatformRole;
  return {
    ok: true,
    fullName,
    email,
    role,
    permissions: permCheck.permissions,
    accessScope: rawScope || deriveDefaultAccessScope(role, permCheck.permissions),
  };
}

export function validateUpdatePlatformUserInput(body: unknown):
  | {
      ok: true;
      id: string;
      role?: PlatformRole;
      status?: PlatformStatus;
      permissions?: PlatformPermission[];
      accessScope?: string;
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }
  const data = body as Record<string, unknown>;
  const id = String(data.id ?? '').trim();
  if (!id || id.length > 128) {
    return { ok: false, error: 'A valid platform user ID is required.' };
  }

  let role: PlatformRole | undefined;
  if (data.role !== undefined) {
    const rawRole = String(data.role).trim().toLowerCase();
    if (!isValidPlatformRole(rawRole)) {
      return {
        ok: false,
        error: `Invalid platform role. Allowed roles: ${PLATFORM_ROLES.join(', ')}.`,
      };
    }
    role = rawRole as PlatformRole;
  }

  let status: PlatformStatus | undefined;
  if (data.status !== undefined) {
    const rawStatus = String(data.status).trim().toLowerCase();
    if (!isValidPlatformStatus(rawStatus)) {
      return {
        ok: false,
        error: `Invalid status. Allowed statuses: ${PLATFORM_STATUSES.join(', ')}.`,
      };
    }
    status = rawStatus as PlatformStatus;
  }

  let permissions: PlatformPermission[] | undefined;
  if (data.permissions !== undefined) {
    const permCheck = validatePlatformPermissionsInput(data.permissions);
    if (!permCheck.ok) return permCheck;
    permissions = permCheck.permissions;
  }

  let accessScope: string | undefined;
  if (data.accessScope !== undefined || data.access !== undefined) {
    const rawScope = String(data.accessScope ?? data.access ?? '').trim();
    if (rawScope.length > 120) {
      return { ok: false, error: 'Access scope must be 120 characters or fewer.' };
    }
    accessScope = rawScope;
  }

  if (
    role === undefined &&
    status === undefined &&
    permissions === undefined &&
    accessScope === undefined
  ) {
    return { ok: false, error: 'At least one field (role, status, permissions, or accessScope) must be provided.' };
  }

  return { ok: true, id, role, status, permissions, accessScope };
}

export function formatLastActive(value: string | Date | null | undefined): string {
  if (!value) return 'Never signed in';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Never signed in';
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return 'Just now';
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toISOString().slice(0, 10);
}

export function getInitials(fullName: string | null | undefined, email?: string | null): string {
  const source = String(fullName || email || 'PA').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || 'PA';
}

export function isUniqueConstraintError(error: unknown): boolean {
  const code = (error as any)?.code;
  return code === '23505';
}
