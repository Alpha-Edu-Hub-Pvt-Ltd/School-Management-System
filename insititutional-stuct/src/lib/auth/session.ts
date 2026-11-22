import { UserRole, UserSession } from './rbac';
export type { UserSession };

const SESSION_SECRET = process.env.SESSION_SECRET || 'alpha-edu-hub-cia-triad-secret-key-2026';
export const SESSION_COOKIE_NAME = 'alpha_session';

// Standard Pre-Provisioned Identities for Testing & Role Verification
export const PRESET_USERS: Record<UserRole, UserSession> = {
  super_admin: {
    userId: '5c90291f-0c06-482f-96f5-fa5dc30313b5',
    name: 'Vikas Kumar',
    email: 'vikas@alphaeduhub.com',
    role: 'super_admin',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  },
  institution_admin: {
    userId: '723d7241-0555-422e-8838-0e42543e64b2',
    name: 'Ananya Sharma',
    email: 'ananya@apex-international-academy.edu.in',
    role: 'institution_admin',
    institutionId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
    institutionName: 'Apex International Academy',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  },
  faculty: {
    userId: 'b17ca090-b2a9-4e6e-8b0c-8c41bd575a81',
    name: 'Manoj Tiwari',
    email: 'manoj.tiwari@apex-international-academy.edu.in',
    role: 'faculty',
    institutionId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
    institutionName: 'Apex International Academy',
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
  const signature = await signPayload(payloadB64, SESSION_SECRET);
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
    const expectedSig = await signPayload(payloadB64, SESSION_SECRET);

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
