import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { nextInstitutionCounter } from '@/lib/db/counters';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export function hashSmartIdToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'smart_id',
    permission: 'smart_id:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const cards = await query(
      `SELECT c.id, c.student_id, c.card_number, c.token_prefix, c.status,
              c.issued_at, c.expires_at, c.revoked_at, c.revoked_reason,
              s.full_name, s.student_code, s.class_grade, s.section
       FROM student_id_cards c
       JOIN institutional_students s ON s.id = c.student_id
       WHERE c.institution_id = $1::uuid
       ORDER BY c.issued_at DESC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, cards }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load Smart ID cards' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'smart_id',
    permission: 'smart_id:create',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const studentId = String(body.student_id || '').trim();
    if (!isValidUUID(studentId)) {
      return NextResponse.json({ success: false, error: 'Valid student_id UUID required' }, { status: 400 });
    }

    const stuRows = await query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM institutional_students
       WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
      [studentId, auth.tenantId]
    );
    if (!stuRows.length) {
      return NextResponse.json({ success: false, error: 'Student not found in institution' }, { status: 404 });
    }

    // Generate cryptographically random opaque token (ZERO PII inside QR!)
    const rawToken = `aeid_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashSmartIdToken(rawToken);
    const tokenPrefix = rawToken.slice(0, 10);

    const { formatted: cardNumber } = await nextInstitutionCounter(auth.tenantId, 'smart_id', {
      prefix: `ID-${new Date().getFullYear()}-`,
    });

    // Deactivate any previous active card for this student
    await query(
      `UPDATE student_id_cards
       SET status = 'replaced', revoked_at = NOW(), revoked_reason = 'replaced_by_new_card'
       WHERE institution_id = $1::uuid AND student_id = $2::uuid AND status = 'active';`,
      [auth.tenantId, studentId]
    );

    const inserted = await query(
      `INSERT INTO student_id_cards
         (institution_id, student_id, card_number, token_hash, token_prefix, status, issued_by)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'active', $6)
       RETURNING id, card_number, token_prefix, status, issued_at;`,
      [auth.tenantId, studentId, cardNumber, tokenHash, tokenPrefix, auth.actor.userId]
    );

    await logInstitutionAudit({
      institutionId: auth.tenantId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'smart_id',
      action: 'SMART_ID_ISSUED',
      entity: 'student_id_cards',
      entityId: inserted[0]?.id,
      details: `Issued Smart ID ${cardNumber} for ${stuRows[0].full_name} (hash stored; zero PII in QR)`,
    });

    // Raw opaque token returned ONCE at issuance time for QR rendering/printing
    return NextResponse.json(
      { success: true, card: inserted[0], qrToken: rawToken },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to issue Smart ID card' }, { status: getHttpErrorStatus(error) });
  }
}
