import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { institution_id } = body;

    let instId = institution_id;
    if (!instId) {
      const tenant = await resolveTenant(request);
      instId = tenant.id;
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
        (SELECT COUNT(*)::int FROM institutional_students WHERE institution_id = i.id) as student_count,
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

    // Total calculated amount = (studentCount * perStudentFee) + baseFee
    // If perStudentFee is 0 and baseFee is 0, check if monthly_fee is set, else consider 0
    let calculatedAmount = studentCount * perStudentFee + baseFee;
    if (calculatedAmount <= 0 && parseFloat(inst.monthly_fee?.toString() || '0') > 0) {
      calculatedAmount = parseFloat(inst.monthly_fee.toString());
    }

    // If still 0, user said: "if no amount is set by the institions then consider the set amount 0"
    if (calculatedAmount <= 0) {
      return NextResponse.json({
        success: true,
        zeroAmount: true,
        amount: 0,
        currency: 'INR',
        message: 'No charge has been configured for this institution.',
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

    const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || 'rzp_live_U3h7UzBtC9UyMY';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || 'U6IMCNLBvX6Hh9G2PI1IqDkN';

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
      const errData = await rzpResponse.json();
      console.error('Razorpay Order creation error:', errData);
      return NextResponse.json(
        { success: false, error: errData.error?.description || 'Razorpay order creation failed' },
        { status: 500 }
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
      { status: 500 }
    );
  }
}
