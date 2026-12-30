import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import {
  formatTeacherUsername,
  generateRandomPassword,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';
import { formatStaffCode, getNextGlobalStaffSequence } from '@/lib/staffCodes';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowAdmissions: true,
      allowOperations: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const cacheKey = `api_institution_transport_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 15, async () => {
    const [buses, routes, assignments, activeTrips, activityLogs, students, staff, drivers] = await Promise.all([
      query(
        `SELECT id, institution_id, bus_number, registration_plate, capacity,
                driver_name, driver_phone, conductor_staff_id, conductor_name,
                is_active, created_at, updated_at
         FROM institutional_buses
         WHERE institution_id = $1 AND is_active = true
         ORDER BY bus_number ASC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT r.id, r.institution_id, r.bus_id, r.route_name, r.stops,
                r.monthly_transport_fee, r.is_active, r.created_at, b.bus_number
         FROM institutional_bus_routes r
         LEFT JOIN institutional_buses b ON b.id = r.bus_id
         WHERE r.institution_id = $1 AND r.is_active = true
         ORDER BY r.route_name ASC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT st.id, st.institution_id, st.student_id, st.route_id,
                st.pickup_stop_name, st.drop_stop_name, st.status, st.created_at,
                s.full_name AS student_name, s.student_code, s.class_grade, s.section,
                r.route_name, b.bus_number
         FROM institutional_student_transport st
         JOIN institutional_students s ON s.id = st.student_id AND s.deleted_at IS NULL
         JOIN institutional_bus_routes r ON r.id = st.route_id
         LEFT JOIN institutional_buses b ON b.id = r.bus_id
         WHERE st.institution_id = $1
         ORDER BY s.full_name ASC
         LIMIT 1000;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, institution_id, bus_id, route_id, bus_number, trip_type,
                status, current_checkpoint, conductor_id, conductor_name,
                started_at, ended_at, updated_at
         FROM institutional_bus_trips
         WHERE institution_id = $1 AND status IN ('IN_PROGRESS', 'EMERGENCY')
         ORDER BY started_at DESC
         LIMIT 100;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, institution_id, trip_id, bus_id, bus_number, actor_id,
                actor_name, action, checkpoint_name, notes, logged_at
         FROM institutional_bus_activity_logs
         WHERE institution_id = $1
         ORDER BY logged_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, full_name, student_code, class_grade, section
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND COALESCE(status, 'active') = 'active'
         ORDER BY full_name ASC LIMIT 500;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, full_name, staff_code, designation, phone
         FROM institutional_staff
         WHERE institution_id = $1 AND COALESCE(status, 'active') = 'active'
         ORDER BY full_name ASC LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, full_name, staff_code, email, phone, designation, staff_type,
                monthly_salary, employment_details, account_access, date_joined
         FROM institutional_staff
         WHERE institution_id = $1
           AND COALESCE(status, 'active') = 'active'
           AND (
             UPPER(COALESCE(portal_role, '')) = 'DRIVER'
             OR LOWER(COALESCE(staff_type, '')) LIKE '%driver%'
             OR LOWER(COALESCE(staff_type, '')) LIKE '%conductor%'
           )
         ORDER BY full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return {
      success: true,
      buses,
      routes,
      assignments,
      activeTrips,
      activityLogs,
      students,
      staff,
      drivers: drivers.map((d: any) => sanitizeRecordAccountAccess(d)),
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load transport directory.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const body = await request.json().catch(() => null);
    const action = String(body?.action || '').trim();

    if (action === 'create_bus') {
      const busNumber = String(body?.bus_number || '').trim();
      if (!busNumber) {
        return NextResponse.json({ success: false, error: 'Bus number is required.' }, { status: 400 });
      }
      const conductorId =
        body?.conductor_staff_id && isValidUUID(String(body.conductor_staff_id))
          ? String(body.conductor_staff_id)
          : null;
      let conductorName = String(body?.conductor_name || '').trim() || null;
      if (conductorId && !conductorName) {
        const stf = await query(`SELECT full_name FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`, [conductorId, instId]);
        conductorName = stf[0]?.full_name || null;
      }

      const rows = await query(
        `INSERT INTO institutional_buses (
          institution_id, bus_number, registration_plate, capacity,
          driver_name, driver_phone, conductor_staff_id, conductor_name
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (institution_id, bus_number)
        DO UPDATE SET registration_plate = EXCLUDED.registration_plate,
                      capacity = EXCLUDED.capacity,
                      driver_name = EXCLUDED.driver_name,
                      driver_phone = EXCLUDED.driver_phone,
                      conductor_staff_id = EXCLUDED.conductor_staff_id,
                      conductor_name = EXCLUDED.conductor_name,
                      is_active = true,
                      updated_at = NOW()
        RETURNING *;`,
        [
          instId,
          busNumber,
          String(body?.registration_plate || '').trim() || null,
          Math.max(1, Number(body?.capacity) || 40),
          String(body?.driver_name || '').trim() || null,
          String(body?.driver_phone || '').trim() || null,
          conductorId,
          conductorName,
        ]
      );
      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, bus: rows[0] });
    }

    if (action === 'create_route') {
      const routeName = String(body?.route_name || '').trim();
      const busId = body?.bus_id && isValidUUID(String(body.bus_id)) ? String(body.bus_id) : null;
      const rawStops = Array.isArray(body?.stops) ? body.stops : [];
      const stops = rawStops
        .map((st: any, idx: number) => ({
          order: idx + 1,
          name: String(typeof st === 'string' ? st : st?.name || '').trim(),
          morning_eta: typeof st === 'object' ? String(st?.morning_eta || '').trim() : '',
          afternoon_eta: typeof st === 'object' ? String(st?.afternoon_eta || '').trim() : '',
        }))
        .filter((s: any) => Boolean(s.name));

      if (!routeName || stops.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Route name and at least one checkpoint are required.' },
          { status: 400 }
        );
      }

      const rows = await query(
        `INSERT INTO institutional_bus_routes (
          institution_id, bus_id, route_name, stops, monthly_transport_fee
        ) VALUES ($1, $2, $3, $4::jsonb, $5)
        RETURNING *;`,
        [instId, busId, routeName, JSON.stringify(stops), Math.max(0, Number(body?.monthly_transport_fee) || 0)]
      );
      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, route: rows[0] });
    }

    if (action === 'assign_student') {
      const studentId = String(body?.student_id || '').trim();
      const routeId = String(body?.route_id || '').trim();
      if (!isValidUUID(studentId) || !isValidUUID(routeId)) {
        return NextResponse.json({ success: false, error: 'Valid student_id and route_id are required.' }, { status: 400 });
      }
      const rows = await query(
        `INSERT INTO institutional_student_transport (
          institution_id, student_id, route_id, pickup_stop_name, drop_stop_name, status
        ) VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
        ON CONFLICT (institution_id, student_id)
        DO UPDATE SET route_id = EXCLUDED.route_id,
                      pickup_stop_name = EXCLUDED.pickup_stop_name,
                      drop_stop_name = EXCLUDED.drop_stop_name,
                      status = 'ACTIVE',
                      updated_at = NOW()
        RETURNING *;`,
        [
          instId,
          studentId,
          routeId,
          String(body?.pickup_stop_name || '').trim() || null,
          String(body?.drop_stop_name || '').trim() || null,
        ]
      );
      invalidateCache(`api_institution_transport_${instId}`);
      return NextResponse.json({ success: true, assignment: rows[0] });
    }

    if (action === 'onboard_driver') {
      const fullName = String(body?.full_name || '').trim();
      const email = String(body?.email || '').trim().toLowerCase();
      const phone = String(body?.phone || '').trim();
      const designation = String(body?.role_title || body?.designation || 'Driver / Conductor').trim();
      const licenseNumber = String(body?.license_number || '').trim();
      const monthlySalary = Math.max(0, Number(body?.monthly_salary) || 18000);

      if (!fullName || !email || !phone) {
        return NextResponse.json(
          { success: false, error: 'Driver name, email, and phone are required.' },
          { status: 400 }
        );
      }

      let seq = await getNextGlobalStaffSequence();
      let staffCode = formatStaffCode(seq);
      let loginUsername = formatTeacherUsername(staffCode, auth.tenant);
      const rawPassword = generateRandomPassword(10);
      const passwordHash = await bcrypt.hash(rawPassword, 12);

      const accountAccess: Record<string, any> = {
        login_username: loginUsername,
        password_hash: passwordHash,
        must_change_password: true,
        credentials_dispatched: false,
        email_dispatched: false,
        email_dispatched_at: null,
        email_status: 'pending',
        created_at: new Date().toISOString(),
      };

      const employmentDetails: Record<string, any> = {
        ...(licenseNumber ? { license_number: licenseNumber } : {}),
      };

      let insertedDriver: any = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const rows = await query(
            `INSERT INTO institutional_staff (
              institution_id, staff_code, full_name, email, phone, designation,
              staff_type, portal_role, department, employment_type, reporting_to, monthly_salary,
              date_joined, employment_details, account_access, status
            ) VALUES (
              $1, $2, $3, $4, $5, $6,
              'Driver / Conductor', 'DRIVER', 'Transport', 'Full-time', 'Operations Officer', $7,
              CURRENT_DATE, $8::jsonb, $9::jsonb, 'active'
            )
            RETURNING *;`,
            [
              instId,
              staffCode,
              fullName,
              email,
              phone,
              designation,
              monthlySalary,
              JSON.stringify(employmentDetails),
              JSON.stringify(accountAccess),
            ]
          );
          insertedDriver = rows[0];
          break;
        } catch (err: any) {
          if (err?.code === '23505' && attempt < 4) {
            seq = Math.max(seq + 1, await getNextGlobalStaffSequence());
            staffCode = formatStaffCode(seq);
            loginUsername = formatTeacherUsername(staffCode, auth.tenant);
            accountAccess.login_username = loginUsername;
            continue;
          }
          throw err;
        }
      }

      await query(
        `UPDATE institutions
         SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
         WHERE id = $1;`,
        [instId]
      ).catch(() => {});

      const emailResult = await sendFacultyOnboardingEmail({
        toName: fullName,
        toEmail: email,
        username: loginUsername,
        password: rawPassword,
        registrationNumber: staffCode,
        institutionName: auth.tenant.name,
        designation,
        department: 'Transport',
        portalRole: 'DRIVER',
      });

      if (emailResult.success) {
        accountAccess.credentials_dispatched = true;
        accountAccess.email_dispatched = true;
        accountAccess.email_dispatched_at = new Date().toISOString();
        accountAccess.email_status = 'delivered';
      } else {
        accountAccess.email_status = emailResult.message;
      }

      await query(
        `UPDATE institutional_staff SET account_access = $1::jsonb WHERE id = $2;`,
        [JSON.stringify(accountAccess), insertedDriver.id]
      ).catch(() => {});

      invalidateCache(`api_institution_staff_${instId}`);
      invalidateCache(`api_institution_data_${instId}`);
      invalidateCache(`api_institution_transport_${instId}`);

      return NextResponse.json({
        success: true,
        driver: sanitizeRecordAccountAccess({ ...insertedDriver, account_access: accountAccess }),
        credentials: {
          username: loginUsername,
          temporary_password: rawPassword,
          registration_number: staffCode,
          email_dispatched: emailResult.success,
          email_status: emailResult.message,
        },
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown transport action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update transport data.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const url = new URL(request.url);
    const kind = String(url.searchParams.get('kind') || '').trim();
    const id = String(url.searchParams.get('id') || '').trim();
    if (!isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid id is required.' }, { status: 400 });
    }

    if (kind === 'bus') {
      await query(`DELETE FROM institutional_buses WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    } else if (kind === 'route') {
      await query(`DELETE FROM institutional_bus_routes WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    } else if (kind === 'assignment') {
      await query(`DELETE FROM institutional_student_transport WHERE id = $1 AND institution_id = $2;`, [id, instId]);
    } else {
      return NextResponse.json({ success: false, error: 'Invalid kind parameter.' }, { status: 400 });
    }

    invalidateCache(`api_institution_transport_${instId}`);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete transport record.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
