import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const [
      studentFeeSummary,
      gradeWiseCollections,
      paymentModes,
      recentReceipts,
      topDefaulters,
      expenseSummary,
      recentExpenses,
      waiverSummary,
      payrollSummary,
    ] = await Promise.all([
      query(
        `SELECT
           COUNT(*)::int AS total_students,
           COALESCE(SUM(fee_amount_paid), 0)::numeric AS total_collected,
           COALESCE(SUM(fee_amount_due), 0)::numeric AS total_due,
           COUNT(CASE WHEN fee_status = 'paid' THEN 1 END)::int AS paid_students,
           COUNT(CASE WHEN fee_status = 'partial' THEN 1 END)::int AS partial_students,
           COUNT(CASE WHEN COALESCE(fee_amount_due, 0) > 0 THEN 1 END)::int AS pending_students
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT
           COALESCE(NULLIF(TRIM(class_grade), ''), 'Unassigned') AS class_grade,
           COUNT(*)::int AS student_count,
           COALESCE(SUM(fee_amount_paid), 0)::numeric AS collected,
           COALESCE(SUM(fee_amount_due), 0)::numeric AS due
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1
         GROUP BY COALESCE(NULLIF(TRIM(class_grade), ''), 'Unassigned')
         ORDER BY class_grade ASC;`,
        [instId]
      ),
      query(
        `SELECT
           COALESCE(NULLIF(TRIM(payment_mode), ''), 'Counter') AS payment_mode,
           COUNT(*)::int AS tx_count,
           COALESCE(SUM(amount_paid), 0)::numeric AS amount
         FROM institutional_fee_receipts
         WHERE institution_id = $1 AND UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'
         GROUP BY COALESCE(NULLIF(TRIM(payment_mode), ''), 'Counter')
         ORDER BY amount DESC;`,
        [instId]
      ),
      query(
        `SELECT r.id, r.receipt_number, r.student_code, s.full_name AS student_name,
                s.class_grade, r.title, r.amount_paid, r.payment_mode, r.payment_date, r.created_at
         FROM institutional_fee_receipts r
         LEFT JOIN institutional_students s
           ON s.id = r.student_id OR (s.institution_id = r.institution_id AND s.student_code = r.student_code)
         WHERE r.institution_id = $1 AND UPPER(COALESCE(r.payment_status, 'PAID')) = 'PAID'
         ORDER BY r.payment_date DESC NULLS LAST, r.created_at DESC
         LIMIT 12;`,
        [instId]
      ),
      query(
        `SELECT id, student_code, full_name, class_grade, section, parent_name, parent_phone,
                COALESCE(fee_amount_paid, 0)::numeric AS amount_paid,
                COALESCE(fee_amount_due, 0)::numeric AS amount_due,
                fee_status
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1 AND COALESCE(fee_amount_due, 0) > 0
         ORDER BY fee_amount_due DESC
         LIMIT 12;`,
        [instId]
      ),
      query(
        `SELECT
           COUNT(*)::int AS expense_count,
           COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'PAID') THEN amount ELSE 0 END), 0)::numeric AS total_expenses,
           COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'PAID') AND date_trunc('month', expense_date) = date_trunc('month', CURRENT_DATE) THEN amount ELSE 0 END), 0)::numeric AS month_expenses
         FROM institutional_finance_expenses
         WHERE institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT id, voucher_number, category, title, vendor_name, amount, payment_mode, expense_date, status
         FROM institutional_finance_expenses
         WHERE institution_id = $1
         ORDER BY expense_date DESC, created_at DESC
         LIMIT 8;`,
        [instId]
      ),
      query(
        `SELECT
           COUNT(CASE WHEN status = 'APPLIED' THEN 1 END)::int AS active_waivers,
           COALESCE(SUM(CASE WHEN status = 'APPLIED' THEN amount ELSE 0 END), 0)::numeric AS total_waived
         FROM institutional_fee_waivers
         WHERE institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT
           COUNT(*)::int AS active_staff,
           COALESCE(SUM(monthly_salary), 0)::numeric AS monthly_payroll
         FROM institutional_staff
         WHERE institution_id = $1 AND status = 'active';`,
        [instId]
      ),
    ]);

    const feeStats = studentFeeSummary[0] || {};
    const expStats = expenseSummary[0] || {};
    const wvrStats = waiverSummary[0] || {};
    const payStats = payrollSummary[0] || {};

    return NextResponse.json({
      success: true,
      summary: {
        totalCollected: Number(feeStats.total_collected || 0),
        totalDue: Number(feeStats.total_due || 0),
        paidStudents: Number(feeStats.paid_students || 0),
        partialStudents: Number(feeStats.partial_students || 0),
        pendingStudents: Number(feeStats.pending_students || 0),
        totalStudents: Number(feeStats.total_students || 0),
        totalExpenses: Number(expStats.total_expenses || 0),
        monthExpenses: Number(expStats.month_expenses || 0),
        expenseCount: Number(expStats.expense_count || 0),
        totalWaived: Number(wvrStats.total_waived || 0),
        activeWaivers: Number(wvrStats.active_waivers || 0),
        monthlyPayroll: Number(payStats.monthly_payroll || 0),
        activeStaff: Number(payStats.active_staff || 0),
      },
      gradeWiseCollections: gradeWiseCollections.map((g: any) => ({
        class_grade: g.class_grade,
        student_count: Number(g.student_count || 0),
        collected: Number(g.collected || 0),
        due: Number(g.due || 0),
      })),
      paymentModes: paymentModes.map((m: any) => ({
        payment_mode: m.payment_mode,
        tx_count: Number(m.tx_count || 0),
        amount: Number(m.amount || 0),
      })),
      recentReceipts,
      topDefaulters: topDefaulters.map((d: any) => ({
        ...d,
        amount_paid: Number(d.amount_paid || 0),
        amount_due: Number(d.amount_due || 0),
      })),
      recentExpenses: recentExpenses.map((e: any) => ({
        ...e,
        amount: Number(e.amount || 0),
      })),
    });
  } catch (error: any) {
    console.error('[FINANCE SUMMARY ERROR]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load finance summary' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
