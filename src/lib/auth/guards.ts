import { canUseAccount, getPlatformUserAccess } from '@/lib/auth/account-status';
import { isSessionRevoked } from '@/lib/session-revocation';
import { NextResponse } from 'next/server';
import { verifySessionToken as verifyRootJwtToken } from '@/lib/jwt';
import { verifySessionToken as verifyInstitutionalToken } from '@/lib/auth/session';
import { isValidUUID, resolveTenant } from '@/lib/tenant';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import {
  hasPlatformPermissionValue,
  type PlatformPermission,
  type PlatformPermissionRequirement,
} from '@/lib/auth/platform-users';
import { query } from '@/lib/db';

type ResolvedTenantContext = Awaited<ReturnType<typeof resolveTenant>>;

export interface VerifiedActor {
  userId: string;
  name: string;
  email: string;
  role:
    | 'super_admin'
    | 'institution_admin'
    | 'accountant'
    | 'finance'
    | 'admissions'
    | 'exam_controller'
    | 'operations'
    | 'driver'
    | 'faculty'
    | 'student'
    | 'parent';
  isSuperAdmin: boolean;
  isRootOwner?: boolean;
  platformPermissions?: PlatformPermission[];
  isInstitutionAdmin: boolean;
  tenantId: string | null;
  mustChangePassword?: boolean;
}

/**
 * Checks whether a verified actor satisfies a platform-level permission requirement.
 * Root Owners always return true. Non-root super admins must hold the live permission
 * loaded from PostgreSQL; all non-super-admin actors return false.
 */
export function hasPlatformPermission(
  actor: Pick<VerifiedActor, 'isSuperAdmin' | 'isRootOwner' | 'platformPermissions' | 'email'>,
  required: PlatformPermissionRequirement
): boolean {
  if (!actor.isSuperAdmin) return false;
  const isRoot = actor.isRootOwner === true || isRootOwnerEmail(actor.email);
  return hasPlatformPermissionValue(actor.platformPermissions, required, isRoot);
}

function getCookieFromRequest(request: Request, name: string): string | undefined {
  const nextCookies = (request as any).cookies;
  if (nextCookies && typeof nextCookies.get === 'function') {
    const val = nextCookies.get(name)?.value;
    if (val) return val;
  }

  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const rawVal = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return undefined;
}

/**
 * Verifies the caller's signed session from `session_token` (or Bearer JWT)
 * or `alpha_session` without trusting spoofable client headers.
 */
