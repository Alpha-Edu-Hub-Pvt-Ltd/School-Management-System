import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { authenticateRequest, getServerRazorpayCredentials } from '@/lib/mobile-api';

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

    const body = await request.json().catch(() => ({}));
    const paymentLinkId = String(body.paymentLinkId || '').trim();
    const studentCode = String(body.studentCode || '').trim();
    const studentId = String(body.studentId || auth.userId || '').trim() || null;
    const institutionId = String(body.institutionId || auth.tenantId || '').trim() || null;
    const title = String(body.title || 'Academic Fee Payment').trim();

    if (!paymentLinkId || !studentCode) {
      return NextResponse.json(
        { success: false, error: 'paymentLinkId and studentCode are required.' },
        { status: 400 }
      );
    }

    const { keyId, keySecret } = await getServerRazorpayCredentials();
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { success: false, error: 'Razorpay payment gateway is not configured on the server.' },
        { status: 503 }
      );
    }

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
      error?: { description?: string };
    };

    if (!rzpRes.ok) {
      return NextResponse.json(
        { success: false, error: data?.error?.description || 'Failed to verify Razorpay payment.' },
        { status: 502 }
      );
    }

    const isPaid = data?.status === 'paid' || (data?.amount_paid ?? 0) > 0;
    const capturedPayment = data?.payments?.find((p) => p.payment_id) ?? data?.payments?.[0];
    const paymentId = capturedPayment?.payment_id || paymentLinkId;
    const amountPaidInRupees = data?.amount_paid ? data.amount_paid / 100 : undefined;

    if (!isPaid) {
      return NextResponse.json({
        success: true,
        isPaid: false,
        status: data?.status || 'created',
        paymentId,
        amountPaidInRupees,
      });
    }

    // Idempotency: return existing receipt if this paymentId was already recorded
    const existingRows = await query(
      `SELECT * FROM public.institutional_fee_receipts WHERE transaction_id = $1 LIMIT 1;`,
      [paymentId]
    ).catch(fallbackOnOptionalError([]));

    if (existingRows.length > 0) {
      const stuRows = await query(
        `SELECT fee_amount_paid, fee_amount_due, fee_status FROM public.institutional_students WHERE student_code = $1 LIMIT 1;`,
        [studentCode]
      ).catch(fallbackOnOptionalError([]));
      return NextResponse.json({
        success: true,
        isPaid: true,
        status: data?.status || 'paid',
        paymentId,
        amountPaidInRupees: amountPaidInRupees ?? Number(existingRows[0].amount_paid || 0),
        receipt: existingRows[0],
        fee_amount_paid: Number(stuRows?.[0]?.fee_amount_paid || 0),
        fee_amount_due: Number(stuRows?.[0]?.fee_amount_due || 0),
        fee_status: stuRows?.[0]?.fee_status || 'paid',
      });
    }

    const paidAmount = Number(amountPaidInRupees ?? body.amountInRupees ?? 0);
    const rpcRows = await query(
      `SELECT public.record_fee_payment_atomic($1::uuid, $2::uuid, $3::text, $4::numeric, $5::text, $6::text, $7::text, $8::text, $9::jsonb) AS res;`,
      [
        institutionId,
        studentId,
        studentCode,
        paidAmount,
        'Razorpay Gateway',
        paymentId,
        title,
        '2026-2027',
        JSON.stringify({ 'Institutional Fee Payment': paidAmount }),
      ]
    );

    const atomicResult = (rpcRows?.[0]?.res || {}) as {
      receipt?: Record<string, unknown>;
      fee_amount_paid?: number;
      fee_amount_due?: number;
      fee_status?: string;
    };

    return NextResponse.json({
      success: true,
      isPaid: true,
      status: data?.status || 'paid',
      paymentId,
      amountPaidInRupees: paidAmount,
      receipt: atomicResult.receipt ?? null,
      fee_amount_paid: Number(atomicResult.fee_amount_paid ?? paidAmount),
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
