import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireStudentAccess } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireStudentAccess(request);
    if (!auth.ok) return auth.response;
    const { actor, effectiveStudentId, tenant } = auth;
    const studentId = effectiveStudentId || actor.userId;
    const instId = actor.tenantId || tenant.id;

    const rows = await query(
      `SELECT st.pickup_stop_name, st.drop_stop_name,
              r.id AS route_id, r.route_name, r.stops, r.monthly_transport_fee,
              b.id AS bus_id, b.bus_number, b.registration_plate, b.driver_name, b.driver_phone, b.conductor_name
       FROM institutional_student_transport st
       JOIN institutional_bus_routes r ON r.id = st.route_id
       LEFT JOIN institutional_buses b ON b.id = r.bus_id
       WHERE st.institution_id = $1 AND st.student_id = $2 AND st.status = 'ACTIVE'
       LIMIT 1;`,
      [instId, studentId]
    );

    if (rows.length === 0) {
      return NextResponse.json({ success: true, assigned: false, transport: null, activeTrip: null });
    }

    const transport = rows[0];
    let activeTrip: any = null;
    if (transport.bus_id) {
      const tripRows = await query(
        `SELECT id, bus_number, trip_type, status, current_checkpoint, stops_completed, started_at, ended_at, conductor_name
         FROM institutional_bus_trips
         WHERE institution_id = $1 AND bus_id = $2
         ORDER BY started_at DESC
         LIMIT 1;`,
        [instId, transport.bus_id]
      );
      activeTrip = tripRows[0] || null;
    }

    return NextResponse.json({
      success: true,
      assigned: true,
      transport,
      activeTrip,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load student transport status.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
