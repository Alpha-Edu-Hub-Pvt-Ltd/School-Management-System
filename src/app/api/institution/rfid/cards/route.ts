import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

function normalizeCardUid(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9:-]/g, '');
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowAdmissions: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const cards = await query(
      `SELECT c.id, c.card_uid, c.holder_type, c.holder_id, c.status, c.issued_at,
              COALESCE(stu.full_name, stf.full_name) AS holder_name,
              COALESCE(stu.student_code, stf.staff_code) AS holder_code
       FROM institutional_rfid_cards c
       LEFT JOIN institutional_students stu
         ON c.holder_type = 'STUDENT' AND c.holder_id = stu.id AND stu.institution_id = c.institution_id
       LEFT JOIN institutional_staff stf
         ON c.holder_type = 'STAFF' AND c.holder_id = stf.id AND stf.institution_id = c.institution_id
       WHERE c.institution_id = $1
       ORDER BY c.updated_at DESC
       LIMIT 500;`,
      [instId]
    );

    return NextResponse.json({ success: true, cards });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load RFID cards.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAdmissions: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const body = await request.json().catch(() => null);
    const cardUid = normalizeCardUid(body?.card_uid);
    const holderType = String(body?.holder_type || 'STUDENT').trim().toUpperCase();
    const holderId = String(body?.holder_id || '').trim();

    if (!cardUid || cardUid.length < 4) {
      return NextResponse.json({ success: false, error: 'Valid Card UID is required.' }, { status: 400 });
    }
    if (holderType !== 'STUDENT' && holderType !== 'STAFF') {
      return NextResponse.json({ success: false, error: 'holder_type must be STUDENT or STAFF.' }, { status: 400 });
    }
    if (!isValidUUID(holderId)) {
      return NextResponse.json({ success: false, error: 'Valid holder_id UUID is required.' }, { status: 400 });
    }

    const holderCheck =
      holderType === 'STUDENT'
        ? await query(
            `SELECT id, full_name, student_code AS code FROM institutional_students WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL LIMIT 1;`,
            [holderId, instId]
          )
        : await query(
            `SELECT id, full_name, staff_code AS code FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
            [holderId, instId]
          );

    if (holderCheck.length === 0) {
      return NextResponse.json({ success: false, error: `${holderType} record not found in this campus.` }, { status: 404 });
    }

    const rows = await query(
      `INSERT INTO institutional_rfid_cards (institution_id, card_uid, holder_type, holder_id, status, issued_at, updated_at)
       VALUES ($1, $2, $3, $4, 'ACTIVE', NOW(), NOW())
       ON CONFLICT (institution_id, card_uid)
       DO UPDATE SET holder_type = EXCLUDED.holder_type,
                     holder_id = EXCLUDED.holder_id,
                     status = 'ACTIVE',
                     updated_at = NOW()
       RETURNING *;`,
      [instId, cardUid, holderType, holderId]
    );

    await query(
      `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
       VALUES (gen_random_uuid(), $1, $2, 'RFID_CARD_ASSIGNED', 'rfid', $3, $4, 'info', NOW());`,
      [
        actor.name || actor.email || 'Campus Staff',
        actor.email || 'staff@alphaeduhub.in',
        instId,
        `Bound RFID/NFC card ${cardUid} to ${holderType} ${holderCheck[0].full_name} (${holderCheck[0].code}).`,
      ]
    ).catch(() => {});

    return NextResponse.json({ success: true, card: rows[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to assign RFID card.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAdmissions: true,
    });
    if (!auth.ok) return auth.response;
    const { instId, actor } = auth;

    const url = new URL(request.url);
    const cardId = String(url.searchParams.get('id') || '').trim();
    if (!isValidUUID(cardId)) {
      return NextResponse.json({ success: false, error: 'Valid card id is required.' }, { status: 400 });
    }

    const updated = await query(
      `UPDATE institutional_rfid_cards
       SET status = 'REVOKED', updated_at = NOW()
       WHERE id = $1 AND institution_id = $2
       RETURNING card_uid, holder_type;`,
      [cardId, instId]
    );

    if (updated.length === 0) {
      return NextResponse.json({ success: false, error: 'Card not found.' }, { status: 404 });
    }

    await query(
      `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
       VALUES (gen_random_uuid(), $1, $2, 'RFID_CARD_REVOKED', 'rfid', $3, $4, 'warning', NOW());`,
      [
        actor.name || actor.email || 'Campus Staff',
        actor.email || 'staff@alphaeduhub.in',
        instId,
        `Revoked RFID/NFC card ${updated[0].card_uid} (${updated[0].holder_type}).`,
      ]
    ).catch(() => {});

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to revoke RFID card.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
