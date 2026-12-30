import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    // Strictly Principal / Campus Admin only — Finance cannot access or self-approve here.
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const cacheKey = `api_institution_analysis_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
    const [
      todayReceipts,
      allReceipts,
      studentDueTotals,
      topDefaulters,
      expenses,
      payrollSlips,
      waivers,
      attendanceRows,
      pendingLeaves,
      openGrievances,
      staffCountRows,
      pendingHandovers,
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
         LIMIT 250;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{ total_due: string; total_paid_ledger: string; defaulters_count: string; active_students: string }>(
        `SELECT COALESCE(SUM(fee_amount_due), 0)::text AS total_due,
                COALESCE(SUM(fee_amount_paid), 0)::text AS total_paid_ledger,
                COUNT(*) FILTER (WHERE COALESCE(fee_amount_due, 0) > 0)::text AS defaulters_count,
                COUNT(*)::text AS active_students
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND COALESCE(status, 'active') = 'active';`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        student_code: string;
        full_name: string;
        class_grade: string | null;
        section: string | null;
        fee_amount_due: string;
        fee_amount_paid: string;
      }>(
        `SELECT id, student_code, full_name, class_grade, section,
                COALESCE(fee_amount_due, 0)::text AS fee_amount_due,
                COALESCE(fee_amount_paid, 0)::text AS fee_amount_paid
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND COALESCE(status, 'active') = 'active'
           AND COALESCE(fee_amount_due, 0) > 0
         ORDER BY fee_amount_due DESC
         LIMIT 6;`,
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
         LIMIT 120;`,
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
         LIMIT 40;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{ present_count: string; total_count: string; latest_date: string | null }>(
        `WITH latest AS (
           SELECT MAX(date) AS d
           FROM institutional_attendance_records
           WHERE institution_id = $1
         )
         SELECT
           COUNT(*) FILTER (WHERE UPPER(status) IN ('PRESENT', 'LATE'))::text AS present_count,
           COUNT(*)::text AS total_count,
           MAX(r.date)::text AS latest_date
         FROM institutional_attendance_records r
         JOIN latest l ON r.date = l.d
         WHERE r.institution_id = $1;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        applicant_type: string;
        applicant_code: string;
        applicant_name: string;
        leave_type: string;
        start_date: string;
        end_date: string;
        days_count: number;
        reason: string;
        status: string;
        applied_at: string;
      }>(
        `SELECT id, applicant_type, applicant_code, applicant_name, leave_type,
                TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
                COALESCE(days_count, 1) AS days_count, reason, status, applied_at
         FROM institutional_leave_applications
         WHERE institution_id = $1 AND UPPER(status) = 'PENDING'
         ORDER BY CASE WHEN UPPER(applicant_type) = 'TEACHER' THEN 0 ELSE 1 END, applied_at DESC
         LIMIT 25;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        ticket_number: string | null;
        reporter_name: string | null;
        reporter_type: string | null;
        category: string | null;
        priority: string | null;
        subject: string;
        status: string;
        created_at: string;
      }>(
        `SELECT id, ticket_number, reporter_name, reporter_type, category, priority, subject, status, created_at
         FROM institutional_tickets
         WHERE institution_id = $1 AND UPPER(COALESCE(status, 'OPEN')) NOT IN ('RESOLVED', 'CLOSED')
         ORDER BY CASE UPPER(COALESCE(priority, 'MEDIUM'))
                    WHEN 'URGENT' THEN 0
                    WHEN 'HIGH' THEN 1
                    WHEN 'MEDIUM' THEN 2
                    ELSE 3
                  END,
                  created_at DESC
         LIMIT 20;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{ total_staff: string }>(
        `SELECT COUNT(*)::text AS total_staff
         FROM institutional_staff
         WHERE institution_id = $1 AND COALESCE(status, 'active') = 'active';`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        handover_date: string;
        expected_cash: string;
        expected_bank: string;
        counted_cash: string;
        variance: string;
        bank_deposit_ref: string | null;
        deposited_to: string | null;
        clerk_notes: string | null;
        submitted_by_name: string | null;
        status: string;
      }>(
        `SELECT id, TO_CHAR(handover_date, 'YYYY-MM-DD') AS handover_date,
                expected_cash::text, expected_bank::text, counted_cash::text, variance::text,
                bank_deposit_ref, deposited_to, clerk_notes, submitted_by_name, status
         FROM institutional_cash_handovers
         WHERE institution_id = $1 AND status IN ('SUBMITTED', 'FLAGGED')
         ORDER BY handover_date DESC
         LIMIT 20;`,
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
         WHERE (entity_id = $1 OR details LIKE $2)
           AND (
             entity IN ('expense', 'fee_receipt', 'fee_waiver', 'payroll')
             OR action LIKE 'FEE%'
             OR action LIKE 'EXPENSE%'
             OR action LIKE 'PAY%'
             OR action LIKE 'RECORD_FEE%'
             OR action = 'INSTITUTION_RAZORPAY_CONFIGURED'
           )
         ORDER BY created_at DESC
         LIMIT 30;`,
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

    const totalPendingDues = Number(studentDueTotals[0]?.total_due || 0);
    const totalPaidLedger = Number(studentDueTotals[0]?.total_paid_ledger || 0);
    const totalBilled = totalPaidLedger + totalPendingDues;
    const collectionRate = totalBilled > 0 ? Math.round((totalPaidLedger / totalBilled) * 1000) / 10 : 100;

    const attPresent = Number(attendanceRows[0]?.present_count || 0);
    const attTotal = Number(attendanceRows[0]?.total_count || 0);
    const attendanceRate = attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : 0;

    // 6-Month Cashflow Trajectory (Inflow vs Outflow)
    const now = new Date();
    const monthBuckets: { key: string; label: string; inflow: number; outflow: number }[] = [];
    const monthMap = new Map<string, { key: string; label: string; inflow: number; outflow: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      const bucket = { key, label, inflow: 0, outflow: 0 };
      monthBuckets.push(bucket);
      monthMap.set(key, bucket);
    }

    const bucketKeyFromDate = (raw?: string | null) => {
      if (!raw) return null;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return null;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };

    for (const r of allReceipts) {
      if (String(r.payment_status || 'PAID').toUpperCase() !== 'PAID') continue;
      const k = bucketKeyFromDate(r.payment_date || r.created_at);
      if (k && monthMap.has(k)) {
        monthMap.get(k)!.inflow += Number(r.amount_paid || 0);
      }
    }
    for (const e of [...approvedAwaitingPay, ...paidExpenses]) {
      const k = bucketKeyFromDate(e.expense_date || e.created_at);
      if (k && monthMap.has(k)) {
        monthMap.get(k)!.outflow += Number(e.amount || 0);
      }
    }
    for (const p of payrollSlips) {
      if (String(p.payment_status).toUpperCase() !== 'PAID') continue;
      const k = bucketKeyFromDate(p.disbursed_at || p.created_at);
      if (k && monthMap.has(k)) {
        monthMap.get(k)!.outflow += Number(p.net_salary || 0);
      }
    }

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

    return {
      success: true,
      summary: {
        todayTotal: todayCash + todayBank,
        todayCash,
        todayBank,
        totalCollected,
        totalBankIn,
        totalCashIn,
        totalPendingDues,
        defaultersCount: Number(studentDueTotals[0]?.defaulters_count || 0),
        activeStudents: Number(studentDueTotals[0]?.active_students || 0),
        activeStaff: Number(staffCountRows[0]?.total_staff || 0),
        collectionRate,
        attendanceRate,
        attPresent,
        attTotal,
        attLatestDate: attendanceRows[0]?.latest_date || null,
        totalOutflow,
        totalExpenseOutflow,
        totalPayrollOutflow,
        netPosition: totalCollected - totalOutflow,
        pendingApprovalCount: pendingExpenses.length,
        pendingApprovalAmount,
        approvedAwaitingPayCount: approvedAwaitingPay.length,
        pendingLeavesCount: pendingLeaves.length,
        openGrievancesCount: openGrievances.length,
        pendingHandoversCount: pendingHandovers.length,
        totalSignOffs: pendingExpenses.length + approvedAwaitingPay.length + pendingLeaves.length + openGrievances.length + pendingHandovers.length,
        totalWaiversGranted,
      },
      monthlyCashflow: monthBuckets,
      topDefaulters: topDefaulters.map((d) => ({
        ...d,
        fee_amount_due: Number(d.fee_amount_due || 0),
        fee_amount_paid: Number(d.fee_amount_paid || 0),
      })),
      approvalsQueue: [...pendingExpenses, ...approvedAwaitingPay].map((e) => ({
        ...e,
        amount: Number(e.amount || 0),
      })),
      pendingLeaves,
      openGrievances,
      pendingHandovers: pendingHandovers.map((h) => ({
        ...h,
        expected_cash: Number(h.expected_cash || 0),
        expected_bank: Number(h.expected_bank || 0),
        counted_cash: Number(h.counted_cash || 0),
        variance: Number(h.variance || 0),
      })),
      spendByCategory,
      waivers: waivers.map((w) => ({ ...w, amount: Number(w.amount || 0) })),
      auditLogs,
      ledgerHistory,
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load financial analysis.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'leave_decision') {
      const id = String(body?.id || '').trim();
      const status = String(body?.status || '').toUpperCase();
      if (!isValidUUID(id) || !['APPROVED', 'REJECTED'].includes(status)) {
        return NextResponse.json({ success: false, error: 'Valid leave ID and decision required.' }, { status: 400 });
      }
      await query(
        `UPDATE institutional_leave_applications
         SET status = $1, reviewed_by = 'Principal'
         WHERE id = $2 AND institution_id = $3;`,
        [status, id, instId]
      );
      invalidateCache(`api_institution_leaves_${instId}`);
      invalidateCache(`api_institution_analysis_${instId}`);
      invalidateCache(`api_teacher_dashboard_${instId}`);
      invalidateCache(`api_teacher_leave_${instId}`);
      return NextResponse.json({ success: true, message: `Leave request ${status.toLowerCase()}.` });
    }

    if (action === 'ticket_decision') {
      const id = String(body?.id || '').trim();
      const status = String(body?.status || '').toUpperCase();
      if (!isValidUUID(id) || !['IN_PROGRESS', 'RESOLVED'].includes(status)) {
        return NextResponse.json({ success: false, error: 'Valid ticket ID and status required.' }, { status: 400 });
      }
      await query(
        `UPDATE institutional_tickets
         SET status = $1,
             resolved_at = CASE WHEN $1 = 'RESOLVED' THEN NOW() ELSE resolved_at END,
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [status, id, instId]
      );
      invalidateCache(`api_institution_analysis_${instId}`);
      return NextResponse.json({ success: true, message: `Ticket marked ${status.toLowerCase().replace('_', ' ')}.` });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Action failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
