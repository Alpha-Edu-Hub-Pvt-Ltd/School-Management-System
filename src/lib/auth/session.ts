import { UserSession } from './rbac';
export type { UserSession };

import { requireSigningSecret } from './signing-secret';
export const SESSION_COOKIE_NAME = 'alpha_session';
const LEGACY_SESSION_MAX_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const TENANT_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEGACY_ROLES = new Set<UserSession['role']>([
  'super_admin',
  'institution_admin',
  'faculty',
  'accountant',
  'finance',
  'admissions',
  'exam_controller',
]);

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
 * Compare fixed-format HMAC hex digests without data-dependent early exit.
 * Reject malformed or differently sized signatures before the comparison loop.
 */
function constantTimeEqualHex(expected: string, provided: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(expected) || !/^[0-9a-f]{64}$/i.test(provided)) {
    return false;
  }

  let difference = 0;
  for (let index = 0; index < 64; index += 1) {
    difference |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  }
  return difference === 0;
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
  if (!token || token.length > 4096) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, providedSig] = parts;
    if (!/^[A-Za-z0-9_-]+$/.test(payloadB64)) return null;

    const expectedSig = await signPayload(payloadB64, requireSigningSecret('SESSION_SECRET'));
    if (!constantTimeEqualHex(expectedSig, providedSig)) {
      console.warn('[Security Warning] Tampered legacy session token detected.');
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf-8');
    // Reject non-canonical base64url encodings before trusting the decoded claims.
    if (Buffer.from(payloadJson, 'utf-8').toString('base64url') !== payloadB64) return null;

    const session = JSON.parse(payloadJson) as Partial<UserSession>;
    const now = Date.now();
    if (
      !session ||
      typeof session !== 'object' ||
      typeof session.userId !== 'string' ||
      session.userId.trim().length === 0 ||
      typeof session.name !== 'string' ||
      typeof session.email !== 'string' ||
      !session.role ||
      !LEGACY_ROLES.has(session.role) ||
      typeof session.issuedAt !== 'number' ||
      !Number.isFinite(session.issuedAt) ||
      typeof session.expiresAt !== 'number' ||
      !Number.isFinite(session.expiresAt) ||
      session.issuedAt > now + 60_000 ||
      session.expiresAt <= now ||
      session.expiresAt <= session.issuedAt ||
      session.expiresAt - session.issuedAt > LEGACY_SESSION_MAX_LIFETIME_MS
    ) return null;

    if (session.role === 'super_admin') {
      if (session.institutionId !== undefined && session.institutionId !== '') return null;
    } else if (
      typeof session.institutionId !== 'string' ||
      !TENANT_UUID_REGEX.test(session.institutionId)
    ) {
      return null;
    }

    if (session.institutionName !== undefined && typeof session.institutionName !== 'string') return null;
    return session as UserSession;
  } catch {
    return null;
  }
}
