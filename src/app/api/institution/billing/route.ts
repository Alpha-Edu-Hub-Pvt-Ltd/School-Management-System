import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId) {
      return NextResponse.json(
        { success: false, error: 'No active institution found.' },
        { status: 400 }
      );
    }

    const cacheKey = `api_institution_billing_${instId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    // Fetch live institution profile + invoices concurrently in a single DB round-trip
    const [instRows, invoices] = await Promise.all([
      query(
        `SELECT 
          id, name, slug, plan_id, payment_status,
          last_paid_at, last_paid_amount, next_due_date,
          COALESCE(per_student_fee, 0)::numeric as per_student_fee,
          COALESCE(base_fee, 0)::numeric as base_fee,
          COALESCE(monthly_fee, 0)::numeric as monthly_fee,
          max_student_capacity, max_staff_capacity,
          (SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = institutions.id) as student_count,
          (SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = institutions.id) as staff_count
         FROM institutions 
         WHERE id = $1 LIMIT 1;`,
        [instId]
      ),
      query(
        `SELECT 
          id, invoice_number, plan_id, amount, status,
          billing_date, due_date, paid_at,
          razorpay_order_id, razorpay_payment_id, razorpay_signature,
          student_count, per_student_fee, created_at
         FROM subscriptions_billing
         WHERE institution_id = $1
         ORDER BY paid_at DESC NULLS LAST, created_at DESC;`,
        [instId]
      ),
    ]);

    if (!instRows || instRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Institution not found in database.' },
        { status: 404 }
      );
    }

    const inst = instRows[0];
    const studentCount = parseInt(inst.student_count || 0, 10);
    const staffCount = parseInt(inst.staff_count || 0, 10);
    const perStudentFee = parseFloat(inst.per_student_fee || 0);
    const baseFee = parseFloat(inst.base_fee || 0);
    const monthlyFee = parseFloat(inst.monthly_fee || 0);
    const usageRunRate = studentCount * perStudentFee + baseFee;
    const monthlyRunRate = usageRunRate > 0 ? usageRunRate : Math.max(0, monthlyFee);

    const payload = {
      success: true,
      billing: {
        institution_id: inst.id,
        institution_name: inst.name,
        plan_id: inst.plan_id || 'professional',
        payment_status: inst.payment_status || 'paid',
        student_count: studentCount,
        staff_count: staffCount,
        per_student_fee: perStudentFee,
        base_fee: baseFee,
        monthly_fee: monthlyFee,
        monthly_run_rate: monthlyRunRate,
        next_due_date: inst.next_due_date,
        last_paid_at: inst.last_paid_at,
        last_paid_amount: parseFloat(inst.last_paid_amount || 0),
        max_student_capacity: inst.max_student_capacity || 1000,
        max_staff_capacity: inst.max_staff_capacity || 60,
      },
      invoices: invoices || [],
    };
    setCached(cacheKey, payload, 20);

    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    console.error('Error fetching institution platform billing:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch billing history' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
