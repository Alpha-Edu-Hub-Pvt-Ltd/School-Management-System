import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export interface CanonicalSubject {
  id: string;
  institution_id: string;
  name: string;
  code: string;
  category: string;
  default_max_marks: number;
  default_passing_marks: number;
}

function deriveSubjectCode(name: string, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim().toUpperCase().slice(0, 32);
  const alpha = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'SUB';
  return alpha;
}

/**
 * Resolve an existing subject by subject_id or create/fetch canonical row in institutional_subjects by name.
 */
export async function ensureCanonicalSubject(
  instId: string,
  input: {
    subject_id?: string | null;
    name?: string | null;
    code?: string | null;
    category?: string | null;
    max_marks?: number | null;
    passing_marks?: number | null;
  }
): Promise<CanonicalSubject | null> {
  if (!instId || !isValidUUID(instId)) return null;

  if (input.subject_id && isValidUUID(input.subject_id)) {
    const byId = await query(
      `SELECT id, institution_id, name, code, category, default_max_marks, default_passing_marks
       FROM institutional_subjects
       WHERE id = $1 AND institution_id = $2
       LIMIT 1;`,
      [input.subject_id, instId]
    ).catch(() => []);
    if (byId.length > 0) return byId[0];
  }

  const cleanName = String(input.name || '').trim();
  if (!cleanName) return null;

  const existing = await query(
    `SELECT id, institution_id, name, code, category, default_max_marks, default_passing_marks
     FROM institutional_subjects
     WHERE institution_id = $1 AND LOWER(TRIM(name)) = LOWER(TRIM($2))
     LIMIT 1;`,
    [instId, cleanName]
  ).catch(() => []);
  if (existing.length > 0) return existing[0];

  const baseCode = deriveSubjectCode(cleanName, input.code || undefined);
  const codeConflict = await query(
    `SELECT id FROM institutional_subjects WHERE institution_id = $1 AND UPPER(TRIM(code)) = UPPER($2) LIMIT 1;`,
    [instId, baseCode]
  ).catch(() => []);
  const finalCode = codeConflict.length > 0 ? `${baseCode}-${Math.floor(10 + Math.random() * 89)}` : baseCode;

  const inserted = await query(
    `INSERT INTO institutional_subjects (
       institution_id, name, code, category, default_max_marks, default_passing_marks
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (institution_id, LOWER(TRIM(name))) DO UPDATE
       SET updated_at = NOW()
     RETURNING id, institution_id, name, code, category, default_max_marks, default_passing_marks;`,
    [
      instId,
      cleanName,
      finalCode,
      String(input.category || 'Core').trim(),
      Number(input.max_marks) || 100,
      input.passing_marks !== undefined && input.passing_marks !== null ? Number(input.passing_marks) : 33,
    ]
  ).catch(() => []);

  return inserted[0] || null;
}

/**
 * Keeps institutional_classes.subjects JSONB synced from institutional_class_subjects for mobile app compatibility.
 */
export async function syncClassSubjectsJsonb(instId: string, classId: string): Promise<string[]> {
  if (!instId || !classId || !isValidUUID(classId)) return [];
  const rows = await query(
    `SELECT s.name
     FROM institutional_class_subjects cs
     JOIN institutional_subjects s ON s.id = cs.subject_id
     WHERE cs.institution_id = $1 AND cs.class_id = $2
     ORDER BY s.name ASC;`,
    [instId, classId]
  ).catch(() => []);

  const names = rows.map((r: any) => r.name).filter(Boolean);
  await query(
    `UPDATE institutional_classes
     SET subjects = $1::jsonb, updated_at = NOW()
     WHERE id = $2 AND institution_id = $3;`,
    [JSON.stringify(names), classId, instId]
  ).catch(() => {});

  return names;
}
