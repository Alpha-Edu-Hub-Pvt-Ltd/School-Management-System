import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json(
        { success: true, schedules: [] },
        { headers: { 'X-Cache': 'EMPTY-TENANT' } }
      );
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month')?.trim() || '';
    const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : '';

    const cacheKey = `api_institution_schedules_${instId}_${validMonth || 'all'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const schedules = validMonth
      ? await query(
          `SELECT id, time_slot, title, subtitle, event_type,
                  TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                  created_at
           FROM institutional_schedules
           WHERE institution_id = $1
             AND TO_CHAR(COALESCE(scheduled_date, CURRENT_DATE), 'YYYY-MM') = $2
           ORDER BY scheduled_date ASC NULLS LAST, created_at ASC;`,
          [instId, validMonth]
        )
      : await query(
          `SELECT id, time_slot, title, subtitle, event_type,
                  TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                  created_at
           FROM institutional_schedules
           WHERE institution_id = $1
           ORDER BY scheduled_date ASC NULLS LAST, created_at ASC;`,
          [instId]
        );

    const payload = { success: true, schedules };
    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch academic calendar' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const title = String(body?.title || '').trim();
    const subtitle = String(body?.subtitle ?? '').trim();
    const eventType = String(body?.event_type || 'school').trim();
    const timeSlot = String(body?.time_slot || 'All Day').trim() || 'All Day';
    const scheduledDate = isValidDateString(body?.scheduled_date)
      ? body.scheduled_date.trim()
      : new Date().toISOString().slice(0, 10);

    if (!title) {
      return NextResponse.json(
        { success: false, error: 'Event title is required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type, scheduled_date)
       VALUES ($1, $2, $3, $4, $5, $6::date)
       RETURNING id, time_slot, title, subtitle, event_type,
                 TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                 created_at;`,
      [instId, timeSlot, title, subtitle, eventType, scheduledDate]
    );

    invalidateCache('api_institution_schedules_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({ success: true, schedule: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create calendar event' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const id = String(body?.id || '').trim();
    const title = String(body?.title || '').trim();
    const subtitle = body?.subtitle !== undefined ? String(body.subtitle).trim() : null;
    const eventType = body?.event_type ? String(body.event_type).trim() : null;
    const timeSlot = body?.time_slot ? String(body.time_slot).trim() : null;
    const scheduledDate = isValidDateString(body?.scheduled_date) ? body.scheduled_date.trim() : null;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Event ID is required' }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ success: false, error: 'Event title is required' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_schedules
       SET title = $1,
           subtitle = COALESCE($2, subtitle),
           event_type = COALESCE($3, event_type),
           time_slot = COALESCE($4, time_slot),
           scheduled_date = COALESCE($5::date, scheduled_date)
       WHERE id = $6 AND institution_id = $7
       RETURNING id, time_slot, title, subtitle, event_type,
                 TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                 created_at;`,
      [title, subtitle, eventType, timeSlot, scheduledDate, id, instId]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Calendar event not found' }, { status: 404 });
    }

    invalidateCache('api_institution_schedules_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({ success: true, schedule: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update calendar event' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Event ID is required' }, { status: 400 });
    }

    const deleted = await query(
      `DELETE FROM institutional_schedules
       WHERE id = $1 AND institution_id = $2
       RETURNING id;`,
      [id, instId]
    );

    if (!deleted.length) {
      return NextResponse.json({ success: false, error: 'Calendar event not found' }, { status: 404 });
    }

    invalidateCache('api_institution_schedules_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete calendar event' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
