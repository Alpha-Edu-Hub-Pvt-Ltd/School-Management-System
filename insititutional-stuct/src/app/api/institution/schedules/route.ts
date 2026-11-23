import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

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
    const cached = getCached<any>(cacheKey);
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
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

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
      { status: 500 }
    );
  }
}
