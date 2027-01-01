import { query } from '@/lib/db';
import { getCachedAsync, setCached, invalidateCacheAsync } from '@/lib/cache';
import { isAuthorizedSuperAdminEmail, isRootOwnerEmail } from '@/lib/auth/superadmin';
import {
  PLATFORM_PERMISSIONS,
  normalizePlatformPermissions,
  type PlatformPermission,
} from '@/lib/auth/platform-users';

export const studentStatuses: readonly string[] = [
  'active', 'inactive', 'suspended', 'on_leave', 'transferred', 'graduated',
];

export interface PlatformUserAccess {
  allowed: boolean;
  isRootOwner: boolean;
  status: string;
  permissions: PlatformPermission[];
  platformUserId: string | null;
}

export function isAccountDisabled(status: string): boolean {
  return ['inactive', 'suspended', 'disabled', 'deactivated', 'terminated', 'resigned', 'transferred', 'graduated'].includes(status.trim().toLowerCase());
}

/**
 * Invalidate cached account status entries across L1 and Redis.
 * Non-root platform permissions are read live from PostgreSQL so revocation
 * never waits for a cache TTL across server instances.
 */
export async function invalidateAccountStatusCache(userId?: string): Promise<void> {
  if (userId) {
    await invalidateCacheAsync(`auth:account-status:SUPER_ADMIN:none:${userId}`).catch(() => {});
    await invalidateCacheAsync(`auth:account-status:SUPER_ADMIN`).catch(() => {});
  } else {
    await invalidateCacheAsync('auth:account-status:').catch(() => {});
  }
}

/**
 * Resolve live platform access for a SUPER_ADMIN actor.
 * - Root Owners always retain full access so configuration/account issues cannot lock them out.
 * - Non-root accounts are read live from PostgreSQL (never trusted from JWT or L1 cache)
 *   and fail closed whenever missing, disabled, invited, un-allowlisted, or unverifiable.
 */
export async function getPlatformUserAccess(
  userId: string,
  email?: string | null
): Promise<PlatformUserAccess> {
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (normalizedEmail && isRootOwnerEmail(normalizedEmail)) {
    return {
      allowed: true,
      isRootOwner: true,
      status: 'active',
      permissions: [...PLATFORM_PERMISSIONS],
      platformUserId: null,
    };
  }

  if (normalizedEmail && !isAuthorizedSuperAdminEmail(normalizedEmail)) {
    return {
      allowed: false,
      isRootOwner: false,
      status: 'unauthorized',
      permissions: [],
      platformUserId: null,
    };
  }

  try {
    const rows = normalizedEmail
      ? await query<{
          id: string;
          email: string;
          status: string | null;
          permissions: unknown;
        }>(
          `SELECT id, email, status, permissions
           FROM platform_users
           WHERE id::text = $1 OR LOWER(TRIM(email)) = $2
           ORDER BY (id::text = $1) DESC
           LIMIT 1`,
          [userId, normalizedEmail]
        )
      : await query<{
          id: string;
          email: string;
          status: string | null;
          permissions: unknown;
        }>(
          `SELECT id, email, status, permissions
           FROM platform_users
           WHERE id::text = $1
           LIMIT 1`,
          [userId]
        );

    const row = rows[0];
    if (!row) {
      return {
        allowed: false,
        isRootOwner: false,
        status: 'missing',
        permissions: [],
        platformUserId: null,
      };
    }

    const rowEmail = String(row.email || '').trim().toLowerCase();
    if (isRootOwnerEmail(rowEmail)) {
      return {
        allowed: true,
        isRootOwner: true,
        status: 'active',
        permissions: [...PLATFORM_PERMISSIONS],
        platformUserId: row.id,
      };
    }

    if (!isAuthorizedSuperAdminEmail(rowEmail)) {
      return {
        allowed: false,
        isRootOwner: false,
        status: 'unauthorized',
        permissions: [],
        platformUserId: row.id,
      };
    }

    const status = String(row.status || '').trim().toLowerCase();
    if (isAccountDisabled(status) || status !== 'active') {
      return {
        allowed: false,
        isRootOwner: false,
        status: status || 'inactive',
        permissions: [],
        platformUserId: row.id,
      };
    }

    return {
      allowed: true,
      isRootOwner: false,
      status: 'active',
      permissions: normalizePlatformPermissions(row.permissions),
      platformUserId: row.id,
    };
  } catch (err) {
    console.error('[PLATFORM_ACCESS_CHECK_FAILED]: Failing closed for non-root account.', err);
    return {
      allowed: false,
      isRootOwner: false,
      status: 'unverifiable',
      permissions: [],
      platformUserId: null,
    };
  }
}

/** Read live account state so a long-lived token cannot bypass deactivation. */
export async function canUseAccount(
  userId: string,
  role: string,
  tenantId: string | null,
  email?: string | null
) {
  const normalizedRole = role.toUpperCase();

  if (normalizedRole === 'SUPER_ADMIN') {
    const access = await getPlatformUserAccess(userId, email);
    return access.allowed;
  }

  const student = ['STUDENT', 'PARENT'].includes(normalizedRole);
  const staff = ['TEACHER', 'FACULTY', 'DRIVER', 'OPERATIONS', 'ACCOUNTANT', 'FINANCE', 'ADMISSIONS', 'EXAM_CONTROLLER'].includes(normalizedRole);
  const institutionAdmin = ['ADMIN', 'INSTITUTION_ADMIN'].includes(normalizedRole);

  if (!student && !staff && !institutionAdmin) return true;

  // A short server-side cache removes repeated account-status round trips during
  // dashboard boot (session check + several API calls). Revocation remains a
  // separate per-request check, and deactivation visibility is bounded to 5s.
  const cacheKey = `auth:account-status:${normalizedRole}:${tenantId || 'none'}:${userId}`;
  const cached = await getCachedAsync<boolean>(cacheKey);
  if (cached !== null) return cached;

  let allowed = false;
  if (institutionAdmin) {
    // Institution-admin identities are represented by the institution row itself.
    if (tenantId && userId === tenantId) {
      const rows = await query<{ status: string | null }>(
        'SELECT status FROM institutions WHERE id::text = $1 LIMIT 1',
        [tenantId],
      );
      allowed = rows.length > 0 && String(rows[0].status || '').trim().toLowerCase() === 'active';
    }
  } else if (tenantId) {
    const rows = await query<{ status: string | null; inst_status: string | null }>(
      student
        ? `SELECT s.status, i.status AS inst_status
           FROM institutional_students s
           INNER JOIN institutions i ON i.id = s.institution_id
           WHERE s.id::text = $1 AND s.institution_id::text = $2 AND s.deleted_at IS NULL`
        : `SELECT s.status, i.status AS inst_status
           FROM institutional_staff s
           INNER JOIN institutions i ON i.id = s.institution_id
           WHERE s.id::text = $1 AND s.institution_id::text = $2`,
      [userId, tenantId],
    );
    allowed =
      rows.length > 0 &&
      String(rows[0].inst_status || '').trim().toLowerCase() === 'active' &&
      !isAccountDisabled(rows[0].status || 'active');
  }

  setCached(cacheKey, allowed, 5);
  return allowed;
}
