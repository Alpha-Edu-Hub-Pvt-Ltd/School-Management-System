import { NextResponse } from 'next/server';
import { getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/mobile-api';
import { getInstitutionRazorpayCredentials } from '@/lib/security/payment-secrets';
import { requireInstitutionFeature } from '@/lib/auth/features';
import { isRazorpayCheckoutEnabled } from '@/lib/security/feature-gates';

export const dynamic = 'force-dynamic';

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
    if (auth.role !== 'STUDENT' || !auth.tenantId ||
        (body.studentId && body.studentId !== auth.userId) ||
        (body.institutionId && body.institutionId !== auth.tenantId)) {
      return NextResponse.json({ success: false, error: 'Payment account is outside your session.' }, { status: 403 });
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
    const featureBlocked = await requireInstitutionFeature(auth.tenantId, 'online_fees', 'Online fee payments');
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
    const { keyId, keySecret } = creds;

    const studentName = String(body.studentName || 'Student').trim();
    const studentCode = String(body.studentCode || '').trim();
    const classGrade = String(body.classGrade || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').replace(/[^\d+]/g, '');

    const customer: Record<string, string> = { name: studentName || 'Student' };
    if (email.includes('@')) customer.email = email;
    if (phone.length >= 10) customer.contact = phone;

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        description: `Institutional Fee Payment (${studentCode}${classGrade ? ` • ${classGrade}` : ''})`,
        customer,
        notify: {
          sms: Boolean(customer.contact),
          email: Boolean(customer.email),
        },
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
      short_url?: string;
      error?: { description?: string };
    };

    if (!rzpRes.ok || !data?.id || !data?.short_url) {
      return NextResponse.json(
        {
          success: false,
          error: data?.error?.description || 'Unable to initialize Razorpay checkout session.',
        },
        { status: rzpRes.status >= 400 && rzpRes.status < 500 ? 400 : 502 }
      );
    }

    return NextResponse.json({
      success: true,
      paymentLinkId: data.id,
      shortUrl: data.short_url,
      amountInRupees,
    });
  } catch (err: unknown) {
    console.error('[RAZORPAY CREATE LINK ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Failed to create payment link.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