export async function authenticateRequest(request: Request): Promise<VerifiedActor | null> {
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const sessionJwt = getCookieFromRequest(request, 'session_token') || bearer;

  if (sessionJwt) {
    // A present but invalid primary JWT must never fall back to a weaker legacy
    // cookie. This prevents stale alpha_session cookies masking revoked JWTs.
    const payload = await verifyRootJwtToken(sessionJwt);
    if (!payload) return null;

    const normalized = payload.role.toUpperCase();
    const isSuperAdmin = normalized === 'SUPER_ADMIN';
    const issuedAt = payload.issuedAtMs ? payload.issuedAtMs / 1000 : payload.iat;
    const [revoked, accountUsable, platformAccess] = await Promise.all([
      isSessionRevoked(payload.sub, issuedAt),
      isSuperAdmin
        ? Promise.resolve(true)
        : canUseAccount(payload.sub, payload.role, payload.tenantId, payload.email),
      isSuperAdmin
        ? getPlatformUserAccess(payload.sub, payload.email)
        : Promise.resolve(null),
    ]);
    if (revoked || !accountUsable || (isSuperAdmin && !platformAccess?.allowed)) return null;

    const roleMap: Record<string, VerifiedActor['role']> = {
      SUPER_ADMIN: 'super_admin',
      ADMIN: 'institution_admin',
      ACCOUNTANT: 'accountant',
      FINANCE: 'finance',
      ADMISSIONS: 'admissions',
      EXAM_CONTROLLER: 'exam_controller',
      OPERATIONS: 'operations',
      DRIVER: 'driver',
      TEACHER: 'faculty',
      PARENT: 'parent',
      STUDENT: 'student',
    };
    const mappedRole = roleMap[normalized];
    if (!mappedRole) return null;

    return {
      userId: payload.sub,
      name: [payload.firstName, payload.lastName].filter(Boolean).join(' '),
      email: payload.email || '',
      role: mappedRole,
      isSuperAdmin,
      isRootOwner: isSuperAdmin ? Boolean(platformAccess?.isRootOwner) : false,
      platformPermissions: isSuperAdmin ? (platformAccess?.permissions ?? []) : undefined,
      isInstitutionAdmin: normalized === 'ADMIN',
      tenantId: payload.tenantId || null,
      mustChangePassword: payload.mustChangePassword === true,
    };
  }

  const alphaSessionCookie = getCookieFromRequest(request, 'alpha_session');
  if (alphaSessionCookie) {
    const instSession = await verifyInstitutionalToken(alphaSessionCookie);
    if (instSession) {
      const isSuperAdmin = instSession.role === 'super_admin';
      const [revoked, accountUsable, platformAccess] = await Promise.all([
        isSessionRevoked(instSession.userId, instSession.issuedAt / 1000),
        isSuperAdmin
          ? Promise.resolve(true)
          : canUseAccount(instSession.userId, instSession.role, instSession.institutionId ?? null, instSession.email),
        isSuperAdmin
          ? getPlatformUserAccess(instSession.userId, instSession.email)
          : Promise.resolve(null),
      ]);
      if (!revoked && accountUsable && (!isSuperAdmin || platformAccess?.allowed)) {
        return {
          userId: instSession.userId,
          name: instSession.name,
          email: instSession.email || '',
          role: instSession.role,
          isSuperAdmin,
          isRootOwner: isSuperAdmin ? Boolean(platformAccess?.isRootOwner) : false,
          platformPermissions: isSuperAdmin ? (platformAccess?.permissions ?? []) : undefined,
          isInstitutionAdmin: instSession.role === 'institution_admin',
          tenantId: instSession.institutionId || null,
        };
      }
    }
  }

  return null;
}

/**
 * Requires an active Super Admin actor with the specified live platform permission.
 * The permission parameter is mandatory so platform endpoints cannot accidentally
 * bypass least-privilege checks.
 */
