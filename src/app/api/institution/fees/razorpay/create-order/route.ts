import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getInstitutionRazorpayCredentials } from '@/lib/security/payment-secrets';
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
          error: 'Online Razorpay fee checkout is temporarily disabled.',
        },
        { status: 503 }
      );
    }

    const featureBlocked = await requireInstitutionFeature(instId, 'online_fees', 'Online fee payments');
    if (featureBlocked) return featureBlocked;

    const body = await request.json().catch(() => null);
    const studentId = String(body?.student_id || '').trim();
    const amountInRupees = Number(body?.amountInRupees);
    const amountPaise = Math.round(amountInRupees * 100);
    const receiptEmail = String(body?.receipt_email || '').trim();
    const mobileNumber = String(body?.mobile_number || '').replace(/[^\d+]/g, '');
    const title = String(body?.title || '').trim();
    const term = String(body?.term || '').trim();

    if (!studentId || !isValidUUID(studentId)) {
      return NextResponse.json({ success: false, error: 'Valid student_id is required.' }, { status: 400 });
    }
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
      return NextResponse.json(
        { success: false, error: 'Minimum payable amount via Razorpay is ₹1.' },
        { status: 400 }
      );
    }

    const students = await query(
      `SELECT s.id, s.student_code, s.full_name, s.class_grade, s.section,
              COALESCE(NULLIF(TRIM(i.app_display_name), ''), i.name) AS institution_name
       FROM institutional_students s
       JOIN institutions i ON i.id = s.institution_id
       WHERE s.id = $1 AND s.institution_id = $2 AND COALESCE(s.status, 'active') = 'active'
       LIMIT 1;`,
      [studentId, instId]
    ).catch(fallbackOnOptionalError([]));

    if (students.length === 0) {
      return NextResponse.json({ success: false, error: 'Student not found in this institution.' }, { status: 404 });
    }

    const creds = await getInstitutionRazorpayCredentials(instId);
    if (!creds) {
      return NextResponse.json(
        {
          success: false,
          code: 'RAZORPAY_CHECKOUT_DISABLED',
          error: 'Online Razorpay checkout is not configured or enabled for this institution yet. Ask Super Admin to enable it under Institution 360 Profile → Payment Gateway.',
        },
        { status: 503 }
      );
    }

    const student = students[0];
    const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `off_${student.id.slice(0, 8)}_${Date.now().toString(36)}`,
        notes: {
          institution_id: instId,
          student_id: student.id,
          student_code: student.student_code || '',
          receipt_email: receiptEmail,
          mobile_number: mobileNumber,
          title: title || 'Fee Payment',
          term,
          channel: 'office_counter',
        },
      }),
    });

    const orderData = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!rzpRes.ok || !orderData?.id) {
      return NextResponse.json(
        {
          success: false,
          error: orderData?.error?.description || 'Failed to initialize Razorpay order.',
        },
        { status: rzpRes.status >= 400 && rzpRes.status < 500 ? 400 : 502 }
      );
    }

    return NextResponse.json({
      success: true,
      orderId: orderData.id,
      keyId: creds.keyId,
      amount: amountInRupees,
      amountPaise,
      currency: orderData.currency || 'INR',
      institutionName: student.institution_name || '',
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: 'Failed to create Razorpay order.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
