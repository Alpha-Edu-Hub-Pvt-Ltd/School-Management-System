import { NextResponse } from 'next/server';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';
import { authenticateRequest, type VerifiedActor } from './guards';
import {
  isKnownModuleKey,
  resolveEffectiveModules,
  shouldFailClosed,
  type ModuleKey,
} from './module-registry';
import { resolveAuthorizedWorkspaces, type ResolvedWorkspaceOption } from './workspace';

export interface EffectivePermissionContext {
  userId: string;
  institutionId: string | null;
  roleSlugs: string[];
  permissions: string[];
  explicitDenies: string[];
  classScopeByRole: Record<string, string[]>;
  enabledModules: Record<ModuleKey, boolean>;
  permVersion: number;
  workspaces: ResolvedWorkspaceOption[];
  source: 'rbac_db' | 'legacy_fallback';
}

export interface AuthorizeOptions {
  /** Module feature flag checked at Step 4 (fail-closed for ERP modules) */
  module?: ModuleKey;
  /** Granular permission code(s) checked at Step 6 (e.g. 'finance:approve') */
  permission?: string | string[];
  /** When array of permissions supplied: 'any' (default) or 'all' */
  mode?: 'any' | 'all';
  /** Optional class UUID checked at Step 7 against class_scope restrictions */
  targetClassId?: string | null;
  /** Optional owner userId checked at Step 7 for self-service routes */
  targetOwnerId?: string | null;
  /** Allow Super Admin platform access without institution membership */
  allowSuperAdmin?: boolean;
  /** Allow Institution Admin full access inside their own tenant (still respects Step 4 module gate!) */
  allowInstitutionAdmin?: boolean;
  /** Explicit institution override (Super Admin only) */
  institutionId?: string | null;
  /** Optional already-verified actor returned by authenticateRequest(request) */
  actor?: VerifiedActor | null;
}

