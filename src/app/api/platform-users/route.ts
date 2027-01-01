import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDbPool, query, getHttpErrorStatus } from '@/lib/db';
import { requireRootOwner } from '@/lib/auth/guards';
import { isAuthorizedSuperAdminEmail, isRootOwnerEmail } from '@/lib/auth/superadmin';
import { invalidateAccountStatusCache } from '@/lib/auth/account-status';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import {
  PLATFORM_PERMISSIONS,
  deriveDefaultAccessScope,
  formatLastActive,
  formatPlatformRoleLabel,
  getInitials,
  isUniqueConstraintError,
  normalizePlatformEmail,
  normalizePlatformPermissions,
  validateInvitePlatformUserInput,
  validateUpdatePlatformUserInput,
} from '@/lib/auth/platform-users';

export const dynamic = 'force-dynamic';

interface PlatformUserRow {
  id: string;
  full_name: string | null;
  email: string;
  role: string | null;
  avatar_initials: string | null;
  access_scope: string | null;
  permissions: unknown;
  status: string | null;
  last_active: string | Date | null;
  invited_by_email: string | null;
  invited_at: string | Date | null;
  created_at: string | Date | null;
  updated_at: string | Date | null;
}

function serializePlatformUser(row: PlatformUserRow) {
  const email = normalizePlatformEmail(row.email || '');
  const rootOwner = isRootOwnerEmail(email);
  const roleKey = String(row.role || '').trim().toLowerCase();
  const permissions = rootOwner
    ? [...PLATFORM_PERMISSIONS]
    : normalizePlatformPermissions(row.permissions);
  const status = String(row.status || 'active').trim().toLowerCase();
  const accessScope = rootOwner
    ? 'Full Access (Root Owner)'
    : (row.access_scope?.trim() || deriveDefaultAccessScope((roleKey || 'auditor') as any, permissions));

  return {
    id: row.id,
    name: row.full_name || email,
    email,
    roleKey: roleKey || 'unknown',
    role: rootOwner ? 'Root Owner' : formatPlatformRoleLabel(roleKey),
    initials: row.avatar_initials || getInitials(row.full_name, email),
    status,
    access: accessScope,
    accessScope,
    permissions,
    isRootOwner: rootOwner,
    loginAllowlisted: isAuthorizedSuperAdminEmail(email),
    invitedByEmail: row.invited_by_email || null,
    invitedAt: row.invited_at ? new Date(row.invited_at).toISOString() : null,
    lastActive: formatLastActive(row.last_active),
    lastActiveAt: row.last_active ? new Date(row.last_active).toISOString() : null,
  };
}

