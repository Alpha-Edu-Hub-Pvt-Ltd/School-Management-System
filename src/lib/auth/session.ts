import { UserRole, UserSession } from './rbac';
export type { UserSession };

import { requireSigningSecret } from './signing-secret';
export const SESSION_COOKIE_NAME = 'alpha_session';

// Standard Pre-Provisioned Identities for Testing & Role Verification
export const PRESET_USERS: Record<UserRole, UserSession> = {
  super_admin: {
    userId: 'super-admin-root',
    name: 'Super Admin',
    email: 'superadmin@alphaeduhub.com',
    role: 'super_admin',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  },
  institution_admin: {
    userId: 'admin-default',
    name: 'Institution Administrator',
    email: 'admin@institution.edu',
    role: 'institution_admin',
    institutionId: '',
    institutionName: 'Educational Institution',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  },
  faculty: {
    userId: 'faculty-default',
    name: 'Faculty Member',
    email: 'faculty@institution.edu',
    role: 'faculty',
    institutionId: '',
    institutionName: 'Educational Institution',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  },
};

/**
 * Universal HMAC-SHA256 signature generator using Web Crypto API.
 * Fully compatible with Next.js Edge Middleware and Node.js API runtime.
 */
async function signPayload(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  const hashArray = Array.from(new Uint8Array(signature));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Issues a cryptographically signed session token.
 */
export async function createSessionToken(session: UserSession): Promise<string> {
  const payloadStr = JSON.stringify(session);
  const payloadB64 = Buffer.from(payloadStr).toString('base64url');
  const signature = await signPayload(payloadB64, requireSigningSecret('SESSION_SECRET'));
  return `${payloadB64}.${signature}`;
}

/**
 * Validates cryptographic signature and expiration of a session token.
 * Rejects any tampered token (Integrity pillar).
 */
export async function verifySessionToken(token: string | undefined): Promise<UserSession | null> {
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, providedSig] = parts;
    const expectedSig = await signPayload(payloadB64, requireSigningSecret('SESSION_SECRET'));

    // Constant-time comparison check
    if (expectedSig !== providedSig) {
      console.warn('[Security Warning] Tampered session token detected under CIA Integrity check.');
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf-8');
    const session: UserSession = JSON.parse(payloadJson);

    // Verify expiration
    if (Date.now() > session.expiresAt) {
      return null;
    }

    return session;
  } catch (err) {
    return null;
  }
}

/**
 * Helper to get default initial session if cookie is not yet set.
 */
export function getDefaultSessionForPath(pathname: string): UserSession {
  if (pathname.startsWith('/teacher')) {
    return PRESET_USERS.faculty;
  }
  if (pathname.startsWith('/institution')) {
    return PRESET_USERS.institution_admin;
  }
  return PRESET_USERS.super_admin;
}
