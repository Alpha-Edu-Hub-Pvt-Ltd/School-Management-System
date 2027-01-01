import * as React from 'react';
import { getSessionFromCookies } from '@/lib/session';
import { getAuthoritativeUserFromClerk } from '@/lib/clerk-auth';
import { query } from '@/lib/db';
import type { JWTPayload, RoleType } from '@/types';

const serverCache =
  typeof (React as any).cache === 'function'
    ? (React as any).cache
    : (<T extends (...args: any[]) => any>(fn: T): T => fn);

// ============================================================================
// IN-MEMORY TTL CACHE FOR TENANT & USER METADATA (Cross-Request, Tenant-Isolated)
// ============================================================================

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const TENANT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const USER_CACHE_TTL_MS = 60 * 1000;       // 60 seconds

// Keyed strictly by tenantId to guarantee zero cross-tenant contamination
const tenantMetadataCache = new Map<string, CacheEntry<{
  id: string;
  name: string;
  board: string | null;
  slug: string;
  isActive: boolean;
} | null>>();

const academicYearCache = new Map<string, CacheEntry<{
  id: string;
  name: string;
  isCurrent: boolean;
} | null>>();

// Keyed strictly by userId
const userProfileCache = new Map<string, CacheEntry<{
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: RoleType;
  avatarUrl: string | null;
  tenantId: string | null;
} | null>>();

/**
 * Invalidates cached tenant metadata when updated.
 */
export function invalidateTenantCache(tenantId: string) {
  tenantMetadataCache.delete(tenantId);
  academicYearCache.delete(tenantId);
}

/**
 * Invalidates cached user profile.
 */
export function invalidateUserCache(userId: string) {
  userProfileCache.delete(userId);
}

// ============================================================================
// TENANT & ACADEMIC YEAR METADATA FETCHERS (Cached)
// ============================================================================

export async function getCachedTenantMeta(tenantId: string) {
  if (!tenantId || tenantId === 'global-platform-superadmin') return null;
  const now = Date.now();
  const cached = tenantMetadataCache.get(tenantId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const rows = await query<{
      id: string;
      name: string;
      slug: string;
      status: string;
      notes: any;
    }>(
      `SELECT id, name, slug, status, notes FROM institutions WHERE id::text = $1 LIMIT 1`,
      [tenantId]
    );
    const inst = rows[0];
    if (inst) {
      let parsedNotes: Record<string, any> = {};
      try {
        parsedNotes =
          typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes || {};
      } catch {}

      const tenant = {
        id: inst.id,
        name: inst.name,
        board: String(parsedNotes?.board || 'CBSE'),
        slug: inst.slug,
        isActive: String(inst.status || '').toLowerCase() === 'active',
      };
      tenantMetadataCache.set(tenantId, {
        data: tenant,
        expiresAt: now + TENANT_CACHE_TTL_MS,
      });
      return tenant;
    }
  } catch {}

  return null;
}

export async function getCachedAcademicYear(tenantId: string) {
  if (!tenantId) return null;
  const now = Date.now();
  const cached = academicYearCache.get(tenantId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const yr = new Date().getFullYear();
  const currentAcademicYear = {
    id: `ay-${yr}`,
    name: `${yr}-${String(yr + 1).slice(-2)}`,
    isCurrent: true,
  };
  academicYearCache.set(tenantId, {
    data: currentAcademicYear,
    expiresAt: now + TENANT_CACHE_TTL_MS,
  });
  return currentAcademicYear;
}

export async function getCachedUserProfile(userId: string) {
  if (!userId) return null;
  const now = Date.now();
  const cached = userProfileCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    const platformRows = await query<{
      id: string;
      full_name: string | null;
      email: string;
      role: string;
      institution_id: string | null;
    }>(
      `SELECT id, full_name, email, role, institution_id FROM platform_users WHERE id::text = $1 LIMIT 1`,
      [userId]
    );

    if (platformRows[0]) {
      const p = platformRows[0];
      const parts = String(p.full_name || p.email || 'User').trim().split(/\s+/);
      const user = {
        id: p.id,
        firstName: parts[0] || 'User',
        lastName: parts.slice(1).join(' '),
        email: p.email,
        role: (String(p.role).toUpperCase() as RoleType) || 'ADMIN',
        avatarUrl: null,
        tenantId: p.institution_id,
      };
      userProfileCache.set(userId, { data: user, expiresAt: now + USER_CACHE_TTL_MS });
      return user;
    }

    const staffRows = await query<{
      id: string;
      full_name: string | null;
      email: string | null;
      institution_id: string | null;
    }>(
      `SELECT id, full_name, email, institution_id FROM institutional_staff WHERE id::text = $1 LIMIT 1`,
      [userId]
    );

    if (staffRows[0]) {
      const s = staffRows[0];
      const parts = String(s.full_name || 'Faculty').trim().split(/\s+/);
      const user = {
        id: s.id,
        firstName: parts[0] || 'Faculty',
        lastName: parts.slice(1).join(' '),
        email: s.email || '',
        role: 'TEACHER' as RoleType,
        avatarUrl: null,
        tenantId: s.institution_id,
      };
      userProfileCache.set(userId, { data: user, expiresAt: now + USER_CACHE_TTL_MS });
      return user;
    }
  } catch {}

  return null;
}

