import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'smart_id',
    permission: 'smart_id:view',
    targetOwnerId: actor?.role === 'student' ? actor.userId : null,
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const [studentRows, cardRows] = await Promise.all([
      query(
        `SELECT s.id, s.full_name, s.student_code, s.class_grade, s.section, s.roll_number,
                s.blood_group, i.name AS institution_name, i.primary_color, i.logo_url
         FROM institutional_students s
         JOIN institutions i ON i.id = s.institution_id
         WHERE s.id = $1::uuid AND s.institution_id = $2::uuid AND s.deleted_at IS NULL
         LIMIT 1;`,
        [auth.actor.userId, auth.tenantId]
      ),
      query(
        `SELECT id, card_number, token_prefix, status, issued_at, expires_at
         FROM student_id_cards
         WHERE institution_id = $1::uuid AND student_id = $2::uuid AND status = 'active'
         ORDER BY issued_at DESC LIMIT 1;`,
        [auth.tenantId, auth.actor.userId]
      ),
    ]);

    return NextResponse.json(
      {
        success: true,
        student: studentRows[0] || null,
        card: cardRows[0] || null,
        note: 'QR contains only an opaque revocable identifier — never personal data.',
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load digital ID card' }, { status: getHttpErrorStatus(error) });
  }
}
