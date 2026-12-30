import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

const VALID_AUDIENCES = new Set(['all', 'students', 'teachers']);

function normalizeAudience(value: unknown): 'all' | 'students' | 'teachers' {
  const normalized = String(value || 'all').trim().toLowerCase();
  return VALID_AUDIENCES.has(normalized) ? (normalized as 'all' | 'students' | 'teachers') : 'all';
}

async function ensureCalendarTable() {
  await query(
    `CREATE TABLE IF NOT EXISTS public.institutional_calendar_events (
       id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
       institution_id UUID NOT NULL,
       event_date DATE NOT NULL,
       title VARCHAR(255) NOT NULL,
       description TEXT DEFAULT '',
       event_type VARCHAR(40) NOT NULL DEFAULT 'school',
       target_audience VARCHAR(32) NOT NULL DEFAULT 'all',
       class_id UUID REFERENCES public.institutional_classes(id) ON DELETE CASCADE,
       created_at TIMESTAMPTZ DEFAULT NOW(),
       updated_at TIMESTAMPTZ DEFAULT NOW()
     );`
  ).catch(() => {});
  await query(
    `ALTER TABLE public.institutional_calendar_events
       ADD COLUMN IF NOT EXISTS target_audience VARCHAR(32) NOT NULL DEFAULT 'all',
       ADD COLUMN IF NOT EXISTS class_id UUID;`
  ).catch(() => {});
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json(
        { success: true, events: [] },
        { headers: { 'X-Cache': 'EMPTY-TENANT' } }
      );
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month')?.trim() || '';
    const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : '';

    const cacheKey = `api_institution_calendar_${instId}_${validMonth || 'all'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    await ensureCalendarTable();

    const events = validMonth
      ? await query(
          `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
           FROM public.institutional_calendar_events
           WHERE institution_id = $1
             AND TO_CHAR(event_date, 'YYYY-MM') = $2
           ORDER BY event_date ASC, created_at ASC;`,
          [instId, validMonth]
        )
      : await query(
          `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at
           FROM public.institutional_calendar_events
           WHERE institution_id = $1
           ORDER BY event_date ASC, created_at ASC;`,
          [instId]
        );

    const payload = { success: true, events };
    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch academic calendar' },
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

    const body = await request.json().catch(() => null);
    const title = String(body?.title || '').trim();
    const description = String(body?.description ?? '').trim();
    const eventType = String(body?.event_type || 'school').trim();
    const targetAudience = normalizeAudience(body?.target_audience);
    const rawClassId = body?.class_id ? String(body.class_id).trim() : '';
    const classId = rawClassId ? (isValidUUID(rawClassId) ? rawClassId : null) : null;
    if (rawClassId && !classId) {
      return NextResponse.json({ success: false, error: 'Invalid class_id' }, { status: 400 });
    }
    const eventDate = isValidDateString(body?.event_date)
      ? body.event_date.trim()
      : new Date().toISOString().slice(0, 10);

    if (!title) {
      return NextResponse.json({ success: false, error: 'Event title is required' }, { status: 400 });
    }

    await ensureCalendarTable();

    const result = await query(
      `INSERT INTO public.institutional_calendar_events (institution_id, event_date, title, description, event_type, target_audience, class_id)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7::uuid)
       RETURNING id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at;`,
      [instId, eventDate, title, description, eventType, targetAudience, classId]
    );

    invalidateCache(`api_institution_calendar_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);
    invalidateCache(`api_mobile_calendar_${instId}`);

    return NextResponse.json({ success: true, event: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create calendar event' },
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

    const body = await request.json().catch(() => null);
    const id = String(body?.id || '').trim();
    const title = String(body?.title || '').trim();
    const description = body?.description !== undefined ? String(body.description).trim() : null;
    const eventType = body?.event_type ? String(body.event_type).trim() : null;
    const targetAudience =
      body?.target_audience !== undefined ? normalizeAudience(body.target_audience) : null;
    const hasClassId = body && Object.prototype.hasOwnProperty.call(body, 'class_id');
    const rawClassId = hasClassId && body.class_id ? String(body.class_id).trim() : '';
    if (rawClassId && !isValidUUID(rawClassId)) {
      return NextResponse.json({ success: false, error: 'Invalid class_id' }, { status: 400 });
    }
    const classId = rawClassId ? rawClassId : null;
    const eventDate = isValidDateString(body?.event_date) ? body.event_date.trim() : null;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Event ID is required' }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ success: false, error: 'Event title is required' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE public.institutional_calendar_events
       SET title = $1,
           description = COALESCE($2, description),
           event_type = COALESCE($3, event_type),
           event_date = COALESCE($4::date, event_date),
           target_audience = COALESCE($5, target_audience),
           class_id = CASE WHEN $6::boolean THEN $7::uuid ELSE class_id END,
           updated_at = NOW()
       WHERE id = $8 AND institution_id = $9
       RETURNING id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience, class_id, created_at;`,
      [title, description, eventType, eventDate, targetAudience, hasClassId, classId, id, instId]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Calendar event not found' }, { status: 404 });
    }

    invalidateCache(`api_institution_calendar_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);
    invalidateCache(`api_mobile_calendar_${instId}`);

    return NextResponse.json({ success: true, event: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update calendar event' },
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
      `DELETE FROM public.institutional_calendar_events
       WHERE id = $1 AND institution_id = $2
       RETURNING id;`,
      [id, instId]
    );

    if (!deleted.length) {
      return NextResponse.json({ success: false, error: 'Calendar event not found' }, { status: 404 });
    }

    invalidateCache(`api_institution_calendar_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);
    invalidateCache(`api_mobile_calendar_${instId}`);

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete calendar event' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
