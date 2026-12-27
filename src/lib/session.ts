import { canUseAccount } from '@/lib/auth/account-status';
import { cache } from 'react';
import { cookies } from 'next/headers';
import type { JWTPayload, RoleType } from '@/types';
import { Role } from '@/types';
import {
  createSessionToken,
  verifySessionToken,
  getJwtSecretKey,
} from '@/lib/jwt';
import { isSessionRevoked } from '@/lib/session-revocation';

export { createSessionToken, verifySessionToken, getJwtSecretKey };

export const SESSION_COOKIE_NAME = 'session_token';
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // 7 days (604800s) default

/**
 * Returns role-specific session TTL and JWT expiration:
 * - Student / Parent: 365 days (Lifetime session until explicit logout)
 * - Teacher: 30 days (Active persistent session until logout)
 * - School Admin / Super Admin: 7 days (Active session until logout / browser exit)
 */
export function getSessionMaxAgeForRole(role?: RoleType | string): { maxAgeSeconds: number; jwtExpiry: string } {
  switch (role) {
    case Role.STUDENT:
    case Role.PARENT:
      return { maxAgeSeconds: 365 * 24 * 60 * 60, jwtExpiry: '365d' }; // 1 year lifetime
    case Role.TEACHER:
      return { maxAgeSeconds: 30 * 24 * 60 * 60, jwtExpiry: '30d' }; // 30 days
    case Role.SUPER_ADMIN:
    case Role.ADMIN:
    default:
      return { maxAgeSeconds: 7 * 24 * 60 * 60, jwtExpiry: '7d' }; // 7 days
  }
}

export interface CookieSecurityOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax' | 'strict' | 'none';
  path: string;
  maxAge: number;
}

/**
 * Returns security-hardened cookie configuration:
 * - httpOnly: true (prevents XSS access)
 * - secure: true in production or when COOKIE_SECURE is set
 * - sameSite: 'lax' (defends against CSRF while permitting valid top-level links)
 * - path: '/'
 */
export function getSessionCookieOptions(maxAge: number = SESSION_MAX_AGE): CookieSecurityOptions {
  const isSecure =
    process.env.NODE_ENV === 'production' ||
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://') === true;

  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
    maxAge,
  };
}

/**
 * Sets the session cookie in HTTP-only mode with secure flags and custom maxAge.
 */
export async function setSessionCookie(token: string, maxAgeSeconds: number = SESSION_MAX_AGE): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(maxAgeSeconds));
}

/**
 * Deletes the session cookie to log the user out.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, '', getSessionCookieOptions(0));
}

let testSessionOverride: JWTPayload | null = null;

/**
 * For testing and offline verification only.
 */
export function setTestSessionOverride(session: JWTPayload | null) {
  testSessionOverride = session;
}

/**
 * Extracts and verifies the current session from incoming request cookies,
 * checking whether the token has been revoked. Deduplicated per request lifecycle via React cache.
 */
const safeCache = typeof cache === 'function' ? cache : (<T extends (...args: any[]) => any>(fn: T): T => fn);

export const getSessionFromCookies = safeCache(async function getSessionFromCookies(): Promise<JWTPayload | null> {
  let token: string | undefined;

  try {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  } catch {
    // If called outside request context (e.g. test runner, background job)
    if (process.env.NODE_ENV !== 'production' && testSessionOverride) {
      return testSessionOverride;
    }
    return null;
  }

  if (!token) {
    if (process.env.NODE_ENV !== 'production' && testSessionOverride) {
      return testSessionOverride;
    }
    return null;
  }

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  // Check if session has been revoked (e.g. after password change, reset, or logout)
  if (payload.sub && payload.iat) {
    const revoked = await isSessionRevoked(payload.sub, payload.issuedAtMs ? payload.issuedAtMs / 1000 : payload.iat);
    if (revoked) return null;
  }

  return (await canUseAccount(payload.sub, payload.role, payload.tenantId)) ? payload : null;
});

/**
 * Resolves the primary dashboard landing route based on user role.
 * Note: Students and Parents both use the same student dashboard (/).
 */
export function getRoleDefaultPath(role: RoleType): string {
  switch (role) {
    case Role.SUPER_ADMIN:
      return '/new-superadmin';
    case Role.ADMIN:
      return '/institution';
    case Role.FINANCE:
    case Role.ACCOUNTANT:
      return '/finance';
    case Role.ADMISSIONS:
      return '/admissions';
    case Role.EXAM_CONTROLLER:
      return '/exam-controller';
    case Role.OPERATIONS:
      return '/operations';
    case Role.TEACHER:
      return '/new-teacher';
    case Role.STUDENT:
    case Role.PARENT:
      return '/login?studentApp=1';
    default:
      return '/login';
  }
}

/**
 * Checks if a given role is allowed access to a target path.
 */
export function isRouteAllowedForRole(role: RoleType, pathname: string): boolean {
  // Super admin can inspect all dashboards
  if (role === Role.SUPER_ADMIN) return true;

  if (pathname.startsWith('/new-superadmin')) {
    return false;
  }

  if (pathname.startsWith('/institution')) {
    return role === Role.ADMIN || role === Role.ACCOUNTANT;
  }

  if (pathname.startsWith('/new-teacher')) {
    return role === Role.TEACHER || role === Role.ADMIN;
  }

  if (pathname.startsWith('/new-student')) {
    return false;
  }

  return true;
}
