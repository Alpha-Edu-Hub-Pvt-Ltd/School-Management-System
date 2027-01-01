import * as React from 'react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { isAuthorizedSuperAdminEmail } from '@/lib/auth/superadmin';
import { Role, type RoleType, type UserSession } from '@/types';

const serverCache =
  typeof (React as any).cache === 'function'
    ? (React as any).cache
    : (<T extends (...args: any[]) => any>(fn: T): T => fn);

export const STUDENT_MAX_SESSION_MS = 365 * 24 * 60 * 60 * 1000;
export const TEACHER_MAX_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const ADMIN_MAX_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthoritativeClerkSession {
  clerkUserId: string;
  appUser: UserSession;
  tenantId: string | null;
  role: RoleType;
  authTimestamp: number;
  sessionExpiresAt: number;
  isSessionExpired: boolean;
  mustReauthenticate: boolean;
}

export function getRoleSessionLifetimeMs(role: RoleType | string): number {
  switch (role) {
    case Role.STUDENT:
    case Role.PARENT:
      return STUDENT_MAX_SESSION_MS;
    case Role.TEACHER:
      return TEACHER_MAX_SESSION_MS;
    case Role.SUPER_ADMIN:
    case Role.ADMIN:
    default:
      return ADMIN_MAX_SESSION_MS;
  }
}

export function isSessionExpired(
  authTimestamp: number,
  role: RoleType | string,
  currentTime: number = Date.now()
): boolean {
  const lifetimeMs = getRoleSessionLifetimeMs(role);
  return currentTime > authTimestamp + lifetimeMs;
}

/**
 * Resolves the authenticated Clerk identity against live Supabase PostgreSQL tables
 * (platform_users, institutional_staff, and institutions) without relying on Prisma models.
 */
