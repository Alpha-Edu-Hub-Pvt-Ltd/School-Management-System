import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'student_web_portal',
    permission: 'student_web_portal:view',
    targetOwnerId: actor?.role === 'student' ? actor.userId : null,
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const studentId = auth.actor.userId;
    const [students, notices, activeLoans, idCards] = await Promise.all([
      query(
        `SELECT id, student_code, full_name, student_email, class_grade, section, roll_number,
                attendance_percentage, fee_status, COALESCE(fee_amount_due, 0) AS fee_amount_due,
                COALESCE(fee_amount_paid, 0) AS fee_amount_paid
         FROM institutional_students
         WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
        [studentId, auth.tenantId]
      ),
      query(
        `SELECT id, title, content, priority, category, created_at
         FROM institutional_notices
         WHERE institution_id = $1::uuid
           AND COALESCE(status, 'active') <> 'archived'
           AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'students', 'student')
         ORDER BY created_at DESC LIMIT 8;`,
        [auth.tenantId]
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM library_loans
         WHERE institution_id = $1::uuid AND borrower_id = $2::uuid AND status IN ('issued', 'overdue');`,
        [auth.tenantId, studentId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
      query(
        `SELECT id, card_number, status, token_prefix, issued_at
         FROM student_id_cards
         WHERE institution_id = $1::uuid AND student_id = $2::uuid AND status = 'active'
         ORDER BY issued_at DESC LIMIT 1;`,
        [auth.tenantId, studentId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json(
      {
        success: true,
        student: students[0] || null,
        notices,
        activeLibraryLoans: activeLoans[0]?.cnt || 0,
        activeIdCard: idCards[0] || null,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load student dashboard' }, { status: getHttpErrorStatus(error) });
  }
}
