import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        schedules: [],
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const cacheKey = `api_institution_schedules_${instId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const schedules = await query(
      `SELECT id, time_slot, title, subtitle, event_type, scheduled_date, created_at
       FROM institutional_schedules
       WHERE institution_id = $1
       ORDER BY created_at ASC;`,
      [instId]
    );

    const payload = { success: true, schedules };
    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch schedules' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const body = await request.json();
    const { time_slot, title, subtitle = '', event_type = 'class' } = body;

    if (!time_slot || !title) {
      return NextResponse.json(
        { success: false, error: 'Time slot and title are required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [instId, time_slot, title, subtitle, event_type]
    );

    invalidateCache('api_institution_schedules_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({ success: true, schedule: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create schedule' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
