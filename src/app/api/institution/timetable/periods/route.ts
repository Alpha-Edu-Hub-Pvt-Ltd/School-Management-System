import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const instId = auth.instId;

    if (!instId) {
      return NextResponse.json({ success: true, periods: [] });
    }

    const rows = await query(
      `SELECT id, slot_order, label, start_time, end_time, is_break, break_name, created_at
       FROM institutional_period_slots
       WHERE institution_id = $1
       ORDER BY slot_order ASC;`,
      [instId]
    );

    return NextResponse.json({
      success: true,
      institutionId: instId,
      periods: rows || [],
    });
  } catch (error: any) {
    console.error('Error fetching period timings:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch period timings' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const instId = auth.instId;

    if (!instId) {
      return NextResponse.json(
        { success: false, error: 'No active institution found in context' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const periods = Array.isArray(body?.periods) ? body.periods : [];

    // Delete existing custom period slots for this institution
    await query(`DELETE FROM institutional_period_slots WHERE institution_id = $1;`, [instId]);

    const insertedRows: any[] = [];

    if (periods.length > 0) {
      for (let i = 0; i < periods.length; i++) {
        const p = periods[i];
        const slotOrder = typeof p.slot_order === 'number' ? p.slot_order : i + 1;
        const label = (p.label || `Period ${slotOrder}`).trim();
        const startTime = (p.start_time || p.startTime || '08:30 AM').trim();
        const endTime = (p.end_time || p.endTime || '09:15 AM').trim();
        const isBreak = Boolean(p.is_break || p.isBreak);
        const breakName = p.break_name || (isBreak ? label : null);

        const ins = await query(
          `INSERT INTO institutional_period_slots (
            institution_id, slot_order, label, start_time, end_time, is_break, break_name
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, slot_order, label, start_time, end_time, is_break, break_name;`,
          [instId, slotOrder, label, startTime, endTime, isBreak, breakName]
        );
        if (ins && ins.length > 0) {
          insertedRows.push(ins[0]);
        }
      }
    }

    // Invalidate timetable caches
    invalidateCache(`api_institution_timetable_${instId}`);
    invalidateCache('api_dashboard');

    return NextResponse.json({
      success: true,
      message: `Saved ${insertedRows.length} custom period slots successfully.`,
      periods: insertedRows,
    });
  } catch (error: any) {
    console.error('Error saving period timings:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save period timings' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const instId = auth.instId;

    if (!instId) {
      return NextResponse.json(
        { success: false, error: 'No active institution found in context' },
        { status: 400 }
      );
    }

    await query(`DELETE FROM institutional_period_slots WHERE institution_id = $1;`, [instId]);
    invalidateCache(`api_institution_timetable_${instId}`);

    return NextResponse.json({
      success: true,
      message: 'Custom period slots reset to empty state.',
    });
  } catch (error: any) {
    console.error('Error resetting period timings:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to reset period timings' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
