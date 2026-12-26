import { SignJWT, jwtVerify } from 'jose';
import type { JWTPayload, RoleType } from '@/types';

import { requireSigningSecret } from '@/lib/auth/signing-secret';

export const JWT_ISSUER = 'https://alphaeduhub.in';
export const JWT_AUDIENCE = 'alphaeduhub-web';
const VALID_ROLES = new Set<string>([
  'SUPER_ADMIN',
  'ADMIN',
  'TEACHER',
  'ACCOUNTANT',
  'PARENT',
  'STUDENT',
]);
const MAX_SESSION_LIFETIME_SECONDS = 366 * 24 * 60 * 60;
const TENANT_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getJwtSecretKey(): Uint8Array {
  return new TextEncoder().encode(requireSigningSecret('JWT_SECRET'));
}

/**
 * Creates a signed JWT session token. Newly issued tokens always carry an
 * explicit issuer and audience; legacy tokens remain verifiable during rollout.
 */
export async function createSessionToken(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
  expiresIn: string = '7d'
): Promise<string> {
  const key = getJwtSecretKey();
  return new SignJWT({ ...payload, issuedAtMs: Date.now() })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

/**
 * Verifies signature, registered claims, application claims, role and tenant
 * context. Tokens issued before issuer/audience enforcement are accepted only
 * when BOTH claims are absent, allowing a bounded compatibility rollout.
 */
export async function verifySessionToken(token: string): Promise<JWTPayload | null> {
  if (!token || typeof token !== 'string' || token.length > 8192) return null;

  try {
    const key = getJwtSecretKey();
    const { payload, protectedHeader } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
    });

    if (protectedHeader.typ !== undefined && protectedHeader.typ !== 'JWT') return null;
    if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) return null;
    if (typeof payload.role !== 'string' || !VALID_ROLES.has(payload.role)) return null;
    if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat)) return null;
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return null;

    const now = Math.floor(Date.now() / 1000);
    if (payload.iat > now + 60 || payload.exp <= payload.iat) return null;
    if (payload.exp - payload.iat > MAX_SESSION_LIFETIME_SECONDS) return null;

    // Accept pre-hardening tokens only when both registered claims are absent.
    const hasIssuer = payload.iss !== undefined;
    const hasAudience = payload.aud !== undefined;
    if (hasIssuer !== hasAudience) return null;
    if (hasIssuer) {
      if (payload.iss !== JWT_ISSUER) return null;
      const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
      if (!audiences.includes(JWT_AUDIENCE)) return null;
    }

    const rawTenantId = payload.tenantId;
    if (rawTenantId !== null && typeof rawTenantId !== 'string') return null;
    // Older Super Admin OAuth tokens used this sentinel before root identities
    // were normalized to tenantId=null. Accept only that exact legacy value.
    const tenantId = payload.role === 'SUPER_ADMIN' && rawTenantId === 'global-platform-superadmin'
      ? null
      : rawTenantId;
    if (payload.role !== 'SUPER_ADMIN' && (
      typeof tenantId !== 'string' || !TENANT_UUID_REGEX.test(tenantId)
    )) return null;
    if (payload.role === 'SUPER_ADMIN' && tenantId !== null) return null;

    if (payload.email !== undefined && typeof payload.email !== 'string') return null;
    if (payload.firstName !== undefined && typeof payload.firstName !== 'string') return null;
    if (payload.lastName !== undefined && typeof payload.lastName !== 'string') return null;
    if (payload.mustChangePassword !== undefined && typeof payload.mustChangePassword !== 'boolean') return null;
    let erpWorkspaces: string[] | undefined;
    if (payload.erpWorkspaces !== undefined) {
      if (
        !Array.isArray(payload.erpWorkspaces) ||
        payload.erpWorkspaces.length > 20 ||
        payload.erpWorkspaces.some((w) => typeof w !== 'string' || !/^[a-z0-9_]{1,32}$/.test(w))
      ) {
        return null;
      }
      erpWorkspaces = payload.erpWorkspaces as string[];
    }
    if (payload.issuedAtMs !== undefined && (
      typeof payload.issuedAtMs !== 'number' ||
      !Number.isFinite(payload.issuedAtMs) ||
      Math.abs(payload.issuedAtMs / 1000 - payload.iat) > 60
    )) return null;

    return {
      sub: payload.sub,
      tenantId: tenantId as string | null,
      role: payload.role as RoleType,
      email: (payload.email as string) || '',
      firstName: payload.firstName as string | undefined,
      lastName: payload.lastName as string | undefined,
      mustChangePassword: payload.mustChangePassword === true,
      ...(erpWorkspaces ? { erpWorkspaces } : {}),
      issuedAtMs: typeof payload.issuedAtMs === 'number' ? payload.issuedAtMs : undefined,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
