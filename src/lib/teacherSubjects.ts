import { query, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { ensureCanonicalSubject } from '@/lib/subjects';

export interface TeacherSubjectQualifications {
  primary_subjects: string[];
  secondary_subjects: string[];
  max_periods_per_week: number;
}

function dedupePreserveCase(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Persists a teacher's primary and secondary subjects into institutional_staff_subjects
 * (ensuring each canonical name like "Science VI" exists in institutional_subjects)
 * and keeps academic_duties JSONB in sync.
 */
export async function syncTeacherSubjectQualifications(
  instId: string,
  staffId: string,
  input: {
    primary_subjects?: unknown;
    secondary_subjects?: unknown;
    max_periods_per_week?: number | string | null;
  }
): Promise<TeacherSubjectQualifications> {
  const primary = dedupePreserveCase(input.primary_subjects);
  const primaryLower = new Set(primary.map((s) => s.toLowerCase()));
  const secondary = dedupePreserveCase(input.secondary_subjects).filter(
    (s) => !primaryLower.has(s.toLowerCase())
  );
  const maxPeriods = Math.max(
    1,
    Math.min(60, parseInt(String(input.max_periods_per_week ?? 30), 10) || 30)
  );

  if (instId && isValidUUID(instId) && staffId && isValidUUID(staffId)) {
    const desiredRows: Array<{ subjectId: string; isPrimary: boolean }> = [];

    for (const subName of primary) {
      const sub = await ensureCanonicalSubject(instId, { name: subName });
      if (sub?.id) desiredRows.push({ subjectId: sub.id, isPrimary: true });
    }
    for (const subName of secondary) {
      const sub = await ensureCanonicalSubject(instId, { name: subName });
      if (sub?.id && !desiredRows.some((r) => r.subjectId === sub.id)) {
        desiredRows.push({ subjectId: sub.id, isPrimary: false });
      }
    }

    await query(
      `DELETE FROM institutional_staff_subjects WHERE institution_id = $1 AND staff_id = $2;`,
      [instId, staffId]
    ).catch(() => {});

    for (const row of desiredRows) {
      await query(
        `INSERT INTO institutional_staff_subjects (
           institution_id, staff_id, subject_id, is_primary, max_periods_per_week
         )
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (institution_id, staff_id, subject_id) DO UPDATE SET
           is_primary = EXCLUDED.is_primary,
           max_periods_per_week = EXCLUDED.max_periods_per_week,
           updated_at = NOW();`,
        [instId, staffId, row.subjectId, row.isPrimary, maxPeriods]
      ).catch(() => {});
    }
  }

  return {
    primary_subjects: primary,
    secondary_subjects: secondary,
    max_periods_per_week: maxPeriods,
  };
}

/**
 * Fetches merged Primary & Secondary subject lists from institutional_staff_subjects + academic_duties.
 */
export async function getTeacherSubjectQualifications(
  instId: string,
  staffId: string,
  academicDuties: any
): Promise<TeacherSubjectQualifications> {
  const duties = typeof academicDuties === 'string'
    ? (() => {
        try { return JSON.parse(academicDuties); } catch { return {}; }
      })()
    : (academicDuties || {});

  const rows =
    instId && isValidUUID(instId) && staffId && isValidUUID(staffId)
      ? await query(
          `SELECT ss.is_primary, ss.max_periods_per_week, s.name
           FROM institutional_staff_subjects ss
           JOIN institutional_subjects s ON s.id = ss.subject_id
           WHERE ss.institution_id = $1 AND ss.staff_id = $2
           ORDER BY ss.is_primary DESC, s.name ASC;`,
          [instId, staffId]
        ).catch(fallbackOnOptionalError([]))
      : [];

  if (rows.length > 0) {
    const primary = rows.filter((r: any) => r.is_primary !== false).map((r: any) => r.name);
    const secondary = rows.filter((r: any) => r.is_primary === false).map((r: any) => r.name);
    const maxP = Number(rows[0]?.max_periods_per_week || duties.max_periods_per_week || 30);
    return {
      primary_subjects: dedupePreserveCase(primary),
      secondary_subjects: dedupePreserveCase(secondary),
      max_periods_per_week: maxP,
    };
  }

  const fallbackPrimary = Array.isArray(duties.primary_subjects)
    ? duties.primary_subjects
    : (Array.isArray(duties.subjectsTaught) ? duties.subjectsTaught : Array.isArray(duties.subjects) ? duties.subjects : []);
  const fallbackSecondary = Array.isArray(duties.secondary_subjects) ? duties.secondary_subjects : [];

  return {
    primary_subjects: dedupePreserveCase(fallbackPrimary),
    secondary_subjects: dedupePreserveCase(fallbackSecondary),
    max_periods_per_week: Number(duties.max_periods_per_week || 30),
  };
}