export const getAuthoritativeUserFromClerk = serverCache(async function getAuthoritativeUserFromClerk(): Promise<AuthoritativeClerkSession | null> {
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const isClerkConfigured = Boolean(
    clerkKey && clerkKey.startsWith('pk_') && !clerkKey.includes('placeholder')
  );

  if (!isClerkConfigured) {
    return null;
  }

  let clerkUserId: string | null = null;
  let sessionClaims: any = null;

  try {
    const clerkAuth = await auth();
    clerkUserId = clerkAuth.userId;
    sessionClaims = clerkAuth.sessionClaims;
  } catch {
    return null;
  }

  if (!clerkUserId) {
    return null;
  }

  let primaryEmail = '';
  let firstName = 'User';
  let lastName = '';
  let avatarUrl: string | null = null;

  try {
    const clerkUser = await currentUser();
    primaryEmail =
      clerkUser?.emailAddresses?.find(
        (e) => e.id === clerkUser.primaryEmailAddressId && e.verification?.status === 'verified'
      )?.emailAddress?.toLowerCase().trim() || '';
    firstName = clerkUser?.firstName || 'User';
    lastName = clerkUser?.lastName || '';
    avatarUrl = clerkUser?.imageUrl || null;
  } catch {
    return null;
  }

  if (!primaryEmail) {
    return null;
  }

  const iatSeconds = (sessionClaims?.iat as number) || (sessionClaims?.auth_time as number) || Math.floor(Date.now() / 1000);
  const authTimestamp = iatSeconds * 1000;

  let resolvedUser: {
    id: string;
    tenantId: string | null;
    role: RoleType;
    email: string;
    firstName: string;
    lastName: string;
    mustChangePassword: boolean;
  } | null = null;

  try {
    if (isAuthorizedSuperAdminEmail(primaryEmail)) {
      const { isRootOwnerEmail } = await import('@/lib/auth/superadmin');
      const { isAccountDisabled } = await import('@/lib/auth/account-status');
      const isRoot = isRootOwnerEmail(primaryEmail);
      let adminRows: Array<{ id: string; full_name: string; email: string; status: string | null }> = [];
      try {
        adminRows = await query<{ id: string; full_name: string; email: string; status: string | null }>(
          `SELECT id, full_name, email, status FROM platform_users WHERE LOWER(TRIM(email)) = LOWER(TRIM($1)) LIMIT 1;`,
          [primaryEmail]
        );
      } catch {
        if (!isRoot) return null;
      }

      const existing = adminRows[0];
      if (!isRoot) {
        if (!existing) return null;
        const status = String(existing.status || '').trim().toLowerCase();
        if (isAccountDisabled(status) || status !== 'active') return null;
      }

      const parts = String(existing?.full_name || `${firstName} ${lastName}`).trim().split(/\s+/);
      resolvedUser = {
        id: existing?.id || clerkUserId,
        tenantId: null,
        role: Role.SUPER_ADMIN,
        email: primaryEmail,
        firstName: parts[0] || firstName,
        lastName: parts.slice(1).join(' ') || lastName,
        mustChangePassword: false,
      };
    }

    if (!resolvedUser) {
      const staffRows = await query<{
        id: string;
        institution_id: string;
        full_name: string;
        email: string;
        status: string;
        inst_status: string;
      }>(
        `SELECT s.id, s.institution_id, s.full_name, s.email, s.status, i.status AS inst_status
         FROM institutional_staff s
         JOIN institutions i ON i.id = s.institution_id
         WHERE LOWER(s.email) = LOWER($1)
         LIMIT 1;`,
        [primaryEmail]
      ).catch(fallbackOnOptionalError([]));

      const staff = staffRows[0];
      if (staff && String(staff.status || 'active').toLowerCase() === 'active' && String(staff.inst_status || '').toLowerCase() === 'active') {
        const parts = String(staff.full_name || firstName).trim().split(/\s+/);
        resolvedUser = {
          id: staff.id,
          tenantId: staff.institution_id,
          role: Role.TEACHER,
          email: staff.email,
          firstName: parts[0] || firstName,
          lastName: parts.slice(1).join(' ') || lastName,
          mustChangePassword: false,
        };
      }
    }

    if (!resolvedUser) {
      const instRows = await query<{ id: string; name: string; contact_email: string; status: string }>(
        `SELECT id, name, contact_email, status
         FROM institutions
         WHERE LOWER(contact_email) = LOWER($1)
         LIMIT 1;`,
        [primaryEmail]
      ).catch(fallbackOnOptionalError([]));

      const inst = instRows[0];
      if (inst && String(inst.status || '').toLowerCase() === 'active') {
        resolvedUser = {
          id: inst.id,
          tenantId: inst.id,
          role: Role.ADMIN,
          email: inst.contact_email,
          firstName: inst.name,
          lastName: 'Administrator',
          mustChangePassword: false,
        };
      }
    }
  } catch (dbErr) {
    console.warn('[CLERK-AUTH] DB lookup warning:', dbErr);
  }

  if (!resolvedUser) {
    return null;
  }

  const lifetimeMs = getRoleSessionLifetimeMs(resolvedUser.role);
  const sessionExpiresAt = authTimestamp + lifetimeMs;
  const expired = Date.now() > sessionExpiresAt;

  const appUser: UserSession = {
    userId: resolvedUser.id,
    tenantId: resolvedUser.tenantId,
    role: resolvedUser.role,
    email: resolvedUser.email,
    firstName: resolvedUser.firstName,
    lastName: resolvedUser.lastName,
    avatarUrl,
    mustChangePassword: resolvedUser.mustChangePassword,
  };

  return {
    clerkUserId,
    appUser,
    tenantId: resolvedUser.tenantId,
    role: resolvedUser.role,
    authTimestamp,
    sessionExpiresAt,
    isSessionExpired: expired,
    mustReauthenticate: expired,
  };
});

export async function linkClerkAccount(
  appUserId: string,
  clerkUserId: string,
  _adminUserId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await query(
      `UPDATE institutional_staff
       SET account_access = COALESCE(account_access, '{}'::jsonb) || jsonb_build_object('clerk_user_id', $1),
           updated_at = NOW()
       WHERE id::text = $2;`,
      [clerkUserId, appUserId]
    );
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to link Clerk account';
    return { success: false, error: msg };
  }
}