export async function requireSuperAdmin(
  request: Request,
  requiredPermission: PlatformPermissionRequirement
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (!actor.isSuperAdmin || !hasPlatformPermission(actor, requiredPermission)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { ok: true, actor };
}

/**
 * Restricts root-level founder capabilities (e.g. R2 database backups, recovery,
 * platform user governance, institution deletion, credential rotation) strictly to
 * verified Root Owner accounts.
 */
export async function requireRootOwner(
  request: Request
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const auth = await requireSuperAdmin(request, 'ROOT_OWNER');
  if (!auth.ok) return auth;

  if (!isRootOwnerEmail(auth.actor.email)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }
  return auth;
}

export async function requireSuperAdminOrInstitutionAdmin(
  request: Request,
  targetInstitutionId: string | undefined,
  options: {
    platformPermission: PlatformPermission;
    allowAccountant?: boolean;
    allowFinance?: boolean;
    allowAdmissions?: boolean;
    allowExamController?: boolean;
    allowOperations?: boolean;
  }
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (actor.isSuperAdmin) {
    if (!hasPlatformPermission(actor, options.platformPermission)) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { ok: true, actor };
  }
  const hasDepartmentRole =
    actor.isInstitutionAdmin ||
    (options?.allowAccountant === true && (actor.role === 'accountant' || actor.role === 'finance')) ||
    (options?.allowFinance === true && actor.role === 'finance') ||
    (options?.allowAdmissions === true && actor.role === 'admissions') ||
    (options?.allowExamController === true && actor.role === 'exam_controller') ||
    (options?.allowOperations === true && actor.role === 'operations');

  if (hasDepartmentRole && actor.tenantId) {
    if (!targetInstitutionId || actor.tenantId === targetInstitutionId) {
      return { ok: true, actor };
    }
  }
  return {
    ok: false,
    response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
  };
}

export async function requireAuthenticatedActor(
  request: Request
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { ok: true, actor };
}

/**
 * Enforces Institution Admin or Super Admin access and resolves the active tenant securely.
 * Rejects anonymous requests (401), non-admin roles (403), and cross-tenant spoofing via
 * header/query parameters (403) when called by an Institution Admin.
 */
export async function requireInstitutionTenant(
  request: Request,
  explicitTargetId?: string | null,
  options?: {
    platformPermission?: PlatformPermission;
    allowAccountant?: boolean;
    allowFinance?: boolean;
    allowAdmissions?: boolean;
    allowExamController?: boolean;
    allowOperations?: boolean;
  }
): Promise<
  | { ok: true; actor: VerifiedActor; instId: string; tenant: ResolvedTenantContext }
  | { ok: false; response: NextResponse }
> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (actor.isSuperAdmin) {
    const requiredPerm = options?.platformPermission ?? 'institutions:manage';
    if (!hasPlatformPermission(actor, requiredPerm)) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    if (explicitTargetId && !isValidUUID(explicitTargetId)) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Invalid institution ID' }, { status: 400 }),
      };
    }
    const tenant = await resolveTenant(request, explicitTargetId || null);
    return { ok: true, actor, instId: tenant.id, tenant };
  }

  const isAllowedTenantRole =
    actor.isInstitutionAdmin ||
    (options?.allowAccountant === true && (actor.role === 'accountant' || actor.role === 'finance')) ||
    (options?.allowFinance === true && actor.role === 'finance') ||
    (options?.allowAdmissions === true && actor.role === 'admissions') ||
    (options?.allowExamController === true && actor.role === 'exam_controller') ||
    (options?.allowOperations === true && actor.role === 'operations');

  if (isAllowedTenantRole && actor.tenantId && isValidUUID(actor.tenantId)) {
    const headerInst = request.headers.get('x-institution-id')?.trim();
    let queryInst: string | null = null;
    try {
      const url = new URL(request.url);
      queryInst = (url.searchParams.get('institutionId') || url.searchParams.get('institution_id'))?.trim() || null;
    } catch {}

    const attemptedOverride =
      (explicitTargetId && explicitTargetId.trim()) || headerInst || queryInst || null;

    if (attemptedOverride && attemptedOverride !== actor.tenantId) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden: Cross-tenant access denied' }, { status: 403 }),
      };
    }

    const tenant = await resolveTenant(request, actor.tenantId);
    return { ok: true, actor, instId: tenant.id || actor.tenantId, tenant };
  }

  return {
    ok: false,
    response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
  };
}

/**
 * Enforces Faculty, Institution Admin, or Super Admin access for /api/teacher/* routes
 * without ever trusting arbitrary cross-tenant or cross-faculty teacher IDs.
 */
export async function requireTeacherAccess(
  request: Request,
  requestedTeacherId?: string | null,
  options?: { platformPermission?: PlatformPermission }
): Promise<
  | { ok: true; actor: VerifiedActor; effectiveTeacherId: string | null }
  | { ok: false; response: NextResponse }
> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (actor.isSuperAdmin) {
    if (!hasPlatformPermission(actor, options?.platformPermission ?? 'institutions:manage')) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { ok: true, actor, effectiveTeacherId: requestedTeacherId?.trim() || null };
  }

  if (!actor.tenantId || !isValidUUID(actor.tenantId)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }

  if (actor.isInstitutionAdmin) {
    return { ok: true, actor, effectiveTeacherId: requestedTeacherId?.trim() || null };
  }

  if (actor.role === 'faculty') {
    if (requestedTeacherId && isValidUUID(requestedTeacherId) && requestedTeacherId.trim() !== actor.userId) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { ok: true, actor, effectiveTeacherId: actor.userId };
  }

  return {
    ok: false,
    response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
  };
}

