import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

const BANK_MODES = new Set(['RAZORPAY', 'UPI', 'ONLINE', 'BANK_TRANSFER', 'NEFT', 'RTGS', 'CARD', 'CHEQUE']);

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const { searchParams } = new URL(request.url);
    const rawMonth = String(searchParams.get('month') || '').trim();
    const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : new Date().toISOString().slice(0, 7);
    const includeAll = rawMonth.toUpperCase() === 'ALL';

    const [instRows, receiptRows, expenseRows, payrollRows, waiverRows] = await Promise.all([
      query<{ name: string }>(`SELECT name FROM institutions WHERE id = $1 LIMIT 1;`, [instId]).catch(
        fallbackOnOptionalError([])
      ),
      query<{
        id: string;
        receipt_number: string;
        student_code: string;
        student_name: string | null;
        class_grade: string | null;
        section: string | null;
        title: string | null;
        term: string | null;
        payment_date: string | null;
        payment_mode: string | null;
        transaction_id: string | null;
        amount_paid: string;
        payment_status: string | null;
        created_at: string;
      }>(
        `SELECT r.id, r.receipt_number, r.student_code, s.full_name AS student_name,
                s.class_grade, s.section, r.title, r.term,
                TO_CHAR(COALESCE(r.payment_date::date, r.created_at::date), 'YYYY-MM-DD') AS payment_date,
                r.payment_mode, r.transaction_id, r.amount_paid::text, r.payment_status, r.created_at
         FROM institutional_fee_receipts r
         LEFT JOIN institutional_students s
           ON s.institution_id = r.institution_id AND s.student_code = r.student_code AND s.deleted_at IS NULL
         WHERE r.institution_id = $1
           AND UPPER(COALESCE(r.payment_status, 'PAID')) = 'PAID'
           ${includeAll ? '' : `AND TO_CHAR(COALESCE(r.payment_date::date, r.created_at::date), 'YYYY-MM') = $2`}
         ORDER BY COALESCE(r.payment_date::date, r.created_at::date) ASC, r.created_at ASC;`,
        includeAll ? [instId] : [instId, monthFilter]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        voucher_number: string;
        expense_date: string;
        vendor_name: string | null;
        title: string;
        category: string;
        payment_mode: string | null;
        reference_no: string | null;
        amount: string;
        status: string;
        recorded_by_name: string | null;
        approved_by: string | null;
      }>(
        `SELECT id, voucher_number, TO_CHAR(expense_date, 'YYYY-MM-DD') AS expense_date,
                vendor_name, title, category, payment_mode, reference_no,
                amount::text, status, recorded_by_name, approved_by
         FROM institutional_finance_expenses
         WHERE institution_id = $1
           AND status IN ('APPROVED', 'PAID')
           ${includeAll ? '' : `AND TO_CHAR(expense_date, 'YYYY-MM') = $2`}
         ORDER BY expense_date ASC, created_at ASC;`,
        includeAll ? [instId] : [instId, monthFilter]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        staff_code: string | null;
        staff_name: string | null;
        designation: string | null;
        billing_month: string;
        billing_year: string;
        basic_pay: string;
        hra: string;
        special_allowance: string;
        pf_deduction: string;
        tax_deduction: string;
        other_deductions: string;
        net_salary: string;
        payment_status: string | null;
        transaction_ref: string | null;
        disbursed_at: string | null;
      }>(
        `SELECT p.id, st.staff_code, st.full_name AS staff_name, st.designation,
                p.billing_month, p.billing_year::text,
                COALESCE(p.basic_pay, 0)::text AS basic_pay,
                COALESCE(p.hra, 0)::text AS hra,
                COALESCE(p.special_allowance, 0)::text AS special_allowance,
                COALESCE(p.pf_deduction, 0)::text AS pf_deduction,
                COALESCE(p.tax_deduction, 0)::text AS tax_deduction,
                COALESCE(p.other_deductions, 0)::text AS other_deductions,
                COALESCE(p.net_salary, 0)::text AS net_salary,
                p.payment_status, p.transaction_ref,
                TO_CHAR(COALESCE(p.disbursed_at, p.created_at), 'YYYY-MM-DD') AS disbursed_at
         FROM institutional_salary_slips p
         LEFT JOIN institutional_staff st ON st.id = p.staff_id
         WHERE p.institution_id = $1
           ${includeAll ? '' : `AND TO_CHAR(COALESCE(p.disbursed_at, p.created_at), 'YYYY-MM') = $2`}
         ORDER BY COALESCE(p.disbursed_at, p.created_at) ASC;`,
        includeAll ? [instId] : [instId, monthFilter]
      ).catch(fallbackOnOptionalError([])),

      query<{
        id: string;
        student_code: string;
        student_name: string;
        class_grade: string | null;
        waiver_type: string;
        title: string;
        amount: string;
        status: string;
        applied_by_name: string | null;
        applied_at: string;
      }>(
        `SELECT id, student_code, student_name, class_grade, waiver_type, title,
                amount::text, status, applied_by_name,
                TO_CHAR(applied_at, 'YYYY-MM-DD') AS applied_at
         FROM institutional_fee_waivers
         WHERE institution_id = $1
           ${includeAll ? '' : `AND TO_CHAR(applied_at, 'YYYY-MM') = $2`}
         ORDER BY applied_at ASC;`,
        includeAll ? [instId] : [instId, monthFilter]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const receipts = receiptRows.map((r) => {
      const mode = String(r.payment_mode || 'CASH').toUpperCase();
      const isBank = BANK_MODES.has(mode);
      return {
        receipt_number: r.receipt_number,
        date: r.payment_date || '',
        student_code: r.student_code,
        student_name: r.student_name || 'Student',
        class_label: `${r.class_grade || ''}${r.section ? `-${r.section}` : ''}`,
        particulars: r.title || r.term || 'Tuition Fee',
        payment_mode: mode,
        transaction_id: r.transaction_id || '',
        amount: Number(r.amount_paid || 0),
        debit_ledger: isBank ? 'Bank / Settlement Account' : 'Cash-in-Hand',
        credit_ledger: 'Student Fee Income',
      };
    });

    const expenses = expenseRows.map((e) => ({
      voucher_number: e.voucher_number,
      date: e.expense_date,
      party: e.vendor_name || e.title,
      title: e.title,
      category: e.category,
      payment_mode: String(e.payment_mode || 'BANK_TRANSFER').toUpperCase(),
      reference_no: e.reference_no || '',
      amount: Number(e.amount || 0),
      status: e.status,
      initiated_by: e.recorded_by_name || 'Finance',
      approved_by: e.approved_by || 'Principal',
      debit_ledger: `${e.category} Expense`,
      credit_ledger: String(e.payment_mode || '').toUpperCase() === 'CASH' ? 'Cash-in-Hand' : 'Bank Account',
    }));

    const payroll = payrollRows.map((p) => {
      const basic = Number(p.basic_pay || 0);
      const hra = Number(p.hra || 0);
      const special = Number(p.special_allowance || 0);
      const gross = basic + hra + special;
      const pf = Number(p.pf_deduction || 0);
      const tds = Number(p.tax_deduction || 0);
      const other = Number(p.other_deductions || 0);
      const net = Number(p.net_salary || 0);
      return {
        staff_code: p.staff_code || '',
        staff_name: p.staff_name || 'Staff',
        designation: p.designation || 'Faculty',
        period: `${p.billing_month} ${p.billing_year}`,
        disbursed_date: p.disbursed_at || '',
        basic_pay: basic,
        hra,
        special_allowance: special,
        gross_salary: gross,
        pf_deduction: pf,
        tds_deduction: tds,
        other_deductions: other,
        net_salary: net,
        payment_status: String(p.payment_status || 'PAID').toUpperCase(),
        transaction_ref: p.transaction_ref || '',
      };
    });

    const waivers = waiverRows.map((w) => ({
      date: w.applied_at,
      student_code: w.student_code,
      student_name: w.student_name,
      class_grade: w.class_grade || '',
      waiver_type: w.waiver_type,
      title: w.title,
      amount: Number(w.amount || 0),
      granted_by: w.applied_by_name || 'Admin',
      status: w.status,
    }));

    const totalReceipts = receipts.reduce((s, r) => s + r.amount, 0);
    const totalBankReceipts = receipts
      .filter((r) => r.debit_ledger !== 'Cash-in-Hand')
      .reduce((s, r) => s + r.amount, 0);
    const totalCashReceipts = totalReceipts - totalBankReceipts;
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const totalGrossPayroll = payroll.reduce((s, p) => s + p.gross_salary, 0);
    const totalPf = payroll.reduce((s, p) => s + p.pf_deduction, 0);
    const totalTds = payroll.reduce((s, p) => s + p.tds_deduction, 0);
    const totalNetPayroll = payroll.reduce((s, p) => s + p.net_salary, 0);
    const totalWaivers = waivers.reduce((s, w) => s + w.amount, 0);

    return NextResponse.json({
      success: true,
      institutionName: instRows[0]?.name || 'Institution',
      month: includeAll ? 'ALL' : monthFilter,
      summary: {
        totalReceipts,
        totalBankReceipts,
        totalCashReceipts,
        receiptsCount: receipts.length,
        totalExpenses,
        expensesCount: expenses.length,
        totalGrossPayroll,
        totalPf,
        totalTds,
        totalNetPayroll,
        payrollCount: payroll.length,
        totalWaivers,
        waiversCount: waivers.length,
      },
      receipts,
      expenses,
      payroll,
      waivers,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to generate CA export data.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
