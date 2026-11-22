import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const schedules = await query(
      `SELECT id, time_slot, title, subtitle, event_type, scheduled_date, created_at
       FROM institutional_schedules
       WHERE institution_id = $1
       ORDER BY created_at ASC;`,
      [instId]
    );
    return NextResponse.json({ success: true, schedules });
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

    return NextResponse.json({ success: true, schedule: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create schedule' },
      { status: 500 }
    );
  }
}
