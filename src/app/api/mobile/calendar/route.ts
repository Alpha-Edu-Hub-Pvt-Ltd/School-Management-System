import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

/**
 * GET /api/mobile/calendar
 * Returns upcoming or monthly academic calendar events scoped to the authenticated
 * student or faculty member (institution + target_audience + optional class_id).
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

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month')?.trim() || '';
    const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : '';
    const forceRefresh = searchParams.get('refresh') === '1';

    const cacheKey = `api_mobile_calendar_${actor.role}_${actor.tenantId}_${actor.userId}_${validMonth || 'upcoming'}`;
    if (forceRefresh) {
      await invalidateCacheAsync(cacheKey);
    }

    const { data: events, hit } = await withCachedQuery(cacheKey, 60, async () => {
      const dateFilter = validMonth
        ? `AND TO_CHAR(event_date, 'YYYY-MM') = $2`
        : `AND event_date >= CURRENT_DATE - INTERVAL '30 days'`;

      if (actor.role === 'faculty') {
        const params = validMonth ? [actor.tenantId, validMonth] : [actor.tenantId];
        return await query(
          `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
           FROM public.institutional_calendar_events
           WHERE institution_id = $1::uuid
             ${dateFilter}
             AND COALESCE(NULLIF(LOWER(TRIM(target_audience)), ''), 'all') IN ('all', 'teachers')
           ORDER BY event_date ASC, created_at ASC
           LIMIT 150;`,
          params
        );
      }

      const params = validMonth
        ? [actor.tenantId, validMonth, actor.userId]
        : [actor.tenantId, actor.userId];
      const studentParam = validMonth ? '$3::uuid' : '$2::uuid';

      return await query(
        `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
         FROM public.institutional_calendar_events
         WHERE institution_id = $1::uuid
           ${dateFilter}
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
               WHERE s.id = ${studentParam} AND s.institution_id = $1::uuid
             )
           )
         ORDER BY event_date ASC, created_at ASC
         LIMIT 150;`,
        params
      );
    });

    return NextResponse.json(
      { success: true, events: events ?? [] },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: getHttpErrorStatus(error) === 401 ? 'Unauthorized' : 'Unable to load calendar events' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
