import { query } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';

export const studentStatuses: readonly string[] = [
  'active', 'inactive', 'suspended', 'on_leave', 'transferred', 'graduated',
];

export function isAccountDisabled(status: string): boolean {
  return ['inactive', 'suspended', 'disabled', 'deactivated', 'terminated', 'resigned', 'transferred', 'graduated'].includes(status.trim().toLowerCase());
}

/** Read live account state so a long-lived token cannot bypass deactivation. */
export async function canUseAccount(userId: string, role: string, tenantId: string | null) {
  const normalizedRole = role.toUpperCase();
  const student = ['STUDENT', 'PARENT'].includes(normalizedRole);
  const staff = ['TEACHER', 'FACULTY', 'DRIVER', 'OPERATIONS', 'ACCOUNTANT', 'FINANCE', 'ADMISSIONS', 'EXAM_CONTROLLER'].includes(normalizedRole);
  const institutionAdmin = ['ADMIN', 'INSTITUTION_ADMIN'].includes(normalizedRole);

  if (!student && !staff && !institutionAdmin) return true;

  // A short server-side cache removes repeated account-status round trips during
  // dashboard boot (session check + several API calls). Revocation remains a
  // separate per-request check, and deactivation visibility is bounded to 5s.
  const cacheKey = `auth:account-status:${normalizedRole}:${tenantId || 'none'}:${userId}`;
  const cached = await getCachedAsync<boolean>(cacheKey);
  if (cached !== null) return cached;

  let allowed = false;
  if (institutionAdmin) {
    // Institution-admin identities are represented by the institution row itself.
    if (tenantId && userId === tenantId) {
      const rows = await query<{ status: string | null }>(
        'SELECT status FROM institutions WHERE id::text = $1 LIMIT 1',
        [tenantId],
      );
      allowed = rows.length > 0 && String(rows[0].status || '').trim().toLowerCase() === 'active';
    }
  } else if (tenantId) {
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
    allowed =
      rows.length > 0 &&
      String(rows[0].inst_status || '').trim().toLowerCase() === 'active' &&
      !isAccountDisabled(rows[0].status || 'active');
  }

  setCached(cacheKey, allowed, 5);
  return allowed;
}
