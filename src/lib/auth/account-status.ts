import { query } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

export const studentStatuses: readonly string[] = [
  'active', 'inactive', 'suspended', 'on_leave', 'transferred', 'graduated',
];

export function isAccountDisabled(status: string): boolean {
  return ['inactive', 'suspended', 'disabled', 'deactivated', 'terminated', 'resigned', 'transferred', 'graduated'].includes(status.trim().toLowerCase());
}

export function getAccountStatusCacheKey(userId: string, role: string, tenantId: string | null): string {
  return `auth:account-status:${role.toUpperCase()}:${tenantId || 'none'}:${userId}`;
}

export function roleRequiresAccountStatusCheck(role: string): boolean {
  const normalizedRole = role.toUpperCase();
  return (
    ['STUDENT', 'PARENT'].includes(normalizedRole) ||
    ['TEACHER', 'FACULTY', 'DRIVER', 'OPERATIONS', 'ACCOUNTANT', 'FINANCE', 'ADMISSIONS', 'EXAM_CONTROLLER'].includes(normalizedRole) ||
    ['ADMIN', 'INSTITUTION_ADMIN'].includes(normalizedRole)
  );
}

/** Read live account state so a long-lived token cannot bypass deactivation. */
export async function canUseAccount(userId: string, role: string, tenantId: string | null) {
  const normalizedRole = role.toUpperCase();
  const student = ['STUDENT', 'PARENT'].includes(normalizedRole);
  const staff = ['TEACHER', 'FACULTY', 'DRIVER', 'OPERATIONS', 'ACCOUNTANT', 'FINANCE', 'ADMISSIONS', 'EXAM_CONTROLLER'].includes(normalizedRole);
  const institutionAdmin = ['ADMIN', 'INSTITUTION_ADMIN'].includes(normalizedRole);

  if (!student && !staff && !institutionAdmin) return true;

  // Single-flight L1/L2 cache prevents 50-way DB stampedes on burst requests
  // while keeping deactivation visibility bounded to 15s (revocation is instant via Redis).
  const cacheKey = getAccountStatusCacheKey(userId, normalizedRole, tenantId);
  const { data: allowed } = await withCachedQuery(cacheKey, 15, async () => {
    if (institutionAdmin) {
      // Institution-admin identities are represented by the institution row itself.
      if (tenantId && userId === tenantId) {
        const rows = await query<{ status: string | null }>(
          'SELECT status FROM institutions WHERE id::text = $1 LIMIT 1',
          [tenantId],
        );
        return rows.length > 0 && String(rows[0].status || '').trim().toLowerCase() === 'active';
      }
      return false;
    }
    if (tenantId) {
      const rows = await query<{ status: string | null; inst_status: string | null }>(
        student
          ? `SELECT s.status, i.status AS inst_status
             FROM institutional_students s
             INNER JOIN institutions i ON i.id = s.institution_id
             WHERE s.id::text = $1 AND s.institution_id::text = $2 AND s.deleted_at IS NULL`
          : `SELECT s.status, i.status AS inst_status
             FROM institutional_staff s
             INNER JOIN institutions i ON i.id = s.institution_id
             WHERE s.id::text = $1 AND s.institution_id::text = $2`,
        [userId, tenantId],
      );
      return (
        rows.length > 0 &&
        String(rows[0].inst_status || '').trim().toLowerCase() === 'active' &&
        !isAccountDisabled(rows[0].status || 'active')
      );
    }
    return false;
  });

  return allowed;
}
