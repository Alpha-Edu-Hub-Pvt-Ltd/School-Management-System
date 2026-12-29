import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    // Strictly Principal / Campus Admin only — Finance cannot access or self-approve here.
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const [
      todayReceipts,
      allReceipts,
      studentDueTotals,
      expenses,
      payrollSlips,
      waivers,
      auditLogs,
    ] = await Promise.all([
      query<{ payment_mode: string; total: string; count: string }>(
        `SELECT UPPER(COALESCE(payment_mode, 'CASH')) AS payment_mode,
                COALESCE(SUM(amount_paid), 0)::text AS total,
                COUNT(*)::text AS count
         FROM institutional_fee_receipts
         WHERE institution_id = $1
           AND UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'
           AND COALESCE(payment_date::date, created_at::date) = CURRENT_DATE
         GROUP BY 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        receipt_number: string;
        student_code: string;
        student_name: string | null;
        amount_paid: string;
        payment_mode: string;
        payment_status: string;
        transaction_id: string | null;
        payment_date: string | null;
        created_at: string;
      }>(
        `SELECT r.id, r.receipt_number, r.student_code, s.full_name AS student_name,
                r.amount_paid::text, r.payment_mode, r.payment_status, r.transaction_id,
                TO_CHAR(r.payment_date, 'YYYY-MM-DD') AS payment_date, r.created_at
         FROM institutional_fee_receipts r
         LEFT JOIN institutional_students s
           ON s.institution_id = r.institution_id AND s.student_code = r.student_code AND s.deleted_at IS NULL
         WHERE r.institution_id = $1
         ORDER BY r.created_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{ total_due: string; defaulters_count: string }>(
        `SELECT COALESCE(SUM(fee_amount_due), 0)::text AS total_due,
                COUNT(*) FILTER (WHERE COALESCE(fee_amount_due, 0) > 0)::text AS defaulters_count
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND COALESCE(status, 'active') = 'active';`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        voucher_number: string;
        category: string;
        title: string;
        vendor_name: string | null;
        amount: string;
        payment_mode: string;
        expense_date: string;
        status: string;
        reference_no: string | null;
        notes: string | null;
        recorded_by_name: string | null;
        approved_by: string | null;
        created_at: string;
      }>(
        `SELECT id, voucher_number, category, title, vendor_name, amount::text, payment_mode,
                TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date, status, reference_no, notes,
                recorded_by_name, approved_by, created_at
         FROM institutional_finance_expenses
         WHERE institution_id = $1
         ORDER BY CASE status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, expense_date DESC, created_at DESC
         LIMIT 200;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        staff_name: string | null;
        billing_month: string;
        billing_year: string;
        net_salary: string;
        payment_status: string;
        transaction_ref: string | null;
        disbursed_at: string | null;
        created_at: string;
      }>(
        `SELECT p.id, st.full_name AS staff_name, p.billing_month, p.billing_year::text,
                p.net_salary::text, COALESCE(p.payment_status, 'PAID') AS payment_status,
                p.transaction_ref, p.disbursed_at, p.created_at
         FROM institutional_salary_slips p
         LEFT JOIN institutional_staff st ON st.id = p.staff_id
         WHERE p.institution_id = $1
         ORDER BY COALESCE(p.disbursed_at, p.created_at) DESC
         LIMIT 100;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        student_code: string;
        student_name: string;
        waiver_type: string;
        title: string;
        amount: string;
        status: string;
        applied_by_name: string | null;
        applied_at: string;
      }>(
        `SELECT id, student_code, student_name, waiver_type, title, amount::text, status, applied_by_name, applied_at
         FROM institutional_fee_waivers
         WHERE institution_id = $1
         ORDER BY applied_at DESC
         LIMIT 60;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        actor_name: string;
        action: string;
        details: string;
        severity: string;
        created_at: string;
      }>(
        `SELECT id, actor_name, action, details, severity, created_at
         FROM audit_logs
         WHERE (entity_id::text = $1 OR details LIKE $2)
           AND (entity IN ('expense', 'fee_receipt', 'fee_waiver', 'payroll') OR action ILIKE '%FEE%' OR action ILIKE '%EXPENSE%' OR action ILIKE '%PAY%')
         ORDER BY created_at DESC
         LIMIT 40;`,
        [instId, `[${instId}]%`]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const BANK_MODES = new Set(['RAZORPAY', 'UPI', 'ONLINE', 'BANK_TRANSFER', 'NEFT', 'RTGS', 'CARD', 'CHEQUE']);

    let todayCash = 0;
    let todayBank = 0;
    for (const r of todayReceipts) {
      const amt = Number(r.total || 0);
      if (BANK_MODES.has(r.payment_mode)) todayBank += amt;
      else todayCash += amt;
    }

    let totalCollected = 0;
    let totalBankIn = 0;
    let totalCashIn = 0;
    for (const r of allReceipts) {
      if (String(r.payment_status || 'PAID').toUpperCase() !== 'PAID') continue;
      const amt = Number(r.amount_paid || 0);
      totalCollected += amt;
      if (BANK_MODES.has(String(r.payment_mode || '').toUpperCase())) totalBankIn += amt;
      else totalCashIn += amt;
    }

    const pendingExpenses = expenses.filter((e) => e.status === 'PENDING');
    const approvedAwaitingPay = expenses.filter((e) => e.status === 'APPROVED');
    const paidExpenses = expenses.filter((e) => e.status === 'PAID');

    const totalExpenseOutflow = expenses
      .filter((e) => e.status === 'APPROVED' || e.status === 'PAID')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalPayrollOutflow = payrollSlips
      .filter((p) => String(p.payment_status).toUpperCase() === 'PAID')
      .reduce((s, p) => s + Number(p.net_salary || 0), 0);
    const totalOutflow = totalExpenseOutflow + totalPayrollOutflow;

    const pendingApprovalAmount = pendingExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalWaiversGranted = waivers.reduce((s, w) => s + Number(w.amount || 0), 0);

    // Spend by category
    const categoryMap = new Map<string, number>();
    for (const e of [...approvedAwaitingPay, ...paidExpenses]) {
      categoryMap.set(e.category, (categoryMap.get(e.category) || 0) + Number(e.amount || 0));
    }
    if (totalPayrollOutflow > 0) {
      categoryMap.set('Staff Payroll', (categoryMap.get('Staff Payroll') || 0) + totalPayrollOutflow);
    }
    const spendByCategory = Array.from(categoryMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    // Unified Money In & Out History
    const ledgerHistory = [
      ...allReceipts.map((r) => ({
        id: `in-${r.id}`,
        direction: 'IN' as const,
        reference: r.receipt_number,
        party: r.student_name ? `${r.student_name} (${r.student_code})` : r.student_code,
        category: 'Fee Collection',
        mode: r.payment_mode || 'CASH',
        amount: Number(r.amount_paid || 0),
        status: String(r.payment_status || 'PAID').toUpperCase(),
        initiatedBy: 'Fee Desk',
        approvedBy: BANK_MODES.has(String(r.payment_mode || '').toUpperCase()) ? 'Gateway / Bank' : 'Counter',
        timestamp: r.created_at || r.payment_date || '',
      })),
      ...expenses.map((e) => ({
        id: `exp-${e.id}`,
        direction: 'OUT' as const,
        reference: e.voucher_number,
        party: e.vendor_name || e.title,
        category: e.category || 'Expense',
        mode: e.payment_mode || 'BANK_TRANSFER',
        amount: Number(e.amount || 0),
        status: e.status,
        initiatedBy: e.recorded_by_name || 'Finance',
        approvedBy: e.approved_by || 'Pending Principal',
        timestamp: e.created_at || e.expense_date || '',
      })),
      ...payrollSlips.map((p) => ({
        id: `pay-${p.id}`,
        direction: 'OUT' as const,
        reference: p.transaction_ref || `${p.billing_month} ${p.billing_year}`,
        party: p.staff_name || 'Staff Member',
        category: 'Staff Payroll',
        mode: 'BANK_TRANSFER',
        amount: Number(p.net_salary || 0),
        status: String(p.payment_status || 'PAID').toUpperCase(),
        initiatedBy: 'Finance / Payroll',
        approvedBy: 'Disbursed',
        timestamp: p.disbursed_at || p.created_at || '',
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return NextResponse.json({
      success: true,
      summary: {
        todayTotal: todayCash + todayBank,
        todayCash,
        todayBank,
        totalCollected,
        totalBankIn,
        totalCashIn,
        totalPendingDues: Number(studentDueTotals[0]?.total_due || 0),
        defaultersCount: Number(studentDueTotals[0]?.defaulters_count || 0),
        totalOutflow,
        totalExpenseOutflow,
        totalPayrollOutflow,
        netPosition: totalCollected - totalOutflow,
        pendingApprovalCount: pendingExpenses.length,
        pendingApprovalAmount,
        approvedAwaitingPayCount: approvedAwaitingPay.length,
        totalWaiversGranted,
      },
      approvalsQueue: [...pendingExpenses, ...approvedAwaitingPay].map((e) => ({
        ...e,
        amount: Number(e.amount || 0),
      })),
      spendByCategory,
      waivers: waivers.map((w) => ({ ...w, amount: Number(w.amount || 0) })),
      auditLogs,
      ledgerHistory,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load financial analysis.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
