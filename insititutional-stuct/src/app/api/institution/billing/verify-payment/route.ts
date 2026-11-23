import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';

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

    if (!institution_id) {
      return NextResponse.json(
        { success: false, error: 'Institution ID is required' },
        { status: 400 }
      );
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET || 'U6IMCNLBvX6Hh9G2PI1IqDkN';

    // Verify signature if order_id is present
    if (razorpay_order_id && razorpay_payment_id && razorpay_signature) {
      const generatedSignature = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (generatedSignature !== razorpay_signature) {
        return NextResponse.json(
          { success: false, error: 'Payment signature verification failed' },
          { status: 400 }
        );
      }
    }

    // Get current institution record
    const instRows = await query(
      `SELECT 
        id, name, plan_id,
        (SELECT COUNT(*)::int FROM institutional_students WHERE institution_id = institutions.id) as student_count,
        COALESCE(per_student_fee, 0)::numeric as per_student_fee
       FROM institutions WHERE id = $1 LIMIT 1;`,
      [institution_id]
    );

    if (!instRows.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }

    const inst = instRows[0];
    const paidAmount = amount !== undefined ? parseFloat(amount.toString()) : 0;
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
      [paidAmount, institution_id]
    );

    // Record billing transaction
    await query(
      `
      INSERT INTO subscriptions_billing (
        institution_id, invoice_number, plan_id, amount, status,
        billing_date, due_date, paid_at, razorpay_order_id, razorpay_payment_id,
        razorpay_signature, student_count, per_student_fee
      ) VALUES ($1, $2, $3, $4, 'paid', NOW(), CURRENT_DATE + INTERVAL '30 days', NOW(), $5, $6, $7, $8, $9);
    `,
      [
        institution_id,
        invoiceNumber,
        inst.plan_id || 'growth',
        paidAmount,
        razorpay_order_id || null,
        razorpay_payment_id || null,
        razorpay_signature || null,
        inst.student_count || 0,
        inst.per_student_fee || 0,
      ]
    );

    // Log platform activity
    await query(
      `
      INSERT INTO platform_activities (type, title, description, color, institution_id)
      VALUES ($1, $2, $3, $4, $5);
    `,
      [
        'subscription_paid',
        'Institutional Subscription Paid',
        `${inst.name} successfully paid ₹${paidAmount.toLocaleString('en-IN')} via Razorpay Live Gateway (Ref: ${razorpay_payment_id || invoiceNumber})`,
        'green',
        institution_id,
      ]
    );

    // Invalidate caches
    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache(`api_institution_data_${institution_id}`);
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
      { status: 500 }
    );
  }
}
