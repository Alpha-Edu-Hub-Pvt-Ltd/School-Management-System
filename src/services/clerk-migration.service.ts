import { query, fallbackOnOptionalError } from '@/lib/db';
import { Role, type RoleType } from '@/types';

export interface MigrationUserResult {
  appUserId: string;
  email: string;
  role: RoleType;
  tenantId: string | null;
  status: 'ALREADY_LINKED' | 'LINKED' | 'FAILED' | 'SKIPPED';
  clerkUserId?: string;
  error?: string;
}

let clerkColumnReady = false;
async function ensureClerkLinkColumn() {
  if (clerkColumnReady) return;
  await query(
    `ALTER TABLE platform_users ADD COLUMN IF NOT EXISTS clerk_user_id VARCHAR(255);`
  ).catch(fallbackOnOptionalError([]));
  clerkColumnReady = true;
}

export class ClerkMigrationService {
  /**
   * Safely links an existing PostgreSQL platform user with their Clerk User ID.
   */
  static async linkUserAccount(
    appUserId: string,
    clerkUserId: string,
    verifiedEmail: string,
    options?: { initiatedByAdminId?: string; overwrite?: boolean }
  ): Promise<MigrationUserResult> {
    await ensureClerkLinkColumn();

    const users = await query<{
      id: string;
      email: string;
      role: string;
      clerk_user_id: string | null;
    }>(
      `SELECT id::text, email, role, clerk_user_id
       FROM platform_users
       WHERE id::text = $1
       LIMIT 1;`,
      [appUserId]
    );

    const user = users[0];
    if (!user) {
      return {
        appUserId,
        email: verifiedEmail,
        role: Role.STUDENT,
        tenantId: null,
        status: 'FAILED',
        error: 'Application user not found in PostgreSQL database.',
      };
    }

    if (user.email.toLowerCase().trim() !== verifiedEmail.toLowerCase().trim()) {
      return {
        appUserId,
        email: user.email,
        role: (user.role as RoleType) || Role.SUPER_ADMIN,
        tenantId: null,
        status: 'FAILED',
        error: `Security mismatch: Clerk verified email "${verifiedEmail}" does not match database email "${user.email}".`,
      };
    }

    const conflicts = await query<{ id: string; email: string }>(
      `SELECT id::text, email FROM platform_users WHERE clerk_user_id = $1 AND id::text != $2 LIMIT 1;`,
      [clerkUserId, user.id]
    ).catch(fallbackOnOptionalError([]));

    if (conflicts[0]) {
      return {
        appUserId,
        email: user.email,
        role: (user.role as RoleType) || Role.SUPER_ADMIN,
        tenantId: null,
        status: 'FAILED',
        error: `Clerk ID ${clerkUserId} is already mapped to user ${conflicts[0].id} (${conflicts[0].email}).`,
      };
    }

    if (user.clerk_user_id === clerkUserId) {
      return {
        appUserId,
        email: user.email,
        role: (user.role as RoleType) || Role.SUPER_ADMIN,
        tenantId: null,
        status: 'ALREADY_LINKED',
        clerkUserId,
      };
    }

    await query(
      `UPDATE platform_users SET clerk_user_id = $1, updated_at = NOW() WHERE id::text = $2;`,
      [clerkUserId, user.id]
    );

    await query(
      `INSERT INTO audit_logs (actor_role, actor_email, action, resource_type, resource_id, status)
       VALUES ($1, $2, 'CLERK_ACCOUNT_LINKED', 'User', $3, 'success');`,
      [options?.initiatedByAdminId ? 'Admin' : 'System', user.email, user.id]
    ).catch(fallbackOnOptionalError([]));

    return {
      appUserId: user.id,
      email: user.email,
      role: (user.role as RoleType) || Role.SUPER_ADMIN,
      tenantId: null,
      status: 'LINKED',
      clerkUserId,
    };
  }

  /**
   * Generates a pre-migration audit summary of unlinked platform accounts.
   */
  static async getUnlinkedAccountsAudit() {
    await ensureClerkLinkColumn();

    const unlinkedUsers = await query<{
      id: string;
      email: string;
      full_name: string | null;
      role: string;
      created_at: Date | string;
    }>(
      `SELECT id::text, email, full_name, role, created_at
       FROM platform_users
       WHERE clerk_user_id IS NULL AND COALESCE(status, 'active') = 'active'
       ORDER BY created_at DESC;`
    ).catch(fallbackOnOptionalError([]));

    const byRole = unlinkedUsers.reduce((acc, u) => {
      acc[u.role] = (acc[u.role] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalUnlinked: unlinkedUsers.length,
      byRole,
      users: unlinkedUsers,
    };
  }

  /**
   * Rollback utility: unlinks a specific Clerk user ID.
   */
  static async rollbackAccountLink(appUserId: string, adminUserId?: string) {
    await ensureClerkLinkColumn();

    const rows = await query<{ id: string; email: string; clerk_user_id: string | null }>(
      `SELECT id::text, email, clerk_user_id FROM platform_users WHERE id::text = $1 LIMIT 1;`,
      [appUserId]
    );

    const user = rows[0];
    if (!user || !user.clerk_user_id) {
      return { success: false, error: 'User not found or not linked to Clerk.' };
    }

    const previousClerkId = user.clerk_user_id;
    await query(
      `UPDATE platform_users SET clerk_user_id = NULL, updated_at = NOW() WHERE id::text = $1;`,
      [appUserId]
    );

    await query(
      `INSERT INTO audit_logs (actor_role, actor_email, action, resource_type, resource_id, status)
       VALUES ('Admin', $1, 'CLERK_ACCOUNT_UNLINKED', 'User', $2, 'success');`,
      [adminUserId || user.email, appUserId]
    ).catch(fallbackOnOptionalError([]));

    return { success: true, unlinkedClerkId: previousClerkId };
  }
}
