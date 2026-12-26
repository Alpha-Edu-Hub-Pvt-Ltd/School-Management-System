import { NextResponse } from 'next/server';
import { fallbackOnOptionalError, getHttpErrorStatus, query } from '@/lib/db';
import { authenticateRequest } from '@/lib/mobile-api';
import { requireInstitutionFeature } from '@/lib/auth/features';
import { getInstitutionRazorpayCredentials } from '@/lib/security/payment-secrets';
import { isRazorpayCheckoutEnabled } from '@/lib/security/feature-gates';

export const dynamic = 'force-dynamic';

/**
 * POST /api/student/fees/razorpay/create-order
 * Creates a Razorpay Order for in-app Standard Checkout using the student's institution keys.
 * Only the public `keyId` and `orderId` are returned to the client; `keySecret` never leaves the server.
 */
export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to initiate payment.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid payment details.' }, { status: 400 });
    }
    if (
      auth.role !== 'STUDENT' ||
      !auth.tenantId ||
      (body.studentId && body.studentId !== auth.userId) ||
      (body.institutionId && body.institutionId !== auth.tenantId)
    ) {
      return NextResponse.json(
        { success: false, error: 'Payment account is outside your session.' },
        { status: 403 }
      );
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

    const featureBlocked = await requireInstitutionFeature(
      auth.tenantId,
      'online_fees',
      'Online fee payment'
    );
    if (featureBlocked) return featureBlocked;

    const amountInRupees = Number(body.amountInRupees);
    const amountPaise = Math.round(amountInRupees * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
      return NextResponse.json(
        { success: false, error: 'Minimum payable amount via Razorpay is ₹1.' },
        { status: 400 }
      );
    }

    const creds = await getInstitutionRazorpayCredentials(auth.tenantId);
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

    const studentCode = String(body.studentCode || '').trim();
    const classGrade = String(body.classGrade || '').trim();

    const instRows = await query<{ app_display_name: string | null; name: string | null }>(
      `SELECT app_display_name, name FROM institutions WHERE id = $1 LIMIT 1;`,
      [auth.tenantId]
    ).catch (fallbackOnOptionalError([]));
    const schoolName =
      instRows[0]?.app_display_name || instRows[0]?.name || 'School Fee Desk';

    const receiptRef = `fee_${auth.userId.slice(0, 8)}_${Date.now()}`.slice(0, 40);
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
        receipt: receiptRef,
        notes: {
          student_id: auth.userId,
          student_code: studentCode,
          class_grade: classGrade,
          institution_id: auth.tenantId,
        },
      }),
    });

    const data = (await rzpRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!rzpRes.ok || !data?.id) {
      return NextResponse.json(
        {
          success: false,
          error: data?.error?.description || 'Unable to initialize Razorpay order.',
        },
        { status: rzpRes.status >= 400 && rzpRes.status < 500 ? 400 : 502 }
      );
    }

    return NextResponse.json({
      success: true,
      orderId: data.id,
      keyId: creds.keyId,
      amountPaise: data.amount ?? amountPaise,
      amountInRupees,
      currency: data.currency || 'INR',
      schoolName,
    });
  } catch (err: unknown) {
    console.error('[RAZORPAY CREATE ORDER ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Failed to create payment order.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
