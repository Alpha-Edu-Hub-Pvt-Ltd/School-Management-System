import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { recordInstitutionalPayment } from '@/services/fee-engine.service';
import { authenticateRequest } from '@/lib/mobile-api';
import { getInstitutionRazorpayCredentials } from '@/lib/security/payment-secrets';
import { dispatchFeeConfirmationPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to verify payment.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid payment details.' }, { status: 400 });
    }
    if (auth.role !== 'STUDENT' || !auth.tenantId ||
        (body.studentId && body.studentId !== auth.userId) ||
        (body.institutionId && body.institutionId !== auth.tenantId)) {
      return NextResponse.json({ success: false, error: 'Payment account is outside your session.' }, { status: 403 });
    }
    if (process.env.ENABLE_RAZORPAY_CHECKOUT === 'false') {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay fee verification is temporarily disabled.',
        },
        { status: 503 }
      );
    }
    const paymentLinkId = String(body.paymentLinkId || '').trim();
    const studentCode = String(body.studentCode || '').trim();
    const studentId = auth.userId;
    const institutionId = auth.tenantId;
    const title = String(body.title || 'Academic Fee Payment').trim();

    if (!paymentLinkId || !studentCode) {
      return NextResponse.json(
        { success: false, error: 'paymentLinkId and studentCode are required.' },
        { status: 400 }
      );
    }

    const creds = await getInstitutionRazorpayCredentials(institutionId);
    if (!creds) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay fee checkout is not enabled for this campus yet.',
        },
        { status: 503 }
      );
    }
    const { keyId, keySecret } = creds;

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/payment_links/${encodeURIComponent(paymentLinkId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Basic ${authHeader}` },
      }
    );

    const data = (await rzpRes.json().catch(() => ({}))) as {
      status?: string;
      amount_paid?: number;
      payments?: { payment_id?: string; status?: string }[];
      notes?: { student_id?: string; institution_id?: string };
      error?: { description?: string };
    };

    if (!rzpRes.ok) {
      return NextResponse.json(
        { success: false, error: data?.error?.description || 'Failed to verify Razorpay payment.' },
        { status: 502 }
      );
    }

    if (data.notes?.student_id !== studentId || data.notes?.institution_id !== institutionId) {
      return NextResponse.json({ success: false, error: 'Payment link is outside your session.' }, { status: 403 });
    }

    const isPaid = data.status === 'paid';
    const paymentId = data.payments?.find((payment) => payment.status === 'captured')?.payment_id;
    const amountPaidInRupees = Number(data.amount_paid ?? 0) / 100;

    if (!isPaid) {
      return NextResponse.json({
        success: true,
        isPaid: false,
        status: data?.status || 'created',
        paymentId,
        amountPaidInRupees,
      });
    }

    if (!paymentId || !Number.isFinite(amountPaidInRupees) || amountPaidInRupees <= 0) {
      return NextResponse.json({ success: false, error: 'No confirmed capture found for this payment link.' }, { status: 502 });
    }
    const atomicResult = await recordInstitutionalPayment({
      tenantId: institutionId, studentId, studentCode, amount: amountPaidInRupees,
      paymentMode: 'Razorpay Gateway', transactionId: paymentId, title,
      breakdown: { 'Institutional Fee Payment': amountPaidInRupees },
    });

    await dispatchFeeConfirmationPush({
      institutionId,
      studentId: atomicResult?.receipt?.student_id || studentId,
      amountPaid: amountPaidInRupees,
      receiptNumber: atomicResult?.receipt?.receipt_number,
    });

    return NextResponse.json({
      success: true,
      isPaid: true,
      status: data?.status || 'paid',
      paymentId,
      amountPaidInRupees,
      receipt: atomicResult.receipt ?? null,
      fee_amount_paid: Number(atomicResult.fee_amount_paid ?? amountPaidInRupees),
      fee_amount_due: Number(atomicResult.fee_amount_due ?? 0),
      fee_status: atomicResult.fee_status || 'paid',
    });
  } catch (err: unknown) {
    console.error('[RAZORPAY VERIFY ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to verify and record payment.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
