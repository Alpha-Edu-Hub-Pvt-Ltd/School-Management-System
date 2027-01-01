import { query, fallbackOnOptionalError } from '@/lib/db';
import { isR2Configured, listObjectsInR2 } from '@/lib/storage/r2';

export const DEFAULT_INSTITUTION_STORAGE_GB = 100;

export interface InstitutionStorageSummary {
  usedBytes: number;
  usedFormatted: string;
  usedGb: number;
  quotaGb: number;
  utilizationPct: number;
  materialBytes: number;
  r2Bytes: number;
  fileCount: number;
  r2Configured: boolean;
}

export function parseInstitutionNotes(notes: unknown): Record<string, any> {
  if (!notes) return {};
  if (typeof notes === 'string') {
    try {
      const parsed = JSON.parse(notes);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof notes === 'object' ? { ...(notes as Record<string, any>) } : {};
}

export function resolveInstitutionStorageQuotaGb(notesOrMetadata: unknown): number {
  const parsed = parseInstitutionNotes(notesOrMetadata);
  const raw = Number(parsed.max_storage_gb);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  return DEFAULT_INSTITUTION_STORAGE_GB;
}

export function formatStorageBytes(bytes: number): string {
  const safeBytes = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safeBytes === 0) return '0 MB';
  const mb = safeBytes / (1024 * 1024);
  if (mb < 1024) {
    return `${mb < 0.1 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
  }
  const gb = safeBytes / (1024 * 1024 * 1024);
  return `${gb.toFixed(2)} GB`;
}

/**
 * Computes real campus storage usage by summing R2 objects under `institutions/<id>/`
 * plus non-R2 teacher material sizes in `institutional_teacher_materials` (avoiding double-counting).
 */
export async function getInstitutionStorageUsage(
  instId: string,
  notesOrMetadata: unknown
): Promise<InstitutionStorageSummary> {
  const quotaGb = resolveInstitutionStorageQuotaGb(notesOrMetadata);
  const r2Configured = isR2Configured();
  const r2Prefix = `institutions/${instId}/`;

  const [materialAggRows, r2Objects] = await Promise.all([
    query<{ total_bytes: string; file_count: string }>(
      r2Configured
        ? `SELECT COALESCE(SUM(COALESCE(file_size_bytes, 0)), 0)::bigint::text AS total_bytes,
                  COUNT(*)::int::text AS file_count
           FROM institutional_teacher_materials
           WHERE institution_id = $1
             AND (file_url IS NULL OR file_url NOT LIKE $2);`
        : `SELECT COALESCE(SUM(COALESCE(file_size_bytes, 0)), 0)::bigint::text AS total_bytes,
                  COUNT(*)::int::text AS file_count
           FROM institutional_teacher_materials
           WHERE institution_id = $1;`,
      r2Configured ? [instId, `%${r2Prefix}%`] : [instId]
    ).catch(fallbackOnOptionalError([{ total_bytes: '0', file_count: '0' }])),
    r2Configured
      ? listObjectsInR2(r2Prefix, 1000).catch(() => [])
      : Promise.resolve([]),
  ]);

  const materialBytes = Math.max(0, Number(materialAggRows[0]?.total_bytes || 0));
  const materialCount = Math.max(0, Number(materialAggRows[0]?.file_count || 0));
  const r2Bytes = r2Objects.reduce((sum, obj) => sum + Math.max(0, Number(obj.sizeBytes || 0)), 0);
  const usedBytes = materialBytes + r2Bytes;
  const quotaBytes = quotaGb * 1024 * 1024 * 1024;
  const utilizationPct =
    quotaBytes > 0 ? Math.min(100, Number(((usedBytes / quotaBytes) * 100).toFixed(1))) : 0;

  return {
    usedBytes,
    usedFormatted: formatStorageBytes(usedBytes),
    usedGb: Number((usedBytes / (1024 * 1024 * 1024)).toFixed(3)),
    quotaGb,
    utilizationPct,
    materialBytes,
    r2Bytes,
    fileCount: materialCount + r2Objects.length,
    r2Configured,
  };
}