export function isTeacherRecordAuthorized(
  actor: VerifiedActor,
  staffRow: { id?: string; institution_id?: string | null }
): boolean {
  if (actor.isSuperAdmin) return hasPlatformPermission(actor, 'institutions:manage');
  if (!actor.tenantId || staffRow.institution_id !== actor.tenantId) return false;
  if (actor.isInstitutionAdmin) return true;
  if (actor.role === 'faculty') return staffRow.id === actor.userId;
  return false;
}

export async function requireStudentAccess(
  request: Request,
  requestedStudentId?: string | null,
  options?: { platformPermission?: PlatformPermission }
): Promise<
  | { ok: true; actor: VerifiedActor; effectiveStudentId: string | null; tenant: ResolvedTenantContext }
  | { ok: false; response: NextResponse }
> {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  if (actor.isSuperAdmin) {
    if (!hasPlatformPermission(actor, options?.platformPermission ?? 'institutions:manage')) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    const tenant = await resolveTenant(request);
    return { ok: true, actor, effectiveStudentId: requestedStudentId?.trim() || null, tenant };
  }

  if (!actor.tenantId || !isValidUUID(actor.tenantId)) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
    };
  }

  if (actor.role === 'student' || actor.role === 'parent') {
    if (requestedStudentId && requestedStudentId.trim() !== actor.userId) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    const tenant = await resolveTenant(request, actor.tenantId);
    return { ok: true, actor, effectiveStudentId: actor.userId, tenant };
  }

  const tenant = await resolveTenant(request, actor.tenantId);
  return { ok: true, actor, effectiveStudentId: requestedStudentId?.trim() || null, tenant };
}

/**
 * Resolves the authorized institutional_staff record for /api/teacher/* endpoints.
 * Faculty actors are strictly bound to their own staff ID & tenant; Admins are bound
 * to their tenant; Super Admins may inspect any staff record.
 */
export async function resolveAuthorizedTeacher<T = Record<string, any>>(
  request: Request,
  requestedTeacherId?: string | null,
  selectColumns = '*'
): Promise<
  | { ok: true; actor: VerifiedActor; teacher: T | null }
  | { ok: false; response: NextResponse }
> {
  const access = await requireTeacherAccess(request, requestedTeacherId);
  if (!access.ok) return access;

  const { actor } = access;
  const target = requestedTeacherId?.trim() || null;

  if (actor.role === 'faculty') {
    const rows = await query<any>(
      `SELECT ${selectColumns} FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [actor.userId, actor.tenantId]
    );
    const teacher = rows[0] || null;
    if (
      teacher &&
      target &&
      target !== teacher.id &&
      target !== teacher.staff_code
    ) {
      return {
        ok: false,
        response: NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 }),
      };
    }
    return { ok: true, actor, teacher };
  }

  if (actor.isInstitutionAdmin) {
    if (target) {
      const rows = await query<any>(
        `SELECT ${selectColumns} FROM institutional_staff
         WHERE institution_id = $1 AND (id::text = $2 OR staff_code = $2)
         LIMIT 1;`,
        [actor.tenantId, target]
      );
      return { ok: true, actor, teacher: rows[0] || null };
    }
    const rows = await query<any>(
      `SELECT ${selectColumns} FROM institutional_staff
       WHERE institution_id = $1
       ORDER BY full_name ASC
       LIMIT 1;`,
      [actor.tenantId]
    );
    return { ok: true, actor, teacher: rows[0] || null };
  }

  // Super Admin
  if (target) {
    const rows = await query<any>(
      `SELECT ${selectColumns} FROM institutional_staff WHERE id::text = $1 OR staff_code = $1 LIMIT 1;`,
      [target]
    );
    return { ok: true, actor, teacher: rows[0] || null };
  }

  const tenant = await resolveTenant(request);
  const rows = await query<any>(
    `SELECT ${selectColumns} FROM institutional_staff
     WHERE ($1::uuid IS NULL OR institution_id = $1)
     ORDER BY full_name ASC
     LIMIT 1;`,
    [tenant.id && isValidUUID(tenant.id) ? tenant.id : null]
  );
  return { ok: true, actor, teacher: rows[0] || null };
}
