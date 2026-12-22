import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Sign in to submit an account deletion request.' },
        { status: 401 }
      );
    }

    const rl = await rateLimit({
      prefix: 'rl:account-deletion',
      key: `${auth.userId}:${extractClientIp(request)}`,
      maxRequests: 2,
      windowSeconds: 24 * 60 * 60,
      failClosed: process.env.REDIS_FAIL_CLOSED === 'true',
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: 'A deletion request has already been submitted recently.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const authenticatedEmail = String(auth.email || '').trim().toLowerCase();
    const requestedEmail = String(body.email || authenticatedEmail).trim().toLowerCase();

    if (!isValidUUID(auth.userId)) {
      return NextResponse.json(
        { success: false, error: 'This account cannot be linked to a deletion request. Contact support.' },
        { status: 400 }
      );
    }

    if (!authenticatedEmail || requestedEmail !== authenticatedEmail) {
      return NextResponse.json(
        { success: false, error: 'The request must be submitted for the signed-in account.' },
        { status: 403 }
      );
    }

    const reason = String(body.reason || 'User requested account deletion').trim().slice(0, 1000);

    const existingPending = await query(
      `SELECT id, requested_at, status
       FROM public.account_deletion_requests
       WHERE user_id = $1 AND LOWER(email) = $2 AND status = 'PENDING'
       ORDER BY requested_at DESC
       LIMIT 1;`,
      [auth.userId, authenticatedEmail]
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
      [auth.tenantId || null, auth.userId, authenticatedEmail, auth.role, reason]
    );

    return NextResponse.json({
      success: true,
      requestId: inserted[0]?.id,
      status: 'PENDING',
      message: 'Your account deletion request has been submitted for administrator review.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[DELETE ACCOUNT REQUEST ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to submit account deletion request right now.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
