import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isRazorpayCheckoutEnabled } from '@/lib/security/feature-gates';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      institution_id,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      amount,
    } = body;

    const auth = await requireInstitutionTenant(request, institution_id);
    if (!auth.ok) return auth.response;
    const resolvedInstId = institution_id || auth.instId;

    if (!isRazorpayCheckoutEnabled()) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay billing verification is temporarily disabled pending sandbox verification.',
        },
        { status: 503 }
      );
    }

    if (!resolvedInstId) {
      return NextResponse.json(
        { success: false, error: 'Institution ID is required' },
        { status: 400 }
      );
    }

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured');
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required' },
        { status: 400 }
      );
    }

    // Constant-time HMAC-SHA256 verification
    const generatedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const genBuf = Buffer.from(generatedSignature, 'utf8');
    if (sigBuf.length !== genBuf.length || !crypto.timingSafeEqual(sigBuf, genBuf)) {
      return NextResponse.json(
        { success: false, error: 'Payment signature verification failed' },
        { status: 400 }
      );
    }

    // Prevent replay of an already verified Razorpay payment ID
    const existingPayment = await query(
      `SELECT invoice_number, amount FROM subscriptions_billing WHERE razorpay_payment_id = $1 LIMIT 1;`,
      [razorpay_payment_id]
    ).catch(fallbackOnOptionalError([]));

    if (existingPayment.length > 0) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        message: 'Payment already verified.',
        invoiceNumber: existingPayment[0].invoice_number,
        paymentId: razorpay_payment_id,
        amount: Number(existingPayment[0].amount || 0),
      });
    }

    // Get current institution record & compute authoritative server amount
    const instRows = await query(
      `SELECT 
        id, name, plan_id,
        (SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = institutions.id) as student_count,
        COALESCE(per_student_fee, 0)::numeric as per_student_fee,
        COALESCE(base_fee, 0)::numeric as base_fee,
        COALESCE(monthly_fee, 0)::numeric as monthly_fee
       FROM institutions WHERE id = $1 LIMIT 1;`,
      [resolvedInstId]
    );

    if (!instRows.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }

    const inst = instRows[0];
    const usageAmount =
      Number(inst.student_count || 0) * Number(inst.per_student_fee || 0) + Number(inst.base_fee || 0);
    const computedAmount = usageAmount > 0 ? usageAmount : Math.max(0, Number(inst.monthly_fee || 0));
    if (!Number.isFinite(computedAmount) || computedAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'No billable amount is configured for this institution.' },
        { status: 400 }
      );
    }

    // Verify order ownership & captured amount directly with Razorpay
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const [orderRes, paymentRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
      }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
        headers: { Authorization: `Basic ${authHeader}` },
      }),
    ]);

    const orderData = (await orderRes.json().catch(() => ({}))) as {
      amount?: number;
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
            'Failed to confirm billing payment with Razorpay.',
        },
        { status: 502 }
      );
    }

    if (String(orderData.notes?.institution_id || '') !== resolvedInstId) {
      return NextResponse.json(
        { success: false, error: 'Payment order does not belong to this institution.' },
        { status: 403 }
      );
    }

    if (
      paymentData.order_id !== razorpay_order_id ||
      !['captured', 'authorized'].includes(String(paymentData.status || '').toLowerCase())
    ) {
      return NextResponse.json(
        { success: false, error: 'Razorpay billing payment has not been captured yet.' },
        { status: 400 }
      );
    }

    const expectedPaise = Math.round(computedAmount * 100);
    const orderAmountPaise = Number(orderData.amount ?? 0);
    const paymentAmountPaise = Number(paymentData.amount ?? 0);
    if (
      !Number.isFinite(paymentAmountPaise) ||
      paymentAmountPaise <= 0 ||
      orderAmountPaise !== expectedPaise ||
      paymentAmountPaise !== orderAmountPaise
    ) {
      return NextResponse.json(
        { success: false, error: 'Verified Razorpay payment amount does not match invoice total.' },
        { status: 400 }
      );
    }

    const paidAmount = paymentAmountPaise / 100;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    // Update institution payment status: 'paid', extend due date by 30 days
    await query(
      `
      UPDATE institutions
      SET 
        payment_status = 'paid',
        last_paid_at = NOW(),
        last_paid_amount = $1,
        next_due_date = CURRENT_DATE + INTERVAL '30 days',
        updated_at = NOW()
      WHERE id = $2;
    `,
      [paidAmount, resolvedInstId]
    );

    // Record billing transaction
    // Insert billing receipt and platform activity concurrently
    await Promise.all([
      query(
        `
        INSERT INTO subscriptions_billing (
          institution_id, invoice_number, plan_id, amount, status,
          billing_date, due_date, paid_at, razorpay_order_id, razorpay_payment_id,
          razorpay_signature, student_count, per_student_fee
        ) VALUES ($1, $2, $3, $4, 'paid', NOW(), CURRENT_DATE + INTERVAL '30 days', NOW(), $5, $6, $7, $8, $9);
      `,
        [
          resolvedInstId,
          invoiceNumber,
          inst.plan_id || 'growth',
          paidAmount,
          razorpay_order_id || null,
          razorpay_payment_id || null,
          razorpay_signature || null,
          inst.student_count || 0,
          inst.per_student_fee || 0,
        ]
      ),
      query(
        `
        INSERT INTO platform_activities (type, title, description, color, institution_id)
        VALUES ($1, $2, $3, $4, $5);
      `,
        [
          'subscription_paid',
          'Institutional Subscription Paid',
          `${inst.name} successfully paid ₹${paidAmount.toLocaleString('en-IN')} via Razorpay Live Gateway (Ref: ${razorpay_payment_id || invoiceNumber})`,
          'green',
          resolvedInstId,
        ]
      ),
    ]);

    // Invalidate caches
    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache(`api_institution_data_${resolvedInstId}`);
    invalidateCache(`api_institution_billing_${resolvedInstId}`);
    invalidateCache(`api_inst_profile_public_${resolvedInstId}`);
    invalidateCache(`api_inst_profile_root_${resolvedInstId}`);
    invalidateCache('api_subscriptions_overview');
    invalidateCache('tenant_ctx_');

    return NextResponse.json({
      success: true,
      message: 'Payment confirmed and verified successfully.',
      invoiceNumber,
      paymentId: razorpay_payment_id,
      amount: paidAmount,
      nextDueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    });
  } catch (error: any) {
    console.error('Error verifying payment:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Payment verification failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
