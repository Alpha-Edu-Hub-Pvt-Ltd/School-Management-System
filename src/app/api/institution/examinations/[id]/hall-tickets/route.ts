import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'examinations',
    permission: 'examinations:print',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid examination UUID required' }, { status: 400 });
  }

  try {
    const [examRows, seating] = await Promise.all([
      query(
        `SELECT id, title, academic_year, start_date, end_date, status
         FROM institutional_examinations
         WHERE id = $1::uuid AND institution_id = $2::uuid LIMIT 1;`,
        [id, auth.tenantId]
      ),
      query(
        `SELECT es.id, es.student_id, es.seat_number, es.room_id,
                s.full_name, s.student_code, s.class_grade, s.section, s.roll_number,
                r.room_name, r.room_code,
                c.card_number, c.token_prefix
         FROM institutional_exam_seating es
         JOIN institutional_students s ON s.id = es.student_id AND s.deleted_at IS NULL
         LEFT JOIN institutional_exam_rooms r ON r.id = es.room_id
         LEFT JOIN student_id_cards c ON c.student_id = s.id AND c.institution_id = $2::uuid AND c.status = 'active'
         WHERE es.exam_id = $1::uuid AND es.institution_id = $2::uuid
         ORDER BY s.class_grade ASC, s.section ASC, es.seat_number ASC;`,
        [id, auth.tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    if (!examRows.length) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        examination: examRows[0],
        hallTickets: seating,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to generate hall tickets' }, { status: getHttpErrorStatus(error) });
  }
}
