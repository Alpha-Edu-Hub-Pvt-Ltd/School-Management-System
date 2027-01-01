import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'payments:manage');
  if (!auth.ok) return auth.response;

  try {
    const rows = await query<{
      id: string;
      institution_id: string;
      institution_name: string;
      institution_slug: string;
      institution_email: string | null;
      invoice_number: string;
      amount: string | number;
      status: string;
      billing_date: string | null;
      due_date: string | null;
      paid_at: string | null;
      razorpay_order_id: string | null;
      razorpay_payment_id: string | null;
      created_at: string;
    }>(
      `SELECT sb.id,
              sb.institution_id,
              COALESCE(i.name, 'Institution') AS institution_name,
              COALESCE(i.slug, '') AS institution_slug,
              COALESCE(NULLIF(i.contact_email, ''), i.email) AS institution_email,
              sb.invoice_number,
              sb.amount,
              sb.status,
              sb.billing_date,
              sb.due_date,
              sb.paid_at,
              sb.razorpay_order_id,
              sb.razorpay_payment_id,
              sb.created_at
       FROM subscriptions_billing sb
       LEFT JOIN institutions i ON i.id = sb.institution_id
       ORDER BY COALESCE(sb.paid_at, sb.billing_date, sb.created_at) DESC
       LIMIT 200;`
    ).catch(fallbackOnOptionalError([]));

    return NextResponse.json({
      success: true,
      history: rows.map((r) => ({
        id: r.id,
        institutionId: r.institution_id,
        institutionName: r.institution_name,
        institutionSlug: r.institution_slug,
        institutionEmail: r.institution_email || '',
        invoiceNumber: r.invoice_number,
        amount: Number(r.amount || 0),
        status: String(r.status || 'paid').toLowerCase(),
        billingDate: r.billing_date,
        dueDate: r.due_date,
        paidAt: r.paid_at || r.billing_date || r.created_at,
        razorpayOrderId: r.razorpay_order_id,
        razorpayPaymentId: r.razorpay_payment_id,
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load billing payment history.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
