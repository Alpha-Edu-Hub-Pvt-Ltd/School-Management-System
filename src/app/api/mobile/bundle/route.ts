import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { fallbackOnOptionalError, getHttpErrorStatus, query } from '@/lib/db';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

/**
 * GET /api/mobile/bundle
 * Redis-cached wrapper around `get_student_complete_bundle` and `get_faculty_complete_bundle`.
 * Identity and tenant scope are derived strictly from the verified session token (`actor`).
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId || !['student', 'faculty'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_mobile_bundle_${actor.role}_${actor.tenantId}_${actor.userId}`;
    const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';
    if (forceRefresh) {
      await invalidateCacheAsync(cacheKey);
    }

    const { data: bundle, hit } = await withCachedQuery(cacheKey, 30, async () => {
      const rpcName =
        actor.role === 'faculty'
          ? 'get_faculty_complete_bundle'
          : 'get_student_complete_bundle';
      const calendarSql =
        actor.role === 'faculty'
          ? `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
             FROM public.institutional_calendar_events
             WHERE institution_id = $1::uuid
               AND event_date >= CURRENT_DATE - INTERVAL '7 days'
               AND COALESCE(NULLIF(LOWER(TRIM(target_audience)), ''), 'all') IN ('all', 'teachers')
             ORDER BY event_date ASC, created_at ASC
             LIMIT 100;`
          : `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
             FROM public.institutional_calendar_events
             WHERE institution_id = $1::uuid
               AND event_date >= CURRENT_DATE - INTERVAL '7 days'
               AND COALESCE(NULLIF(LOWER(TRIM(target_audience)), ''), 'all') IN ('all', 'students')
               AND (
                 class_id IS NULL
                 OR class_id IN (
                   SELECT c.id
                   FROM public.institutional_classes c
                   JOIN public.institutional_students s
                     ON s.institution_id = c.institution_id
                    AND LOWER(TRIM(s.class_grade)) = LOWER(TRIM(c.class_grade))
                    AND LOWER(TRIM(COALESCE(s.section, ''))) = LOWER(TRIM(COALESCE(c.section, '')))
                   WHERE s.id = $2::uuid AND s.institution_id = $1::uuid
                 )
               )
             ORDER BY event_date ASC, created_at ASC
             LIMIT 100;`;
      const calendarParams = actor.role === 'faculty' ? [actor.tenantId] : [actor.tenantId, actor.userId];

      const [rows, calendarRows] = await Promise.all([
        query<{ bundle: unknown }>(
          `SELECT ${rpcName}($1::uuid, $2::uuid) AS bundle;`,
          [actor.userId, actor.tenantId]
        ),
        query(calendarSql, calendarParams).catch(fallbackOnOptionalError([])),
      ]);

      const rawBundle = rows[0]?.bundle ?? null;
      if (rawBundle && typeof rawBundle === 'object' && !Array.isArray(rawBundle)) {
        return {
          ...(rawBundle as Record<string, unknown>),
          calendar_events: calendarRows,
        };
      }
      return rawBundle;
    });

    return NextResponse.json(
      { success: true, bundle },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load mobile bundle' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
