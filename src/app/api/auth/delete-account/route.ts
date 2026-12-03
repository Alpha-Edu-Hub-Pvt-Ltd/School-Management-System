import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/mobile-api';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    const body = await request.json().catch(() => ({}));

    const rawEmail = String(body.email || auth?.email || '').trim().toLowerCase();
    const reason = String(body.reason || 'User requested account deletion').trim();

    if (!rawEmail || !rawEmail.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'A valid institutional email address is required.' },
        { status: 400 }
      );
    }

    const existingPending = await query(
      `SELECT id, requested_at, status
       FROM public.account_deletion_requests
       WHERE LOWER(email) = $1 AND status = 'PENDING'
       ORDER BY requested_at DESC
       LIMIT 1;`,
      [rawEmail]
    ).catch(fallbackOnOptionalError([]));

    if (existingPending.length > 0) {
      return NextResponse.json({
        success: true,
        requestId: existingPending[0].id,
        status: 'PENDING',
        message: 'A deletion request for this account is already queued and under review.',
      });
    }

    const inserted = await query(
      `INSERT INTO public.account_deletion_requests (
         institution_id, user_id, email, user_role, reason, status
       ) VALUES ($1::uuid, $2, $3, $4, $5, 'PENDING')
       RETURNING id, requested_at, status;`,
      [
        auth?.tenantId || null,
        auth?.userId || null,
        rawEmail,
        auth?.role || String(body.role || 'PORTAL_USER'),
        reason,
      ]
    );

    return NextResponse.json({
      success: true,
      requestId: inserted[0]?.id,
      status: 'PENDING',
      message:
        'Your account & personal data deletion request has been logged and will be processed by your institution administrator within 7 business days.',
    });
  } catch (err: unknown) {
    console.error('[DELETE ACCOUNT REQUEST ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to submit account deletion request right now.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
