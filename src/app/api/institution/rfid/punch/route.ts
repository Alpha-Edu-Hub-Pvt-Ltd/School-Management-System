import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { logInstitutionAudit } from '@/lib/audit';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

function normalizeCardUid(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9:-]/g, '');
}

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!['super_admin', 'institution_admin', 'faculty', 'admissions'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const url = new URL(request.url);
    const dateYmd = String(url.searchParams.get('date') || new Date().toISOString().slice(0, 10)).slice(0, 10);

    const punches = await query(
      `SELECT id, card_uid, holder_type, holder_id, holder_name, holder_code,
              source, location, direction, punched_at
       FROM institutional_punch_logs
       WHERE institution_id = $1
         AND holder_type = 'STUDENT'
         AND punched_at::date = $2::date
       ORDER BY punched_at DESC
       LIMIT 300;`,
      [actor.tenantId, dateYmd]
    );

    return NextResponse.json({ success: true, punches });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load today punches.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor || !actor.tenantId || !isValidUUID(actor.tenantId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!['super_admin', 'institution_admin', 'faculty', 'admissions'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const url = new URL(request.url);
    const punchId = String(url.searchParams.get('id') || '').trim();
    if (!isValidUUID(punchId)) {
      return NextResponse.json({ success: false, error: 'Valid punch id is required.' }, { status: 400 });
    }

    const deleted = await query(
      `DELETE FROM institutional_punch_logs
       WHERE id = $1 AND institution_id = $2
       RETURNING id, holder_type, holder_id, holder_name, holder_code, punched_at::date::text AS punch_date;`,
      [punchId, actor.tenantId]
    );
    if (deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Punch log not found.' }, { status: 404 });
    }

    const row = deleted[0];
    if (row.holder_type === 'STUDENT' && row.holder_code && row.punch_date) {
      await query(
        `INSERT INTO institutional_attendance_records
         (institution_id, student_id, student_code, date, status, session, remarks)
         VALUES ($1, $2, $3, $4::date, 'ABSENT', 'FULL_DAY', 'RFID punch removed')
         ON CONFLICT (institution_id, student_code, date)
         DO UPDATE SET status = 'ABSENT', remarks = 'RFID punch removed';`,
        [actor.tenantId, row.holder_id, row.holder_code, row.punch_date]
      ).catch(() => {});
    }

    return NextResponse.json({ success: true, deleted: row });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete punch log.' },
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
    if (!['super_admin', 'institution_admin', 'faculty', 'admissions'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const instId = actor.tenantId;

    const body = await request.json().catch(() => null);
    const cardUid = normalizeCardUid(body?.card_uid);
    const manualStudentId = String(body?.student_id || '').trim();
    const source = String(body?.source || (cardUid ? 'NFC_KIOSK' : 'MANUAL')).trim().toUpperCase();
    const location = String(body?.location || 'Classroom / Gate').trim().slice(0, 120);
    const direction = String(body?.direction || 'IN').trim().toUpperCase() === 'OUT' ? 'OUT' : 'IN';
    const todayYmd = new Date().toISOString().slice(0, 10);

    let cardId: string | null = null;
    let holderType: 'STUDENT' | 'STAFF' = 'STUDENT';
    let holderId = '';
    let holderName = '';
    let holderCode = '';
    let resolvedUid = cardUid || 'MANUAL';

    if (cardUid) {
      const cardRows = await query(
        `SELECT c.id, c.card_uid, c.holder_type, c.holder_id, c.status,
                COALESCE(stu.full_name, stf.full_name) AS holder_name,
                COALESCE(stu.student_code, stf.staff_code) AS holder_code
         FROM institutional_rfid_cards c
         LEFT JOIN institutional_students stu
           ON c.holder_type = 'STUDENT' AND c.holder_id = stu.id AND stu.institution_id = c.institution_id AND stu.deleted_at IS NULL
         LEFT JOIN institutional_staff stf
           ON c.holder_type = 'STAFF' AND c.holder_id = stf.id AND stf.institution_id = c.institution_id
         WHERE c.institution_id = $1 AND c.card_uid = $2
         LIMIT 1;`,
        [instId, cardUid]
      );

      if (cardRows.length === 0) {
        return NextResponse.json(
          { success: false, error: `Unregistered NFC/RFID card (${cardUid}).` },
          { status: 404 }
        );
      }
      if (cardRows[0].status !== 'ACTIVE' || !cardRows[0].holder_name) {
        return NextResponse.json(
          { success: false, error: `Card ${cardUid} is ${cardRows[0].status || 'INACTIVE'}.` },
          { status: 403 }
        );
      }

      // 2-minute anti-passback debounce on card taps
      const recentTap = await query(
        `SELECT id, punched_at FROM institutional_punch_logs
         WHERE institution_id = $1 AND card_uid = $2 AND punched_at > NOW() - INTERVAL '2 minutes'
         ORDER BY punched_at DESC LIMIT 1;`,
        [instId, cardUid]
      );
      if (recentTap.length > 0) {
        return NextResponse.json({
          success: true,
          debounced: true,
          holder: {
            type: cardRows[0].holder_type,
            id: cardRows[0].holder_id,
            name: cardRows[0].holder_name,
            code: cardRows[0].holder_code,
          },
          message: `Already punched within last 2 minutes (${cardRows[0].holder_name}).`,
        });
      }

      cardId = cardRows[0].id;
      holderType = cardRows[0].holder_type;
      holderId = cardRows[0].holder_id;
      holderName = cardRows[0].holder_name;
      holderCode = cardRows[0].holder_code;
      resolvedUid = cardRows[0].card_uid;
    } else if (isValidUUID(manualStudentId)) {
      const stuRows = await query(
        `SELECT id, full_name, student_code FROM institutional_students
         WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL LIMIT 1;`,
        [manualStudentId, instId]
      );
      if (stuRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Student not found.' }, { status: 404 });
      }
      holderType = 'STUDENT';
      holderId = stuRows[0].id;
      holderName = stuRows[0].full_name;
      holderCode = stuRows[0].student_code;
    } else {
      return NextResponse.json(
        { success: false, error: 'Either card_uid or student_id is required.' },
        { status: 400 }
      );
    }

    const punchRows = await query(
      `INSERT INTO institutional_punch_logs
       (institution_id, card_id, card_uid, holder_type, holder_id, holder_name, holder_code, source, location, direction, punched_at, meta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), $11::jsonb)
       RETURNING *;`,
      [
        instId,
        cardId,
        resolvedUid,
        holderType,
        holderId,
        holderName,
        holderCode,
        source,
        location,
        direction,
        JSON.stringify({ recorded_by: actor.userId, actor_name: actor.name || actor.email }),
      ]
    );

    if (holderType === 'STUDENT' && direction === 'IN') {
      await query(
        `INSERT INTO institutional_attendance_records
         (institution_id, student_id, student_code, date, status, session, remarks)
         VALUES ($1, $2, $3, $4::date, 'PRESENT', 'FULL_DAY', $5)
         ON CONFLICT (institution_id, student_code, date)
         DO UPDATE SET status = 'PRESENT', remarks = EXCLUDED.remarks;`,
        [instId, holderId, holderCode, todayYmd, `${source}: ${location}`]
      ).catch(() => {});
    }

    void logInstitutionAudit({
      institutionId: instId,
      actorName: actor.name || actor.email || 'NFC Kiosk',
      actorEmail: actor.email || 'kiosk@alphaeduhub.in',
      action: 'RFID_ATTENDANCE_PUNCH',
      entity: 'rfid',
      entityId: instId,
      details: `${source} ${direction} punch for ${holderType} ${holderName} (${holderCode}) • Card: ${resolvedUid} • ${location}`,
      severity: 'success',
      prefixInstitutionInDetails: false,
    });

    if (holderType === 'STUDENT' && holderId) {
      const punchTimeLabel = new Date().toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      });
      void dispatchInstitutionalPush({
        institutionId: instId,
        targetRoles: ['STUDENT', 'PARENT'],
        targetUserIds: [holderId],
        category: 'circular',
        title: direction === 'OUT' ? 'Checked Out' : 'Checked In',
        body: `Checked ${direction === 'OUT' ? 'out' : 'in'} at ${location} • ${punchTimeLabel}`,
        route: '/(student)/attendance',
        data: { punchId: punchRows[0]?.id, cardUid: resolvedUid },
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      punch: punchRows[0],
      holder: { type: holderType, id: holderId, name: holderName, code: holderCode },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to record NFC/RFID punch.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
