import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { logInstitutionAudit } from '@/lib/audit';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

async function getBusStudentIds(
  instId: string,
  busId: string,
  routeId?: string | null
): Promise<string[]> {
  try {
    const rows = routeId && isValidUUID(routeId)
      ? await query<{ student_id: string }>(
          `SELECT DISTINCT student_id
           FROM institutional_student_transport
           WHERE institution_id = $1 AND route_id = $2 AND status = 'ACTIVE';`,
          [instId, routeId]
        )
      : await query<{ student_id: string }>(
          `SELECT DISTINCT st.student_id
           FROM institutional_student_transport st
           JOIN institutional_bus_routes r ON r.id = st.route_id
           WHERE st.institution_id = $1 AND r.bus_id = $2 AND r.is_active = true AND st.status = 'ACTIVE';`,
          [instId, busId]
        );
    return rows.map((r) => String(r.student_id)).filter(Boolean);
  } catch {
    return [];
  }
}

function formatBusTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const instId = actor.tenantId;

    const [buses, routes, activeTrips, myTrips, instRows] = await Promise.all([
      query(
        `SELECT id, bus_number, registration_plate, capacity, driver_name, driver_phone,
                conductor_staff_id, conductor_name
         FROM institutional_buses
         WHERE institution_id = $1 AND is_active = true
         ORDER BY bus_number ASC;`,
        [instId]
      ),
      query(
        `SELECT id, bus_id, route_name, stops
         FROM institutional_bus_routes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY route_name ASC;`,
        [instId]
      ),
      query(
        `SELECT *
         FROM institutional_bus_trips
         WHERE institution_id = $1 AND status IN ('IN_PROGRESS', 'EMERGENCY')
         ORDER BY started_at DESC;`,
        [instId]
      ),
      query(
        `SELECT id, bus_id, bus_number, trip_type, status, current_checkpoint, started_at, ended_at
         FROM institutional_bus_trips
         WHERE institution_id = $1 AND conductor_id = $2
         ORDER BY started_at DESC
         LIMIT 25;`,
        [instId, actor.userId]
      ),
      query<{ name: string }>(
        `SELECT name FROM institutions WHERE id = $1 LIMIT 1;`,
        [instId]
      ),
    ]);

    const busList = buses.map((b: any) => ({
      ...b,
      routes: routes.filter((r: any) => r.bus_id === b.id),
      activeTrip: activeTrips.find((t: any) => t.bus_id === b.id) || null,
      isAssignedToMe: b.conductor_staff_id === actor.userId,
    }));

    return NextResponse.json({
      success: true,
      institutionName: instRows[0]?.name || null,
      buses: busList,
      myTrips,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load conductor buses.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const instId = actor.tenantId;
    const actorName = actor.name || actor.email || 'Conductor';
    const body = await request.json().catch(() => null);
    const action = String(body?.action || '').trim().toLowerCase();
    const busId = String(body?.bus_id || '').trim();

    if (!isValidUUID(busId)) {
      return NextResponse.json({ success: false, error: 'Valid bus_id is required.' }, { status: 400 });
    }

    const busRows = await query(
      `SELECT id, bus_number FROM institutional_buses WHERE id = $1 AND institution_id = $2 AND is_active = true LIMIT 1;`,
      [busId, instId]
    );
    if (busRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Bus not found.' }, { status: 404 });
    }
    const bus = busRows[0];

    if (action === 'start_trip') {
      const tripType = String(body?.trip_type || 'MORNING_PICKUP').toUpperCase() === 'AFTERNOON_DROP'
        ? 'AFTERNOON_DROP'
        : 'MORNING_PICKUP';
      const routeId = body?.route_id && isValidUUID(String(body.route_id)) ? String(body.route_id) : null;
      const startCheckpoint = String(body?.checkpoint_name || 'Trip Started').trim().slice(0, 160);

      // Close any stale IN_PROGRESS trip on this bus first
      await query(
        `UPDATE institutional_bus_trips
         SET status = 'COMPLETED', ended_at = NOW(), updated_at = NOW()
         WHERE institution_id = $1 AND bus_id = $2 AND status = 'IN_PROGRESS';`,
        [instId, busId]
      );

      const tripRows = await query(
        `INSERT INTO institutional_bus_trips (
          institution_id, bus_id, bus_number, route_id, conductor_id, conductor_name,
          trip_type, status, current_checkpoint, stops_completed, started_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'IN_PROGRESS', $8, $9::jsonb, NOW())
        RETURNING *;`,
        [
          instId,
          busId,
          bus.bus_number,
          routeId,
          actor.userId,
          actorName,
          tripType,
          startCheckpoint,
          JSON.stringify([{ name: startCheckpoint, at: new Date().toISOString(), by: actorName }]),
        ]
      );

      const trip = tripRows[0];
      await query(
        `INSERT INTO institutional_bus_activity_logs
         (institution_id, trip_id, bus_id, bus_number, actor_id, actor_name, action, checkpoint_name, notes)
         VALUES ($1, $2, $3, $4, $5, $6, 'START_TRIP', $7, $8);`,
        [instId, trip.id, busId, bus.bus_number, actor.userId, actorName, startCheckpoint, `${tripType} started`]
      );

      void getBusStudentIds(instId, busId, routeId).then((studentIds) => {
        if (studentIds.length === 0) return;
        const tripLabel = tripType === 'AFTERNOON_DROP' ? 'Afternoon Drop' : 'Morning Pickup';
        return dispatchInstitutionalPush({
          institutionId: instId,
          targetRoles: ['STUDENT', 'PARENT'],
          targetUserIds: studentIds,
          category: 'circular',
          title: `Bus ${bus.bus_number} Started`,
          body: `${tripLabel} • ${startCheckpoint} (${formatBusTime()})`,
          route: '/(student)/bus',
          data: { busId, tripId: trip.id },
        });
      }).catch(() => {});

      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, trip });
    }

    if (action === 'checkpoint') {
      const checkpointName = String(body?.checkpoint_name || '').trim().slice(0, 160);
      if (!checkpointName) {
        return NextResponse.json({ success: false, error: 'checkpoint_name is required.' }, { status: 400 });
      }

      const activeRows = await query(
        `SELECT * FROM institutional_bus_trips
         WHERE institution_id = $1 AND bus_id = $2 AND status IN ('IN_PROGRESS', 'EMERGENCY')
         ORDER BY started_at DESC LIMIT 1;`,
        [instId, busId]
      );
      if (activeRows.length === 0) {
        return NextResponse.json({ success: false, error: 'No active trip found for this bus. Start a trip first.' }, { status: 409 });
      }
      const trip = activeRows[0];
      const existingStops = Array.isArray(trip.stops_completed) ? trip.stops_completed : [];
      const nextStops = [...existingStops, { name: checkpointName, at: new Date().toISOString(), by: actorName }];

      const updated = await query(
        `UPDATE institutional_bus_trips
         SET current_checkpoint = $1,
             stops_completed = $2::jsonb,
             updated_at = NOW()
         WHERE id = $3 AND institution_id = $4
         RETURNING *;`,
        [checkpointName, JSON.stringify(nextStops), trip.id, instId]
      );

      await query(
        `INSERT INTO institutional_bus_activity_logs
         (institution_id, trip_id, bus_id, bus_number, actor_id, actor_name, action, checkpoint_name, notes)
         VALUES ($1, $2, $3, $4, $5, $6, 'CHECKPOINT_REACHED', $7, $8);`,
        [instId, trip.id, busId, bus.bus_number, actor.userId, actorName, checkpointName, `Reached checkpoint ${checkpointName}`]
      );

      void getBusStudentIds(instId, busId, trip.route_id).then((studentIds) => {
        if (studentIds.length === 0) return;
        return dispatchInstitutionalPush({
          institutionId: instId,
          targetRoles: ['STUDENT', 'PARENT'],
          targetUserIds: studentIds,
          category: 'circular',
          title: `Bus ${bus.bus_number} Update`,
          body: `Reached ${checkpointName} • ${formatBusTime()}`,
          route: '/(student)/bus',
          data: { busId, tripId: trip.id, checkpoint: checkpointName },
        });
      }).catch(() => {});

      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, trip: updated[0] });
    }

    if (action === 'end_trip') {
      const endCheckpoint = String(body?.checkpoint_name || 'Trip Completed').trim().slice(0, 160);
      const updated = await query(
        `UPDATE institutional_bus_trips
         SET status = 'COMPLETED',
             current_checkpoint = $1,
             ended_at = NOW(),
             updated_at = NOW()
         WHERE institution_id = $2 AND bus_id = $3 AND status IN ('IN_PROGRESS', 'EMERGENCY')
         RETURNING *;`,
        [endCheckpoint, instId, busId]
      );

      await query(
        `INSERT INTO institutional_bus_activity_logs
         (institution_id, trip_id, bus_id, bus_number, actor_id, actor_name, action, checkpoint_name, notes)
         VALUES ($1, $2, $3, $4, $5, $6, 'END_TRIP', $7, 'Trip ended');`,
        [instId, updated[0]?.id || null, busId, bus.bus_number, actor.userId, actorName, endCheckpoint]
      );

      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, trip: updated[0] || null });
    }

    if (action === 'sos') {
      const note = String(body?.notes || 'Emergency / Breakdown reported by conductor').trim();
      const updated = await query(
        `UPDATE institutional_bus_trips
         SET status = 'EMERGENCY',
             updated_at = NOW()
         WHERE institution_id = $1 AND bus_id = $2 AND status = 'IN_PROGRESS'
         RETURNING *;`,
        [instId, busId]
      );

      await query(
        `INSERT INTO institutional_bus_activity_logs
         (institution_id, trip_id, bus_id, bus_number, actor_id, actor_name, action, checkpoint_name, notes)
         VALUES ($1, $2, $3, $4, $5, $6, 'SOS_ALERT', $7, $8);`,
        [instId, updated[0]?.id || null, busId, bus.bus_number, actor.userId, actorName, updated[0]?.current_checkpoint || null, note]
      );

      void logInstitutionAudit({
        institutionId: instId,
        actorName,
        actorEmail: actor.email || 'conductor@alphaeduhub.in',
        action: 'BUS_SOS_ALERT',
        entity: 'transport',
        entityId: instId,
        details: `SOS on ${bus.bus_number}: ${note}`,
        severity: 'warning',
        prefixInstitutionInDetails: false,
      });

      void getBusStudentIds(instId, busId, updated[0]?.route_id).then((studentIds) => {
        if (studentIds.length > 0) {
          void dispatchInstitutionalPush({
            institutionId: instId,
            targetRoles: ['STUDENT', 'PARENT'],
            targetUserIds: studentIds,
            category: 'circular',
            title: `Bus ${bus.bus_number} Alert`,
            body: note,
            route: '/(student)/bus',
            data: { busId, tripId: updated[0]?.id, sos: true },
          }).catch(() => {});
        }
        return dispatchInstitutionalPush({
          institutionId: instId,
          targetRoles: ['ADMIN'],
          category: 'circular',
          title: `SOS: Bus ${bus.bus_number}`,
          body: note,
          data: { busId, tripId: updated[0]?.id, sos: true },
        });
      }).catch(() => {});

      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, trip: updated[0] || null });
    }

    return NextResponse.json({ success: false, error: 'Invalid conductor action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Conductor action failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