function getSafeErrorResponse(error: unknown, fallbackMessage: string) {
  const status = getHttpErrorStatus(error);
  const message = status >= 500 ? fallbackMessage : fallbackMessage;
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function GET(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const users = await query<PlatformUserRow>(`
      SELECT
        id, full_name, email, role, avatar_initials, access_scope,
        permissions, status, last_active, invited_by_email, invited_at,
        created_at, updated_at
      FROM platform_users
      ORDER BY created_at ASC;
    `);

    return NextResponse.json(
      {
        success: true,
        users: users.map(serializePlatformUser),
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('[PLATFORM_USERS_GET_ERROR]:', error);
    return getSafeErrorResponse(error, 'Failed to load platform users.');
  }
}

export async function POST(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const parsed = validateInvitePlatformUserInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, error: parsed.error },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  if (isRootOwnerEmail(parsed.email)) {
    return NextResponse.json(
      { success: false, error: 'Root Owner accounts are managed via system configuration and cannot be invited or overwritten.' },
      { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const client = await getDbPool().connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT id FROM platform_users WHERE LOWER(TRIM(email)) = $1 LIMIT 1;`,
      [parsed.email]
    );
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'A platform user with this email address already exists.' },
        { status: 409, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const newId = randomUUID();
    const initials = getInitials(parsed.fullName, parsed.email);
    const inserted = await client.query(
      `INSERT INTO platform_users (
         id, full_name, email, role, avatar_initials, access_scope, permissions,
         status, invited_by_email, invited_at, permissions_initialized_at,
         created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'invited', $8, NOW(), NOW(), NOW(), NOW())
       RETURNING
         id, full_name, email, role, avatar_initials, access_scope,
         permissions, status, last_active, invited_by_email, invited_at,
         created_at, updated_at;`,
      [
        newId,
        parsed.fullName,
        parsed.email,
        parsed.role,
        initials,
        parsed.accessScope,
        JSON.stringify(parsed.permissions),
        auth.actor.email,
      ]
    );

    const auditDetails =
      `Invited ${parsed.email} as ${parsed.role} with explicit permissions [${parsed.permissions.join(', ')}] (status=invited; no email sent automatically).`;
    await client.query(
      `INSERT INTO audit_logs (
         id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
      [
        randomUUID(),
        auth.actor.name || 'Root Owner',
        auth.actor.email,
        'PLATFORM_USER_INVITED',
        'platform_users',
        newId,
        auditDetails,
        'info',
      ]
    );

    await client.query('COMMIT');

    const user = serializePlatformUser(inserted.rows[0]);
    return NextResponse.json(
      {
        success: true,
        user,
        emailSent: false,
        message: user.loginAllowlisted
          ? `Invitation record saved for ${user.email} with status "Invited". No email was sent automatically.`
          : `Invitation record saved for ${user.email} with status "Invited". No email was sent automatically, and this email cannot sign in until added to SUPERADMIN_GOOGLE_EMAILS.`,
      },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (isUniqueConstraintError(error)) {
      return NextResponse.json(
        { success: false, error: 'A platform user with this email address already exists.' },
        { status: 409, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    console.error('[PLATFORM_USERS_POST_ERROR]:', error);
    return getSafeErrorResponse(error, 'Failed to create platform user invitation.');
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const parsed = validateUpdatePlatformUserInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, error: parsed.error },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const client = await getDbPool().connect();
  let updatedRow: PlatformUserRow | null = null;
  let shouldRevokeSessions = false;

  try {
    await client.query('BEGIN');

    const targetRes = await client.query(
      `SELECT
         id, full_name, email, role, avatar_initials, access_scope,
         permissions, status, last_active, invited_by_email, invited_at,
         created_at, updated_at
       FROM platform_users
       WHERE id::text = $1
       FOR UPDATE;`,
      [parsed.id]
    );

    const target = targetRes.rows[0];
    if (!target) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'Platform user not found.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (isRootOwnerEmail(target.email)) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { success: false, error: 'Root Owner accounts are protected and cannot be modified, demoted, or suspended.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const prevRole = String(target.role || '').trim().toLowerCase();
    const prevStatus = String(target.status || 'active').trim().toLowerCase();
    const prevPermissions = normalizePlatformPermissions(target.permissions);

    const nextRole = parsed.role ?? (prevRole as any);
    const nextStatus = parsed.status ?? prevStatus;
    const nextPermissions = parsed.permissions ?? prevPermissions;
    const nextAccessScope =
      parsed.accessScope !== undefined
        ? (parsed.accessScope || deriveDefaultAccessScope(nextRole, nextPermissions))
        : (parsed.permissions !== undefined || parsed.role !== undefined
            ? deriveDefaultAccessScope(nextRole, nextPermissions)
            : (target.access_scope || deriveDefaultAccessScope(nextRole, nextPermissions)));

    const updateRes = await client.query(
      `UPDATE platform_users
       SET role = $2,
           status = $3,
           permissions = $4::jsonb,
           access_scope = $5,
           permissions_initialized_at = COALESCE(permissions_initialized_at, NOW()),
           updated_at = NOW()
       WHERE id = $1
       RETURNING
         id, full_name, email, role, avatar_initials, access_scope,
         permissions, status, last_active, invited_by_email, invited_at,
         created_at, updated_at;`,
      [
        target.id,
        nextRole,
        nextStatus,
        JSON.stringify(nextPermissions),
        nextAccessScope,
      ]
    );
    updatedRow = updateRes.rows[0];

    const roleChanged = parsed.role !== undefined && parsed.role !== prevRole;
    const permsChanged =
      parsed.permissions !== undefined &&
      JSON.stringify(nextPermissions) !== JSON.stringify(prevPermissions);
    const statusChanged = parsed.status !== undefined && parsed.status !== prevStatus;

    shouldRevokeSessions = roleChanged || permsChanged || statusChanged;

    if (roleChanged || permsChanged || parsed.accessScope !== undefined) {
      await client.query(
        `INSERT INTO audit_logs (
           id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
        [
          randomUUID(),
          auth.actor.name || 'Root Owner',
          auth.actor.email,
          'PLATFORM_USER_PERMISSIONS_UPDATED',
          'platform_users',
          target.id,
          `Updated ${target.email}: role ${prevRole} -> ${nextRole}, permissions [${prevPermissions.join(', ')}] -> [${nextPermissions.join(', ')}], scope="${nextAccessScope}".`,
          'warning',
        ]
      );
    }

    if (statusChanged) {
      await client.query(
        `INSERT INTO audit_logs (
           id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW());`,
        [
          randomUUID(),
          auth.actor.name || 'Root Owner',
          auth.actor.email,
          'PLATFORM_USER_STATUS_UPDATED',
          'platform_users',
          target.id,
          `Updated ${target.email} status: ${prevStatus} -> ${nextStatus}.`,
          nextStatus === 'suspended' || nextStatus === 'inactive' ? 'critical' : 'warning',
        ]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[PLATFORM_USERS_PATCH_ERROR]:', error);
    return getSafeErrorResponse(error, 'Failed to update platform user.');
  } finally {
    client.release();
  }

  let sessionRevoked = false;
  let revocationWarning: string | null = null;
  if (updatedRow && shouldRevokeSessions) {
    try {
      await revokeAllUserSessions(updatedRow.id);
      sessionRevoked = true;
    } catch (revErr) {
      console.error('[PLATFORM_USERS_SESSION_REVOKE_ERROR]:', revErr);
      revocationWarning =
        'User changes were saved and apply immediately via live database checks, but token/session revocation reported an error.';
    }
    await invalidateAccountStatusCache(updatedRow.id).catch(() => {});
  }

  return NextResponse.json(
    {
      success: true,
      user: serializePlatformUser(updatedRow!),
      sessionRevoked,
      revocationWarning,
      message: revocationWarning || 'Platform user updated and active sessions revoked.',
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
