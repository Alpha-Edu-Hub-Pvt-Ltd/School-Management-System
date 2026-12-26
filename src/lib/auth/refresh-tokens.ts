import { createHash, randomBytes, randomUUID } from 'crypto';
import { getDbPool } from '@/lib/db';
import { isSessionRevoked, revokeAllUserSessions } from '@/lib/session-revocation';
import type { RoleType } from '@/types';

export interface RefreshIdentity {
  userId: string;
  tenantId: string | null;
  role: RoleType;
  email: string;
  firstName?: string;
  lastName?: string;
  mustChangePassword?: boolean;
}

interface RefreshMetadata {
  userAgent?: string;
  ipAddress?: string;
}

interface StoredRefreshIdentity extends RefreshIdentity {
  familyId: string;
}

export type RefreshRotationResult =
  | { ok: true; identity: RefreshIdentity; token: string; maxAgeSeconds: number }
  | { ok: false; replayDetected?: boolean; userId?: string };

const DAY_SECONDS = 24 * 60 * 60;

export function getRefreshTokenLifetime(role: RoleType): number {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
    case 'ACCOUNTANT':
    case 'FINANCE':
    case 'ADMISSIONS':
    case 'EXAM_CONTROLLER':
      return 30 * DAY_SECONDS;
    case 'TEACHER':
    case 'STUDENT':
    case 'PARENT':
      return 90 * DAY_SECONDS;
    default:
      return 30 * DAY_SECONDS;
  }
}

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function createOpaqueToken(): string {
  return randomBytes(48).toString('base64url');
}

async function insertRefreshToken(
  client: any,
  identity: RefreshIdentity,
  familyId: string,
  token: string,
  metadata: RefreshMetadata,
  maxAgeSeconds: number
): Promise<void> {
  await client.query(
    `INSERT INTO auth_refresh_tokens (
       id, subject_id, tenant_id, role, email, first_name, last_name,
       must_change_password, family_id, token_hash, user_agent, ip_address, expires_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
       NOW() + ($13::int * INTERVAL '1 second')
     );`,
    [
      randomUUID(),
      identity.userId,
      identity.tenantId,
      identity.role,
      identity.email,
      identity.firstName || null,
      identity.lastName || null,
      identity.mustChangePassword === true,
      familyId,
      hashRefreshToken(token),
      metadata.userAgent || null,
      metadata.ipAddress || null,
      maxAgeSeconds,
    ]
  );
}

export async function issueRefreshToken(
  identity: RefreshIdentity,
  metadata: RefreshMetadata = {}
): Promise<{ token: string; maxAgeSeconds: number }> {
  const token = createOpaqueToken();
  const familyId = randomUUID();
  const maxAgeSeconds = getRefreshTokenLifetime(identity.role);
  const client = await getDbPool().connect();
  try {
    await insertRefreshToken(client, identity, familyId, token, metadata, maxAgeSeconds);
    return { token, maxAgeSeconds };
  } finally {
    client.release();
  }
}

/**
 * Rotate a one-time opaque refresh token. The old row is locked and marked
 * consumed in the same transaction that inserts its replacement. Reuse of a
 * consumed token revokes the entire family and all access sessions for user.
 */
export async function rotateRefreshToken(
  token: string,
  metadata: RefreshMetadata = {}
): Promise<RefreshRotationResult> {
  if (!token || token.length > 256) return { ok: false };

  const client = await getDbPool().connect();
  let replayUserId: string | null = null;
  let result: RefreshRotationResult = { ok: false };

  try {
    await client.query('BEGIN');
    const selected = await client.query(
      `SELECT id, subject_id, tenant_id, role, email, first_name, last_name,
              must_change_password, family_id, expires_at, consumed_at, revoked_at, created_at
       FROM auth_refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE;`,
      [hashRefreshToken(token)]
    );

    const row = selected.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return { ok: false };
    }

    const identity: RefreshIdentity = {
      userId: row.subject_id,
      tenantId: row.tenant_id,
      role: row.role as RoleType,
      email: row.email,
      firstName: row.first_name || undefined,
      lastName: row.last_name || undefined,
      mustChangePassword: row.must_change_password === true,
    };
    const expired = new Date(row.expires_at).getTime() <= Date.now();
    const sessionRevoked = await isSessionRevoked(
      identity.userId,
      new Date(row.created_at).getTime() / 1000
    );

    if (row.consumed_at || row.revoked_at || expired || sessionRevoked) {
      await client.query(
        `UPDATE auth_refresh_tokens
         SET revoked_at = COALESCE(revoked_at, NOW())
         WHERE family_id = $1;`,
        [row.family_id]
      );
      await client.query('COMMIT');
      if (row.consumed_at || sessionRevoked) replayUserId = identity.userId;
      result = { ok: false, replayDetected: Boolean(row.consumed_at || sessionRevoked), userId: identity.userId };
    } else {
      const consumed = await client.query(
        `UPDATE auth_refresh_tokens
         SET consumed_at = NOW()
         WHERE id = $1 AND consumed_at IS NULL AND revoked_at IS NULL
         RETURNING id;`,
        [row.id]
      );
      if (consumed.rowCount !== 1) {
        await client.query('ROLLBACK');
        return { ok: false };
      }

      const nextToken = createOpaqueToken();
      const maxAgeSeconds = getRefreshTokenLifetime(identity.role);
      await insertRefreshToken(client, identity, row.family_id, nextToken, metadata, maxAgeSeconds);
      await client.query('COMMIT');
      result = { ok: true, identity, token: nextToken, maxAgeSeconds };
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (replayUserId) {
    await revokeAllUserSessions(replayUserId, { failClosed: true });
  }
  return result;
}

export async function revokeAllRefreshTokensForUser(userId: string): Promise<void> {
  if (process.env.AUTH_REFRESH_TOKENS_ENABLED !== 'true' || !userId) return;
  await getDbPool().query(
    `UPDATE auth_refresh_tokens
     SET revoked_at = COALESCE(revoked_at, NOW())
     WHERE subject_id = $1 AND revoked_at IS NULL;`,
    [userId]
  );
}

export async function revokeRefreshTokenFamily(token: string): Promise<void> {
  if (process.env.AUTH_REFRESH_TOKENS_ENABLED !== 'true' || !token || token.length > 256) return;
  await getDbPool().query(
    `UPDATE auth_refresh_tokens
     SET revoked_at = COALESCE(revoked_at, NOW())
     WHERE family_id = (
       SELECT family_id FROM auth_refresh_tokens WHERE token_hash = $1 LIMIT 1
     ) AND revoked_at IS NULL;`,
    [hashRefreshToken(token)]
  );
}
