import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isRazorpayCheckoutEnabled } from '@/lib/security/feature-gates';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { institution_id } = body;

    const auth = await requireInstitutionTenant(request, institution_id);
    if (!auth.ok) return auth.response;
    const instId = auth.instId;

    if (!isRazorpayCheckoutEnabled()) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay billing checkout is temporarily disabled pending sandbox verification.',
        },
        { status: 503 }
      );
    }

    if (!instId) {
      return NextResponse.json(
        { success: false, error: 'Institution ID is required' },
        { status: 400 }
      );
    }

    // Fetch institution details & student count
    const instRows = await query(
      `SELECT 
        i.id, i.name, i.contact_email, i.contact_phone, i.plan_id,
        (SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = i.id) as student_count,
        (SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = i.id) as staff_count,
        COALESCE(i.per_student_fee, 0)::numeric as per_student_fee,
        COALESCE(i.base_fee, 0)::numeric as base_fee,
        COALESCE(i.monthly_fee, 0)::numeric as monthly_fee
       FROM institutions i 
       WHERE i.id = $1 LIMIT 1;`,
      [instId]
    );

    if (!instRows.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }

    const inst = instRows[0];
    const studentCount = parseInt(inst.student_count?.toString() || '0', 10);
    const perStudentFee = parseFloat(inst.per_student_fee?.toString() || '0');
    const baseFee = parseFloat(inst.base_fee?.toString() || '0');
    const monthlyFee = parseFloat(inst.monthly_fee?.toString() || '0');

    // Compute per-student usage pricing first; fall back to flat plan monthly_fee if usage rate is 0
    const usageAmount = studentCount * perStudentFee + baseFee;
    const calculatedAmount = usageAmount > 0 ? usageAmount : Math.max(0, monthlyFee);

    // If 0, no amount is due
    if (calculatedAmount <= 0) {
      return NextResponse.json({
        success: true,
        zeroAmount: true,
        amount: 0,
        currency: 'INR',
        message: 'No charges are currently configured for this institution (Amount is ₹0).',
        institution: {
          id: inst.id,
          name: inst.name,
          studentCount,
          staffCount: parseInt(inst.staff_count?.toString() || '0', 10),
          perStudentFee,
          baseFee,
        },
      });
    }

    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!keyId) {
      throw new Error('RAZORPAY_KEY_ID is not configured');
    }
    if (!keySecret) {
      throw new Error('RAZORPAY_KEY_SECRET is not configured');
    }

    const receipt = `ORD-${Date.now().toString().slice(-8)}`;
    const amountInPaise = Math.round(calculatedAmount * 100);

    // Call Razorpay Orders API directly via fetch (bulletproof, works in Edge & Node runtimes)
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt,
        notes: {
          institution_id: inst.id,
          institution_name: inst.name,
          student_count: studentCount.toString(),
          per_student_fee: perStudentFee.toString(),
        },
      }),
    });

    if (!rzpResponse.ok) {
      const errData = await rzpResponse.json().catch(() => ({}));
      console.error('Razorpay Order creation error:', errData);
      return NextResponse.json(
        { success: false, error: errData.error?.description || 'Razorpay order creation failed' },
        { status: rzpResponse.status >= 400 && rzpResponse.status < 500 ? 400 : 502 }
      );
    }

    const orderData = await rzpResponse.json();

    return NextResponse.json({
      success: true,
      zeroAmount: false,
      orderId: orderData.id,
      amount: calculatedAmount,
      currency: 'INR',
      keyId,
      institution: {
        id: inst.id,
        name: inst.name,
        contact_email: inst.contact_email,
        contact_phone: inst.contact_phone,
        studentCount,
        staffCount: parseInt(inst.staff_count?.toString() || '0', 10),
        perStudentFee,
        baseFee,
      },
    });
  } catch (error: any) {
    console.error('Error in create-order route:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Internal server error' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
