import type { PoolClient } from 'pg';
import { query } from '@/lib/db';

/**
 * Atomically increments a per-institution sequence counter (migration 015)
 * and returns a formatted identifier such as `ADM-2026-0001`.
 */
export async function nextInstitutionCounter(
  tenantId: string,
  counterKey: string,
  options: {
    academicYear?: string;
    prefix?: string;
    padWidth?: number;
    client?: PoolClient;
  } = {}
): Promise<{ value: number; formatted: string }> {
  const academicYear = options.academicYear || String(new Date().getFullYear());
  const prefix = options.prefix ?? `${counterKey.toUpperCase()}-${academicYear}-`;
  const padWidth = options.padWidth ?? 4;

  const sql = `
    INSERT INTO institution_counters (institution_id, counter_key, academic_year, current_value, prefix, updated_at)
    VALUES ($1::uuid, $2, $3, 1, $4, NOW())
    ON CONFLICT (institution_id, counter_key, academic_year)
    DO UPDATE SET
      current_value = institution_counters.current_value + 1,
      updated_at = NOW()
    RETURNING current_value;
  `;
  const params = [tenantId, counterKey, academicYear, prefix];

  const rows = options.client
    ? (await options.client.query(sql, params)).rows
    : await query<{ current_value: string | number }>(sql, params);

  const value = Number(rows[0]?.current_value || 1);
  return {
    value,
    formatted: `${prefix}${String(value).padStart(padWidth, '0')}`,
  };
}
