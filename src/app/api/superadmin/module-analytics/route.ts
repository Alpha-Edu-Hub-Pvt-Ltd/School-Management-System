import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { ALL_FEATURE_KEYS, MODULE_REGISTRY, resolveEffectiveModules } from '@/lib/auth/module-registry';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { data } = await withCachedQuery('api_superadmin_module_analytics_v1', 60, async () => {
      const rows = await query<{
        id: string;
        status: string;
        student_count: number;
        features: Record<string, unknown> | null;
      }>(
        `SELECT id, status,
                COALESCE((SELECT COUNT(*)::int FROM institutional_students s WHERE s.institution_id = i.id AND s.deleted_at IS NULL), i.student_count, 0) AS student_count,
                features
         FROM institutions i
         WHERE COALESCE(i.status, '') <> 'archived';`
      );

      const counters: Record<string, { enabledSchools: number; enabledStudents: number }> = {};
      for (const key of ALL_FEATURE_KEYS) {
        counters[key] = { enabledSchools: 0, enabledStudents: 0 };
      }

      for (const row of rows) {
        const eff = resolveEffectiveModules(row.features);
        const stu = Number(row.student_count || 0);
        for (const key of ALL_FEATURE_KEYS) {
          if (eff[key]) {
            counters[key].enabledSchools += 1;
            counters[key].enabledStudents += stu;
          }
        }
      }

      return {
        totalSchools: rows.length,
        modules: ALL_FEATURE_KEYS.map((key) => ({
          key,
          label: MODULE_REGISTRY[key].label,
          category: MODULE_REGISTRY[key].category,
          phase: MODULE_REGISTRY[key].phase,
          enabledSchools: counters[key].enabledSchools,
          enabledStudents: counters[key].enabledStudents,
          adoptionPct: rows.length > 0 ? Math.round((counters[key].enabledSchools / rows.length) * 100) : 0,
        })),
      };
    });

    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load module analytics' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
