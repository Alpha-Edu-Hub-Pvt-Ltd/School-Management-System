import { query } from '@/lib/db';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';

export interface GlobalMaintenanceState {
  enabled: boolean;
  readOnly: boolean;
  message: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

const DEFAULT_MAINTENANCE_STATE: GlobalMaintenanceState = {
  enabled: false,
  readOnly: false,
  message: 'Scheduled platform maintenance is in progress. Please check back shortly.',
  updatedAt: null,
  updatedBy: null,
};

const CACHE_KEY = 'platform:maintenance_mode_v1';

async function ensurePlatformSettingsTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function getGlobalMaintenanceState(): Promise<GlobalMaintenanceState> {
  const cached = await getCachedAsync<GlobalMaintenanceState>(CACHE_KEY);
  if (cached) return cached;

  try {
    await ensurePlatformSettingsTable();
    const rows = await query<{ value: GlobalMaintenanceState }>(
      `SELECT value FROM platform_settings WHERE key = 'maintenance_mode' LIMIT 1;`
    );
    const state = rows[0]?.value
      ? { ...DEFAULT_MAINTENANCE_STATE, ...rows[0].value }
      : DEFAULT_MAINTENANCE_STATE;
    setCached(CACHE_KEY, state, 15);
    return state;
  } catch {
    return DEFAULT_MAINTENANCE_STATE;
  }
}

export async function setGlobalMaintenanceState(
  next: Partial<GlobalMaintenanceState> & { updatedBy: string }
): Promise<GlobalMaintenanceState> {
  const current = await getGlobalMaintenanceState();
  const merged: GlobalMaintenanceState = {
    enabled: next.enabled ?? current.enabled,
    readOnly: next.readOnly ?? current.readOnly,
    message: (next.message ?? current.message).trim() || DEFAULT_MAINTENANCE_STATE.message,
    updatedAt: new Date().toISOString(),
    updatedBy: next.updatedBy,
  };

  await ensurePlatformSettingsTable();
  await query(
    `
    INSERT INTO platform_settings (key, value, updated_at)
    VALUES ('maintenance_mode', $1::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value, updated_at = NOW();
    `,
    [JSON.stringify(merged)]
  );

  invalidateCache(CACHE_KEY);
  setCached(CACHE_KEY, merged, 15);
  return merged;
}
