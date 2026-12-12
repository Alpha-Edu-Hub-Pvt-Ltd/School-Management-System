import { UserSession } from './rbac';
export type { UserSession };

import { requireSigningSecret } from './signing-secret';
export const SESSION_COOKIE_NAME = 'alpha_session';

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
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, providedSig] = parts;
    const expectedSig = await signPayload(payloadB64, requireSigningSecret('SESSION_SECRET'));

    if (!constantTimeEqualHex(expectedSig, providedSig)) {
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