export type AuthorizeResult =
  | {
      ok: true;
      actor: VerifiedActor;
      tenantId: string | null;
      context: EffectivePermissionContext;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export function evaluatePermissionPrecedence(input: {
  required: string | string[];
  roleGrants: readonly string[];
  explicitAllows: readonly string[];
  explicitDenies: readonly string[];
  mode?: 'any' | 'all';
}): boolean {
  const list = Array.isArray(input.required) ? input.required : [input.required];
  if (list.length === 0) return true;

  const denySet = new Set(input.explicitDenies);
  const allowSet = new Set(input.explicitAllows);
  const roleSet = new Set(input.roleGrants);

  const checkOne = (code: string): boolean => {
    const mod = code.split(':')[0];
    // 1. Explicit deny always wins (exact or module wildcard or global wildcard)
    if (denySet.has('*') || denySet.has(code) || (mod && denySet.has(`${mod}:*`))) {
      return false;
    }
    // 2. Explicit allow overrides missing role grant
    if (allowSet.has('*') || allowSet.has(code) || (mod && allowSet.has(`${mod}:*`))) {
      return true;
    }
    // 3. Role grant
    if (roleSet.has('*') || roleSet.has(code) || (mod && roleSet.has(`${mod}:*`))) {
      return true;
    }
    // 4. Default deny
    return false;
  };

  return (input.mode ?? 'any') === 'all' ? list.every(checkOne) : list.some(checkOne);
}

function getCachePrefix(institutionId: string, userId: string): string {
  return `perm_${institutionId}_${userId}`;
}

export function invalidateUserPermissionCache(institutionId: string, userId: string): void {
  invalidateCache(getCachePrefix(institutionId, userId));
}

export function invalidateInstitutionPermissionCache(institutionId: string): void {
  invalidateCache(`perm_${institutionId}_`);
}

export async function bumpInstitutionPermVersion(institutionId: string): Promise<void> {
  if (!isValidUUID(institutionId)) return;
  await query(
    `UPDATE institutions SET perm_version = COALESCE(perm_version, 1) + 1 WHERE id = $1::uuid;`,
    [institutionId]
  ).catch(fallbackOnOptionalError(undefined));
  invalidateInstitutionPermissionCache(institutionId);
}

export async function bumpStaffPermVersion(institutionId: string, staffId: string): Promise<void> {
  if (!isValidUUID(institutionId) || !isValidUUID(staffId)) return;
  await query(
    `UPDATE institutional_staff SET perm_version = COALESCE(perm_version, 1) + 1
     WHERE id = $1::uuid AND institution_id = $2::uuid;`,
    [staffId, institutionId]
  ).catch(fallbackOnOptionalError(undefined));
  invalidateUserPermissionCache(institutionId, staffId);
}

function buildLegacyRoleGrants(role: VerifiedActor['role']): {
  slugs: string[];
  grants: string[];
} {
  switch (role) {
    case 'super_admin':
      return { slugs: ['super_admin'], grants: ['*'] };
    case 'institution_admin':
      return { slugs: ['institution_admin'], grants: ['*'] };
    case 'accountant':
      return {
        slugs: ['accountant'],
        grants: [
          'finance:view',
          'finance:create',
          'finance:edit',
          'finance:export',
          'finance:print',
          'online_fees:view',
          'online_fees:create',
          'smart_id:view',
          'admissions:view',
        ],
      };
    case 'faculty':
      return {
        slugs: ['teacher'],
        grants: [
          'core_academics:view',
          'attendance:view',
          'attendance:create',
          'examinations:view',
          'examinations:create',
          'examinations:edit',
          'study_materials:view',
          'study_materials:create',
          'study_materials:edit',
          'ai_mcq:view',
          'ai_mcq:create',
          'leave_management:view',
          'leave_management:create',
          'smart_id:view',
        ],
      };
    case 'student':
      return {
        slugs: ['student'],
        grants: [
          'student_web_portal:view',
          'core_academics:view',
          'attendance:view',
          'examinations:view',
          'study_materials:view',
          'online_fees:view',
          'online_fees:create',
          'library:view',
          'smart_id:view',
        ],
      };
    default:
      return { slugs: [role], grants: [] };
  }
}

export async function resolveEffectivePermissions(
  actor: VerifiedActor,
  overrideInstitutionId?: string | null
): Promise<EffectivePermissionContext> {
  const institutionId = actor.isSuperAdmin
    ? (overrideInstitutionId && isValidUUID(overrideInstitutionId) ? overrideInstitutionId : actor.tenantId)
    : actor.tenantId;

  const fallback = buildLegacyRoleGrants(actor.role);

  if (!institutionId || !isValidUUID(institutionId)) {
    const enabledModules = resolveEffectiveModules({});
    return {
      userId: actor.userId,
      institutionId: null,
      roleSlugs: fallback.slugs,
      permissions: fallback.grants,
      explicitDenies: [],
      classScopeByRole: {},
      enabledModules,
      permVersion: 1,
      workspaces: resolveAuthorizedWorkspaces(fallback.slugs, enabledModules),
      source: 'legacy_fallback',
    };
  }

  // Fast lookup of version + features to avoid stale cache across institutions
  const instRows = await query<{
    features: Record<string, unknown> | null;
    perm_version?: number | null;
  }>(
    `SELECT features, COALESCE(perm_version, 1) AS perm_version
     FROM institutions WHERE id = $1::uuid LIMIT 1;`,
    [institutionId]
  ).catch(async (err: any) => {
    if (err?.code === '42703') {
      return query<{ features: Record<string, unknown> | null }>(
        `SELECT features FROM institutions WHERE id = $1::uuid LIMIT 1;`,
        [institutionId]
      ).catch(fallbackOnOptionalError([]));
    }
    return fallbackOnOptionalError([])(err);
  });

  const rawFeatures = instRows[0]?.features || null;
  const enabledModules = resolveEffectiveModules(rawFeatures);
  const instVersion = Number((instRows[0] as any)?.perm_version || 1);
  const cacheKey = `${getCachePrefix(institutionId, actor.userId)}_v${instVersion}`;

  const cached = getCached<EffectivePermissionContext>(cacheKey);
  if (cached) {
    return { ...cached, enabledModules };
  }

  // For super_admin / institution_admin / student, skip staff_role_assignments query
  if (actor.isSuperAdmin || actor.isInstitutionAdmin || actor.role === 'student' || actor.role === 'parent') {
    const ctx: EffectivePermissionContext = {
      userId: actor.userId,
      institutionId,
      roleSlugs: fallback.slugs,
      permissions: fallback.grants,
      explicitDenies: [],
      classScopeByRole: {},
      enabledModules,
      permVersion: instVersion,
      workspaces: resolveAuthorizedWorkspaces(fallback.slugs, enabledModules),
      source: 'legacy_fallback',
    };
    setCached(cacheKey, ctx, 60);
    return ctx;
  }

  // Dynamic RBAC lookup from migration 015 tables
  try {
    const [assignedRoles, overrides] = await Promise.all([
      query<{
        role_id: string;
        slug: string;
        class_scope: unknown;
        perm_code: string | null;
      }>(
        `SELECT r.id AS role_id, r.slug, sra.class_scope, p.code AS perm_code
         FROM staff_role_assignments sra
         JOIN roles r ON r.id = sra.role_id AND r.is_active = TRUE
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         LEFT JOIN permissions p ON p.id = rp.permission_id
         WHERE sra.institution_id = $1::uuid
           AND sra.staff_id = $2::uuid
           AND sra.is_active = TRUE
           AND (sra.expires_at IS NULL OR sra.expires_at > NOW());`,
        [institutionId, actor.userId]
      ),
      query<{ code: string; effect: 'allow' | 'deny' }>(
        `SELECT p.code, spo.effect
         FROM staff_permission_overrides spo
         JOIN permissions p ON p.id = spo.permission_id
         WHERE spo.institution_id = $1::uuid
           AND spo.staff_id = $2::uuid
           AND (spo.expires_at IS NULL OR spo.expires_at > NOW());`,
        [institutionId, actor.userId]
      ),
    ]);

    if (assignedRoles.length === 0 && overrides.length === 0) {
      const ctx: EffectivePermissionContext = {
        userId: actor.userId,
        institutionId,
        roleSlugs: fallback.slugs,
        permissions: fallback.grants,
        explicitDenies: [],
        classScopeByRole: {},
        enabledModules,
        permVersion: instVersion,
        workspaces: resolveAuthorizedWorkspaces(fallback.slugs, enabledModules),
        source: 'legacy_fallback',
      };
      setCached(cacheKey, ctx, 30);
      return ctx;
    }

    const roleSlugSet = new Set<string>();
    const roleGrantSet = new Set<string>();
    const classScopeByRole: Record<string, string[]> = {};

    for (const row of assignedRoles) {
      roleSlugSet.add(row.slug);
      if (row.perm_code) roleGrantSet.add(row.perm_code);
      if (Array.isArray(row.class_scope)) {
        classScopeByRole[row.slug] = row.class_scope.filter((x): x is string => typeof x === 'string');
      }
    }

    const explicitAllows: string[] = [];
    const explicitDenies: string[] = [];
    for (const ov of overrides) {
      if (ov.effect === 'deny') explicitDenies.push(ov.code);
      else explicitAllows.push(ov.code);
    }

    const effectivePerms = new Set<string>();
    roleGrantSet.forEach((g) => effectivePerms.add(g));
    for (const a of explicitAllows) effectivePerms.add(a);
    for (const d of explicitDenies) effectivePerms.delete(d);

    const roleSlugs = Array.from(roleSlugSet);
    const ctx: EffectivePermissionContext = {
      userId: actor.userId,
      institutionId,
      roleSlugs,
      permissions: Array.from(effectivePerms),
      explicitDenies,
      classScopeByRole,
      enabledModules,
      permVersion: instVersion,
      workspaces: resolveAuthorizedWorkspaces(roleSlugs, enabledModules),
      source: 'rbac_db',
    };
    setCached(cacheKey, ctx, 60);
    return ctx;
  } catch {
    // Graceful fallback if migration 015 tables are not yet created
    const ctx: EffectivePermissionContext = {
      userId: actor.userId,
      institutionId,
      roleSlugs: fallback.slugs,
      permissions: fallback.grants,
      explicitDenies: [],
      classScopeByRole: {},
      enabledModules,
      permVersion: instVersion,
      workspaces: resolveAuthorizedWorkspaces(fallback.slugs, enabledModules),
      source: 'legacy_fallback',
    };
    return ctx;
  }
}

/**
 * 7-Step ERP Authorization Engine:
 *   1. Authenticated user
 *   2. Active account (verified by authenticateRequest -> canUseAccount + revocation)
 *   3. Verified institution tenant boundary
 *   4. Enabled module (institutions.features via module-registry.ts, fail-closed for ERP)
 *   5. Assigned role(s)
 *   6. Requested action permission (explicit deny > explicit allow > role > default deny)
 *   7. Resource ownership / class-level scope
 */
export async function authorizeRequest(
  request: Request,
  options: AuthorizeOptions = {}
): Promise<AuthorizeResult> {
  // Step 1 & 2: Authenticated user + active account + not revoked
  const actor = options.actor !== undefined ? options.actor : await authenticateRequest(request);
  if (!actor) {
    return {
      ok: false,
      response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  // Step 3: Verified institution boundary
  const effectiveTenantId = actor.isSuperAdmin
    ? (options.institutionId && isValidUUID(options.institutionId)
        ? options.institutionId
        : actor.tenantId)
    : actor.tenantId;

  if (actor.isSuperAdmin && options.allowSuperAdmin !== false && !options.module) {
    const context = await resolveEffectivePermissions(actor, effectiveTenantId);
    return { ok: true, actor, tenantId: effectiveTenantId, context };
  }

  if (!actor.isSuperAdmin && (!effectiveTenantId || !isValidUUID(effectiveTenantId))) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Verified institution context required.' },
        { status: 403 }
      ),
    };
  }

  const context = await resolveEffectivePermissions(actor, effectiveTenantId);

  // Step 4: Module activation gate (even Institution Admin CANNOT access a module disabled by Super Admin)
  if (options.module) {
    const modKey = options.module;
    const isEnabled = isKnownModuleKey(modKey)
      ? context.enabledModules[modKey] === true
      : !shouldFailClosed(modKey);

    if (!isEnabled && !(actor.isSuperAdmin && options.allowSuperAdmin !== false)) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            success: false,
            code: 'MODULE_DISABLED',
            module: modKey,
            error: `The "${modKey}" module is disabled for your institution.`,
          },
          { status: 403 }
        ),
      };
    }
  }

  // Step 5: Admin bypass within verified tenant (only AFTER Step 4 module gate passed)
  if (actor.isSuperAdmin && options.allowSuperAdmin !== false) {
    return { ok: true, actor, tenantId: effectiveTenantId, context };
  }
  if (actor.isInstitutionAdmin && options.allowInstitutionAdmin !== false) {
    return { ok: true, actor, tenantId: effectiveTenantId, context };
  }

  // Step 6: Granular action permission check (deny > allow > role > default deny)
  if (options.permission) {
    const allowed = evaluatePermissionPrecedence({
      required: options.permission,
      roleGrants: context.permissions,
      explicitAllows: [],
      explicitDenies: context.explicitDenies,
      mode: options.mode,
    });
    if (!allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            success: false,
            code: 'PERMISSION_DENIED',
            error: 'Forbidden: You do not have permission for this action.',
          },
          { status: 403 }
        ),
      };
    }
  }

  // Step 7: Ownership / class-level scope
  if (options.targetOwnerId && actor.role === 'student' && options.targetOwnerId !== actor.userId) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Forbidden: You can only access your own record.' },
        { status: 403 }
      ),
    };
  }

  if (options.targetClassId) {
    const scopedLists = Object.values(context.classScopeByRole).filter((arr) => arr.length > 0);
    if (scopedLists.length > 0) {
      const union = new Set(scopedLists.flat());
      if (!union.has(options.targetClassId)) {
        return {
          ok: false,
          response: NextResponse.json(
            { success: false, error: 'Forbidden: Class is outside your assigned scope.' },
            { status: 403 }
          ),
        };
      }
    }
  }

  return { ok: true, actor, tenantId: effectiveTenantId, context };
}
