import { SignJWT, jwtVerify } from 'jose';
import type { JWTPayload, RoleType } from '@/types';

import { requireSigningSecret } from '@/lib/auth/signing-secret';

export function getJwtSecretKey(): Uint8Array {
  return new TextEncoder().encode(requireSigningSecret('JWT_SECRET'));
}

/**
 * Creates a signed JWT session token with customizable expiration time (e.g. '7d', '24h', '4h').
 */
export async function createSessionToken(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
  expiresIn: string = '7d'
): Promise<string> {
  const key = getJwtSecretKey();
  return new SignJWT({ ...payload, issuedAtMs: Date.now() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(key);
}

/**
 * Verifies and decodes a signed JWT session token.
 * Returns null if token is expired, corrupted, tampered with, or signature is invalid.
 */
export async function verifySessionToken(token: string): Promise<JWTPayload | null> {
  if (!token || typeof token !== 'string') return null;

  try {
    const key = getJwtSecretKey();
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
    });

    if (!payload.sub || typeof payload.sub !== 'string') {
      return null;
    }
    if (!payload.role || typeof payload.role !== 'string') {
      return null;
    }

    return {
      sub: payload.sub as string,
      tenantId: (payload.tenantId as string) || null,
      role: payload.role as RoleType,
      email: (payload.email as string) || '',
      firstName: payload.firstName as string | undefined,
      lastName: payload.lastName as string | undefined,
      mustChangePassword: Boolean(payload.mustChangePassword),
      issuedAtMs: typeof payload.issuedAtMs === 'number' ? payload.issuedAtMs : undefined,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