// ============================================================================
// REQUEST-LEVEL MEMOIZED SESSION & AUTH CONTEXT (React.cache)
// ============================================================================

/**
 * Request-memoized session resolution.
 * Calling this multiple times in the same request (e.g. layout + page + guards)
 * executes the cookie/JWT validation EXACTLY ONCE.
 * Short-circuits Clerk check when Clerk is not configured to save latency.
 */
export const getEffectiveSession = serverCache(async () => {
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const isClerkConfigured = Boolean(
    clerkKey && clerkKey.startsWith('pk_') && !clerkKey.includes('placeholder')
  );

  // Fast-path: skip the entire Clerk round-trip when not configured
  const [clerkSession, session] = await Promise.all([
    isClerkConfigured ? getAuthoritativeUserFromClerk() : Promise.resolve(null),
    getSessionFromCookies(),
  ]);

  const effectiveRole = (clerkSession?.role || session?.role) as RoleType | undefined;
  const effectiveUserId = clerkSession?.appUser.userId || session?.sub;
  const effectiveEmail = clerkSession?.appUser.email || session?.email;
  const effectiveTenantId = clerkSession?.tenantId || session?.tenantId;

  return {
    clerkSession,
    session,
    role: effectiveRole,
    userId: effectiveUserId,
    email: effectiveEmail,
    tenantId: effectiveTenantId,
    isAuthenticated: Boolean(effectiveRole && effectiveUserId),
  };
});

export interface AuthenticatedContext {
  userId: string;
  role: RoleType;
  email: string;
  tenantId: string | null;
  isRootOwner?: boolean;
  platformPermissions?: string[];
  user: {
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    role: RoleType;
  };
  tenant: {
    name: string;
    board: string;
    slug: string;
  } | null;
  academicYear: {
    name: string;
  } | null;
}

/**
 * Consolidated high-performance authenticated context.
 * Performs zero redundant database roundtrips during navigation.
 */
export const getAuthenticatedContext = serverCache(async (): Promise<AuthenticatedContext | null> => {
  const auth = await getEffectiveSession();
  if (!auth.isAuthenticated || !auth.userId || !auth.role) {
    return null;
  }

  const isSuperAdmin = auth.role === 'SUPER_ADMIN';
  let isRootOwner = false;
  let platformPermissions: string[] | undefined;

  if (isSuperAdmin) {
    const { getPlatformUserAccess } = await import('@/lib/auth/account-status');
    const access = await getPlatformUserAccess(auth.userId, auth.email);
    if (!access.allowed) {
      return null;
    }
    isRootOwner = access.isRootOwner;
    platformPermissions = access.permissions;
  }

  const [dbUser, tenantMeta, academicYear] = await Promise.all([
    getCachedUserProfile(auth.userId),
    auth.tenantId ? getCachedTenantMeta(auth.tenantId) : null,
    auth.tenantId ? getCachedAcademicYear(auth.tenantId) : null,
  ]);

  const firstName = dbUser?.firstName || auth.session?.firstName || 'User';
  const lastName = dbUser?.lastName || auth.session?.lastName || '';
  const fullName = `${firstName} ${lastName}`.trim();
  const email = dbUser?.email || auth.email || '';
  const avatarUrl = dbUser?.avatarUrl || null;

  return {
    userId: auth.userId,
    role: auth.role,
    email,
    tenantId: auth.tenantId || null,
    isRootOwner: isSuperAdmin ? isRootOwner : false,
    platformPermissions,
    user: {
      firstName,
      lastName,
      fullName,
      email,
      avatarUrl,
      role: auth.role,
    },
    tenant: tenantMeta
      ? {
          name: tenantMeta.name,
          board: tenantMeta.board || 'CBSE',
          slug: tenantMeta.slug,
        }
      : null,
    academicYear: academicYear
      ? {
          name: academicYear.name,
        }
      : null,
  };
});
