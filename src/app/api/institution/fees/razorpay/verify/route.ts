import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { getInstitutionRazorpayCredentials } from '@/lib/security/payment-secrets';
import { FeePaymentError, recordInstitutionalPayment } from '@/services/fee-engine.service';
import { dispatchFeeConfirmationPush } from '@/lib/pushNotifications';
import { isRazorpayCheckoutEnabled } from '@/lib/security/feature-gates';
import { requireInstitutionFeature } from '@/lib/auth/features';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (!isRazorpayCheckoutEnabled()) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay verification is temporarily disabled.',
        },
        { status: 503 }
      );
    }

    const featureBlocked = await requireInstitutionFeature(instId, 'online_fees', 'Online fee payments');
    if (featureBlocked) return featureBlocked;

    const body = await request.json().catch(() => null);
    const studentId = String(body?.student_id || '').trim();
    const razorpayOrderId = String(body?.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(body?.razorpay_payment_id || '').trim();
    const razorpaySignature = String(body?.razorpay_signature || '').trim();
    const receiptEmail = String(body?.receipt_email || '').trim();
    const titleInput = String(body?.title || '').trim();
    const termInput = String(body?.term || '').trim();

    if (!studentId || !isValidUUID(studentId)) {
      return NextResponse.json({ success: false, error: 'Valid student_id is required.' }, { status: 400 });
    }
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { success: false, error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.' },
        { status: 400 }
      );
    }

    const creds = await getInstitutionRazorpayCredentials(instId);
    if (!creds) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay checkout is not enabled for this institution.',
        },
        { status: 503 }
      );
    }

    const expectedSig = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpaySignature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return NextResponse.json(
        { success: false, error: 'Razorpay payment signature verification failed.' },
        { status: 400 }
      );
    }

    const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const [orderRes, paymentRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
      }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
      }),
    ]);

    const orderData = (await orderRes.json().catch(() => ({}))) as {
      amount?: number;
      amount_paid?: number;
      notes?: Record<string, string>;
      error?: { description?: string };
    };
    const paymentData = (await paymentRes.json().catch(() => ({}))) as {
      order_id?: string;
      status?: string;
      amount?: number;
      error?: { description?: string };
    };

    if (!orderRes.ok || !paymentRes.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            paymentData?.error?.description ||
            orderData?.error?.description ||
            'Failed to confirm payment with Razorpay.',
        },
        { status: 502 }
      );
    }

    if (
      orderData.notes?.institution_id !== instId ||
      orderData.notes?.student_id !== studentId
    ) {
      return NextResponse.json(
        { success: false, error: 'Payment order does not belong to this institution or student.' },
        { status: 403 }
      );
    }

    if (
      paymentData.order_id !== razorpayOrderId ||
      !['captured', 'authorized'].includes(String(paymentData.status || '').toLowerCase())
    ) {
      return NextResponse.json(
        { success: false, error: 'Razorpay payment has not been captured yet.' },
        { status: 400 }
      );
    }

    const paidAmountRupees = Number(paymentData.amount ?? orderData.amount_paid ?? orderData.amount ?? 0) / 100;
    if (!Number.isFinite(paidAmountRupees) || paidAmountRupees <= 0) {
      return NextResponse.json({ success: false, error: 'Invalid captured payment amount.' }, { status: 400 });
    }

    const effectiveTitle = titleInput || orderData.notes?.title || 'Fee Payment';
    const effectiveTerm = termInput || orderData.notes?.term || '';
    const effectiveEmail = receiptEmail || orderData.notes?.receipt_email || '';

    const atomicResult = await recordInstitutionalPayment({
      tenantId: instId,
      studentId,
      amount: paidAmountRupees,
      paymentMode: 'Razorpay Online',
      transactionId: razorpayPaymentId,
      title: effectiveTitle,
      term: effectiveTerm || null,
      breakdown: { [effectiveTitle]: paidAmountRupees },
      remarks: effectiveEmail ? `Receipt sent to ${effectiveEmail}` : 'Office online payment',
    });

    await dispatchFeeConfirmationPush({
      institutionId: instId,
      studentId: atomicResult?.receipt?.student_id || studentId,
      amountPaid: paidAmountRupees,
      receiptNumber: atomicResult?.receipt?.receipt_number,
    });

    invalidateCache(`api_institution_students_${instId}`);
    invalidateCache(`api_institution_classes_${instId}`);
    invalidateCache(`api_institution_classes_telemetry_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_institution_fees_${instId}`);
    invalidateCache(`api_institution_analysis_${instId}`);
    invalidateCache(`api_institution_activity_logs_${instId}`);
    invalidateCache(`api_mobile_student_fees_${instId}`);

    return NextResponse.json({
      success: true,
      receipt: atomicResult.receipt ?? null,
      studentBalance: {
        fee_amount_paid: Number(atomicResult.fee_amount_paid ?? paidAmountRupees),
        fee_amount_due: Number(atomicResult.fee_amount_due ?? 0),
        fee_status: atomicResult.fee_status || 'paid',
      },
    });
  } catch (error: unknown) {
    if (error instanceof FeePaymentError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { success: false, error: 'Unable to verify and record fee payment.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
