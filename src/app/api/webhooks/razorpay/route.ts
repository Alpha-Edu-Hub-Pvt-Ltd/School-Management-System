import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, getHttpErrorStatus } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Razorpay Webhook Listener
 * Endpoint: POST /api/webhooks/razorpay
 * Verifies webhook signatures using HMAC-SHA256 and reconciles captured fee payments against PostgreSQL.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'Razorpay webhook secret is not configured.' },
        { status: 503 }
      );
    }

    if (!signature) {
      return NextResponse.json({ error: 'Missing webhook signature' }, { status: 401 });
    }

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      console.error('[Razorpay Webhook] Invalid signature mismatch');
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;
    console.log(`[Razorpay Webhook] Received event: ${event}`);

    if (event === 'payment.captured' || event === 'order.paid') {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderEntity = payload.payload?.order?.entity;

      const razorpayPaymentId = paymentEntity?.id;
      const amountInPaise = paymentEntity?.amount || orderEntity?.amount;
      const amountInRupees = amountInPaise ? Number(amountInPaise) / 100 : 0;
      const notes = paymentEntity?.notes || orderEntity?.notes || {};

      if (!razorpayPaymentId) {
        return NextResponse.json({ received: true, note: 'No payment id in payload' });
      }

      const existingRows = await query<{ id: string }>(
        `SELECT id FROM public.institutional_fee_receipts WHERE transaction_id = $1 LIMIT 1`,
        [razorpayPaymentId]
      );
      if (existingRows.length > 0) {
        return NextResponse.json({ received: true, note: 'Already recorded' });
      }

      const institutionId = notes.institution_id || notes.tenantId || null;
      const studentId = notes.student_id || notes.studentId || null;
      const studentCode = String(notes.student_code || notes.studentCode || '').trim();

      if (institutionId && (studentId || studentCode)) {
        await query(
          `SELECT public.record_fee_payment_atomic($1::uuid, $2::uuid, $3::text, $4::numeric, $5::text, $6::text, $7::text, $8::text, $9::jsonb) AS res;`,
          [
            institutionId,
            studentId,
            studentCode || null,
            amountInRupees,
            `Razorpay ${paymentEntity?.method || 'Gateway'}`,
            razorpayPaymentId,
            String(notes.title || 'Webhook Settlement'),
            '2026-2027',
            JSON.stringify({ 'Webhook Settlement': amountInRupees }),
          ]
        );
      }
    }

    return NextResponse.json({ received: true, status: 'processed' });
  } catch (err: any) {
    console.error('[Razorpay Webhook Handler Error]', err);
    return NextResponse.json(
      { error: err?.message || 'Webhook processing failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
