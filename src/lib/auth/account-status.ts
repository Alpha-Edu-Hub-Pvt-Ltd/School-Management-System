import { query } from '@/lib/db';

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
  const staff = ['TEACHER', 'FACULTY', 'ACCOUNTANT'].includes(normalizedRole);
  const institutionAdmin = ['ADMIN', 'INSTITUTION_ADMIN'].includes(normalizedRole);

  if (institutionAdmin) {
    // Institution-admin identities are represented by the institution row itself.
    // Bind both subject and tenant to that row and re-check live status on each request.
    if (!tenantId || userId !== tenantId) return false;
    const rows = await query<{ status: string | null }>(
      'SELECT status FROM institutions WHERE id::text = $1 LIMIT 1',
      [tenantId],
    );
    return rows.length > 0 && String(rows[0].status || '').trim().toLowerCase() === 'active';
  }

  if (!student && !staff) return true;
  if (!tenantId) return false;

  const rows = await query<{ status: string | null }>(
    student
      ? 'SELECT status FROM institutional_students WHERE id::text = $1 AND institution_id::text = $2 AND deleted_at IS NULL'
      : 'SELECT status FROM institutional_staff WHERE id::text = $1 AND institution_id::text = $2',
    [userId, tenantId],
  );
  return rows.length > 0 && !isAccountDisabled(rows[0].status || 'active');
}
