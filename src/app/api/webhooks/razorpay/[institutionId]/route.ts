import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { recordInstitutionalPayment } from '@/services/fee-engine.service';
import { getInstitutionRazorpayWebhookSecret } from '@/lib/security/payment-secrets';
import { dispatchFeeConfirmationPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

/**
 * Per-Institution Razorpay Webhook Listener
 * Endpoint: POST /api/webhooks/razorpay/[institutionId]
 * Verifies HMAC-SHA256 strictly against the institution's encrypted webhook secret
 * and enforces strict tenant isolation between the URL parameter and payment notes.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ institutionId: string }> }
) {
  try {
    const { institutionId } = await params;
    if (!isValidUUID(institutionId)) {
      return NextResponse.json({ error: 'Invalid institution identifier.' }, { status: 400 });
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    const webhookSecret = await getInstitutionRazorpayWebhookSecret(institutionId);
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'Razorpay webhook secret is not configured or enabled for this institution.' },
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
      console.error(`[Razorpay Tenant Webhook] Invalid signature mismatch for tenant ${institutionId}`);
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;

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

      const noteInstitutionId = notes.institution_id || notes.tenantId || null;
      if (noteInstitutionId && String(noteInstitutionId) !== institutionId) {
        return NextResponse.json(
          { error: 'Tenant mismatch between webhook URL and payment notes.' },
          { status: 403 }
        );
      }

      const existingRows = await query<{ id: string }>(
        `SELECT id FROM public.institutional_fee_receipts WHERE institution_id = $1::uuid AND transaction_id = $2 LIMIT 1`,
        [institutionId, razorpayPaymentId]
      );
      if (existingRows.length > 0) {
        return NextResponse.json({ received: true, note: 'Already recorded' });
      }

      const studentId = notes.student_id || notes.studentId || null;
      const studentCode = String(notes.student_code || notes.studentCode || '').trim();

      if (studentId || studentCode) {
        const atomicResult = await recordInstitutionalPayment({
          tenantId: institutionId,
          studentId,
          studentCode,
          amount: amountInRupees,
          paymentMode: `Razorpay ${paymentEntity?.method || 'Gateway'}`,
          transactionId: razorpayPaymentId,
          title: String(notes.title || 'Online Fee Payment'),
          breakdown: { 'Online Fee Payment': amountInRupees },
        });

        await dispatchFeeConfirmationPush({
          institutionId,
          studentId: atomicResult?.receipt?.student_id || studentId,
          amountPaid: amountInRupees,
          receiptNumber: atomicResult?.receipt?.receipt_number,
        });
      }
    }

    return NextResponse.json({ received: true, status: 'processed' });
  } catch (err: unknown) {
    console.error('[Razorpay Tenant Webhook Error]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook processing failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
