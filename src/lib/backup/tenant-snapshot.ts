import crypto from 'node:crypto';
import { query } from '@/lib/db';

const REQUIRED_TENANT_TABLES = [
  'institutional_classes',
  'institutional_students',
  'institutional_staff',
  'institutional_notices',
  'institutional_fee_structures',
  'institutional_fee_receipts',
  'institutional_attendance_records',
  'institutional_examinations',
  'institutional_exam_marks',
  'institutional_assignments',
  'institutional_assignment_submissions',
  'institutional_subjects',
] as const;

const OPTIONAL_TENANT_TABLES = [
  'institutional_schedules',
  'institutional_leave_applications',
  'institutional_study_materials',
] as const;

const CREDENTIAL_FIELDS = new Set([
  'password_hash',
  'temporary_password',
  'password',
  'reset_otp_hash',
  'razorpay_key_secret',
]);

function sanitizeRow(row: Record<string, any>): Record<string, any> {
  if (!row || typeof row !== 'object') return row;
  const copy: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    if (CREDENTIAL_FIELDS.has(k)) continue;
    if (k === 'account_access' && v && typeof v === 'object' && !Array.isArray(v)) {
      const cleanedAccess: Record<string, any> = {};
      for (const [ak, av] of Object.entries(v)) {
        if (!CREDENTIAL_FIELDS.has(ak)) {
          cleanedAccess[ak] = av;
        }
      }
      copy[k] = cleanedAccess;
      continue;
    }
    copy[k] = v;
  }
  return copy;
}

function isUndefinedTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { code?: string; message?: string };
  return (
    anyErr.code === '42P01' ||
    String(anyErr.message || '').toLowerCase().includes('does not exist')
  );
}

function extractAttachmentRefs(tables: Record<string, Record<string, any>[]>): {
  supabaseRefs: string[];
  r2Keys: string[];
  externalUrls: string[];
} {
  const supabaseRefs = new Set<string>();
  const r2Keys = new Set<string>();
  const externalUrls = new Set<string>();
  const REF_COLUMNS = ['file_url', 'attachment_url', 'attached_file_url', 'receipt_url', 'avatar_url'];

  for (const rows of Object.values(tables)) {
    for (const row of rows) {
      for (const col of REF_COLUMNS) {
        const val = typeof row?.[col] === 'string' ? row[col].trim() : '';
        if (!val) continue;
        if (val.startsWith('institutions/')) {
          r2Keys.add(val);
        } else if (
          val.startsWith('study-materials/') ||
          /\/storage\/v1\/object\/(?:public|authenticated|sign)\/study-materials\//i.test(val)
        ) {
          supabaseRefs.add(val);
        } else if (/^https?:\/\//i.test(val)) {
          externalUrls.add(val);
        }
      }
    }
  }

  return {
    supabaseRefs: Array.from(supabaseRefs).sort(),
    r2Keys: Array.from(r2Keys).sort(),
    externalUrls: Array.from(externalUrls).sort(),
  };
}

export interface TenantSnapshotResult {
  schemaVersion: 2;
  exportedAt: string;
  exportedBy: string;
  trigger: 'MANUAL_EXPORT' | 'PRE_HARD_DELETE';
  institution: Record<string, any>;
  counts: Record<string, number>;
  missingOptionalTables: string[];
  attachmentManifest: {
    note: string;
    supabaseRefs: string[];
    r2Keys: string[];
    externalUrls: string[];
  };
  tables: Record<string, Record<string, any>[]>;
  checksumSha256: string;
}

/**
 * Exports a verified, credential-scrubbed tenant snapshot using operational `institutional_*` tables.
 * Fails closed if any required table is missing or errors; distinguishes legitimate empty tables from DB errors.
 */
export async function exportTenantSnapshot(params: {
  institutionId: string;
  exportedBy: string;
  trigger?: 'MANUAL_EXPORT' | 'PRE_HARD_DELETE';
}): Promise<TenantSnapshotResult> {
  const { institutionId, exportedBy, trigger = 'MANUAL_EXPORT' } = params;

  const instRows = await query(
    `SELECT * FROM institutions WHERE id = $1 LIMIT 1;`,
    [institutionId]
  );
  if (!instRows || instRows.length === 0) {
    throw new Error('Institution not found');
  }
  const institution = sanitizeRow(instRows[0]);

  const tables: Record<string, Record<string, any>[]> = {};
  const counts: Record<string, number> = {};
  const missingOptionalTables: string[] = [];

  // Required tables: NEVER swallow errors or substitute empty arrays
  await Promise.all(
    REQUIRED_TENANT_TABLES.map(async (tableName) => {
      const rows = await query(
        `SELECT * FROM ${tableName} WHERE institution_id = $1;`,
        [institutionId]
      );
      const sanitized = (rows || []).map(sanitizeRow);
      tables[tableName] = sanitized;
      counts[tableName] = sanitized.length;
    })
  );

  // Optional module tables: only tolerate 42P01 (not yet provisioned); fail closed on all other errors
  await Promise.all(
    OPTIONAL_TENANT_TABLES.map(async (tableName) => {
      try {
        const rows = await query(
          `SELECT * FROM ${tableName} WHERE institution_id = $1;`,
          [institutionId]
        );
        const sanitized = (rows || []).map(sanitizeRow);
        tables[tableName] = sanitized;
        counts[tableName] = sanitized.length;
      } catch (err) {
        if (isUndefinedTableError(err)) {
          missingOptionalTables.push(tableName);
          tables[tableName] = [];
          counts[tableName] = 0;
          return;
        }
        throw err;
      }
    })
  );

  const refs = extractAttachmentRefs(tables);
  const bodyWithoutChecksum = {
    schemaVersion: 2 as const,
    exportedAt: new Date().toISOString(),
    exportedBy,
    trigger,
    institution,
    counts,
    missingOptionalTables: missingOptionalTables.sort(),
    attachmentManifest: {
      note: 'Database metadata references only. Binary files reside in Cloudflare R2 and Supabase Storage and must be backed up separately.',
      ...refs,
    },
    tables,
  };

  const checksumSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify(bodyWithoutChecksum), 'utf8')
    .digest('hex');

  return {
    ...bodyWithoutChecksum,
    checksumSha256,
  };
}
