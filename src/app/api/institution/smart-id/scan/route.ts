import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim()).digest('hex');
}

/**
 * Role-scoped zero-PII Smart ID QR scanner endpoint.
 * - Rejects unknown tokens (404), revoked/lost/replaced cards (410), and cross-tenant cards (403).
 * - Logs ONLY SHA-256 token hash in id_card_scan_logs.
 * - Returns strictly role-scoped DTO (never leaks fees to teachers or grades to receptionists).
 */
export async function POST(request: Request) {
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
    const body = await request.json().catch(() => ({}));
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    const purpose = String(body.purpose || 'identity_verify').trim();
    if (!rawToken || rawToken.length < 8) {
      return NextResponse.json({ success: false, error: 'Valid opaque Smart ID token required' }, { status: 400 });
    }

    const tokenHash = hashToken(rawToken);
    const cards = await query<{
      id: string;
      institution_id: string;
      student_id: string;
      card_number: string;
      status: string;
      full_name: string;
      student_code: string;
      class_grade: string;
      section: string;
      roll_number: string | null;
      attendance_percentage: number | null;
      fee_amount_due: number | string | null;
      fee_amount_paid: number | string | null;
      fee_status: string | null;
    }>(
      `SELECT c.id, c.institution_id, c.student_id, c.card_number, c.status,
              s.full_name, s.student_code, s.class_grade, s.section, s.roll_number,
              s.attendance_percentage, s.fee_amount_due, s.fee_amount_paid, s.fee_status
       FROM student_id_cards c
       JOIN institutional_students s ON s.id = c.student_id AND s.deleted_at IS NULL
       WHERE c.token_hash = $1
       LIMIT 1;`,
      [tokenHash]
    );

    const logScan = (outcome: string, cardId: string | null, studentId: string | null) =>
      query(
        `INSERT INTO id_card_scan_logs
           (institution_id, card_id, student_id, token_hash, scanner_user_id, scanner_role, scan_purpose, outcome)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8);`,
        [auth.tenantId, cardId, studentId, tokenHash, auth.actor.userId, auth.actor.role, purpose, outcome]
      ).catch(fallbackOnOptionalError(undefined));

    if (!cards.length) {
      await logScan('not_found', null, null);
      return NextResponse.json({ success: false, error: 'Smart ID card not recognized.' }, { status: 404 });
    }
    const card = cards[0];

    if (card.institution_id !== auth.tenantId && !auth.actor.isSuperAdmin) {
      await logScan('denied_wrong_tenant', card.id, card.student_id);
      return NextResponse.json({ success: false, error: 'Forbidden: Card belongs to another institution.' }, { status: 403 });
    }
    if (card.status !== 'active') {
      await logScan('denied_revoked', card.id, card.student_id);
      return NextResponse.json({ success: false, error: `Smart ID card is ${card.status}.` }, { status: 410 });
    }

    await logScan('allowed', card.id, card.student_id);

    const roleSlugs = new Set(auth.context.roleSlugs.map((s) => s.toLowerCase()));
    const isAdmin = auth.actor.isSuperAdmin || auth.actor.isInstitutionAdmin;

    const responsePayload: Record<string, unknown> = {
      success: true,
      card: { id: card.id, card_number: card.card_number, status: card.status },
      student: {
        id: card.student_id,
        full_name: card.full_name,
        student_code: card.student_code,
        class_grade: card.class_grade,
        section: card.section,
        roll_number: card.roll_number,
      },
      authorizedActions: ['identity_verify'],
    };

    if (isAdmin || roleSlugs.has('teacher') || roleSlugs.has('attendance_clerk')) {
      responsePayload.academicSummary = { attendance_percentage: card.attendance_percentage };
      (responsePayload.authorizedActions as string[]).push('mark_attendance');
    }

    if (isAdmin || roleSlugs.has('accountant')) {
      responsePayload.feeSummary = {
        due: Number(card.fee_amount_due || 0),
        paid: Number(card.fee_amount_paid || 0),
        status: card.fee_status || 'pending',
      };
      (responsePayload.authorizedActions as string[]).push('collect_fee');
    }

    if (isAdmin || roleSlugs.has('librarian')) {
      const loanCount = await query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM library_loans
         WHERE institution_id = $1::uuid AND borrower_id = $2::uuid AND status IN ('issued', 'overdue');`,
        [auth.tenantId, card.student_id]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }]));
      responsePayload.librarySummary = { activeLoans: loanCount[0]?.cnt || 0 };
      (responsePayload.authorizedActions as string[]).push('issue_return_book');
    }

    return NextResponse.json(responsePayload, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Smart ID scan failed' }, { status: getHttpErrorStatus(error) });
  }
}
