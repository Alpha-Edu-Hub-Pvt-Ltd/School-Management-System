import { query } from '@/lib/db';

/**
 * Computes the next globally unique sequential numeric suffix for `FAC-{year}-{NNN}`
 * across the entire `institutional_staff` table so multi-school deployments never
 * collide on the global `institutional_staff_staff_code_key` unique index.
 */
export async function getNextGlobalStaffSequence(year = new Date().getFullYear()): Promise<number> {
  const pattern = `^FAC-${year}-(\\d+)$`;
  const rows = await query<{ max_num: number }>(
    `SELECT COALESCE(MAX((regexp_match(staff_code, $1))[1]::int), 0)::int AS max_num
     FROM institutional_staff
     WHERE staff_code ~ $1;`,
    [pattern]
  );
  return (rows[0]?.max_num || 0) + 1;
}

export function formatStaffCode(seq: number, year = new Date().getFullYear()): string {
  return `FAC-${year}-${String(seq).padStart(3, '0')}`;
}
