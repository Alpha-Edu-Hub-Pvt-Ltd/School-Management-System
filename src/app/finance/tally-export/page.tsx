'use client';

import React, { useEffect, useState } from 'react';
import {
  BadgePercent,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Loader2,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

type RegisterTab = 'receipts' | 'expenses' | 'payroll' | 'waivers';

function xmlEsc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildWorksheetXml(name: string, headers: string[], rows: Array<Array<string | number>>): string {
  const rowXml = (cells: Array<string | number>, isHeader = false) =>
    `<Row>${cells
      .map((val) => {
        const isNum = !isHeader && typeof val === 'number' && Number.isFinite(val);
        const type = isNum ? 'Number' : 'String';
        const style = isHeader ? ' ss:StyleID="Header"' : '';
        return `<Cell${style}><Data ss:Type="${type}">${xmlEsc(val)}</Data></Cell>`;
      })
      .join('')}</Row>`;

  return `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${rowXml(headers, true)}${rows
    .map((r) => rowXml(r, false))
    .join('')}</Table></Worksheet>`;
}

export default function TallyCaExportPage() {
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [includeAll, setIncludeAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any | null>(null);
  const [tab, setTab] = useState<RegisterTab>('receipts');

  const loadPack = async () => {
    try {
      setLoading(true);
      const q = includeAll ? 'ALL' : month;
      const res = await fetch(`/api/institution/finance/tally-export?month=${encodeURIComponent(q)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load CA export pack');
      setData(json);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load CA export pack', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, includeAll]);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMultiSheetExcel = () => {
    if (!data) return;
    const s = data.summary;
    const summarySheet = buildWorksheetXml(
      'CA Summary',
      ['Particular', 'Count', 'Amount (INR)'],
      [
        ['Fee Receipts (Bank / UPI / Razorpay)', s.receiptsCount, s.totalBankReceipts],
        ['Fee Receipts (Counter Cash)', s.receiptsCount, s.totalCashReceipts],
        ['Total Fee Receipts', s.receiptsCount, s.totalReceipts],
        ['Approved & Paid Expenses', s.expensesCount, s.totalExpenses],
        ['Gross Staff Payroll', s.payrollCount, s.totalGrossPayroll],
        ['PF Deductions', s.payrollCount, s.totalPf],
        ['TDS / Tax Deductions', s.payrollCount, s.totalTds],
        ['Net Payroll Disbursed', s.payrollCount, s.totalNetPayroll],
        ['Fee Waivers & Concessions', s.waiversCount, s.totalWaivers],
      ]
    );

    const receiptsSheet = buildWorksheetXml(
      'Receipt Register',
      ['Receipt #', 'Date', 'Student Code', 'Student Name', 'Class', 'Particulars', 'Mode', 'Txn Ref', 'Debit Ledger', 'Credit Ledger', 'Amount'],
      (data.receipts || []).map((r: any) => [
        r.receipt_number,
        r.date,
        r.student_code,
        r.student_name,
        r.class_label,
        r.particulars,
        r.payment_mode,
        r.transaction_id,
        r.debit_ledger,
        r.credit_ledger,
        r.amount,
      ])
    );

    const expensesSheet = buildWorksheetXml(
      'Expense Register',
      ['Voucher #', 'Date', 'Vendor / Party', 'Title', 'Category', 'Mode', 'Ref #', 'Status', 'Initiated By', 'Approved By', 'Debit Ledger', 'Credit Ledger', 'Amount'],
      (data.expenses || []).map((e: any) => [
        e.voucher_number,
        e.date,
        e.party,
        e.title,
        e.category,
        e.payment_mode,
        e.reference_no,
        e.status,
        e.initiated_by,
        e.approved_by,
        e.debit_ledger,
        e.credit_ledger,
        e.amount,
      ])
    );

    const payrollSheet = buildWorksheetXml(
      'Payroll & TDS_PF',
      ['Staff Code', 'Staff Name', 'Designation', 'Period', 'Disbursed Date', 'Basic Pay', 'HRA', 'Special Allowance', 'Gross Salary', 'PF Deduction', 'TDS Deduction', 'Other Deductions', 'Net Salary', 'Status', 'Ref'],
      (data.payroll || []).map((p: any) => [
        p.staff_code,
        p.staff_name,
        p.designation,
        p.period,
        p.disbursed_date,
        p.basic_pay,
        p.hra,
        p.special_allowance,
        p.gross_salary,
        p.pf_deduction,
        p.tds_deduction,
        p.other_deductions,
        p.net_salary,
        p.payment_status,
        p.transaction_ref,
      ])
    );

    const waiversSheet = buildWorksheetXml(
      'Waiver Register',
      ['Date', 'Student Code', 'Student Name', 'Class', 'Type', 'Title', 'Granted By', 'Status', 'Amount'],
      (data.waivers || []).map((w: any) => [
        w.date,
        w.student_code,
        w.student_name,
        w.class_grade,
        w.waiver_type,
        w.title,
        w.granted_by,
        w.status,
        w.amount,
      ])
    );

    const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#EEF2FF" ss:Pattern="Solid"/></Style>
 </Styles>
 ${summarySheet}
 ${receiptsSheet}
 ${expensesSheet}
 ${payrollSheet}
 ${waiversSheet}
</Workbook>`;

    const periodTag = includeAll ? 'ALL' : month;
    downloadFile(workbook, `CA-Audit-Pack-${periodTag}.xls`, 'application/vnd.ms-excel;charset=utf-8;');
    showToast('Downloaded 5-sheet CA Excel Pack (.xls)', 'success');
  };

  const handleDownloadTallyXml = () => {
    if (!data) return;
    const receiptVouchers = (data.receipts || [])
      .map((r: any) => {
        const ymd = String(r.date || '').replace(/-/g, '') || new Date().toISOString().slice(0, 10).replace(/-/g, '');
        return `<TALLYMESSAGE xmlns:UDF="TallyUDF">
 <VOUCHER VCHTYPE="Receipt" ACTION="Create">
  <DATE>${ymd}</DATE>
  <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
  <VOUCHERNUMBER>${xmlEsc(r.receipt_number)}</VOUCHERNUMBER>
  <NARRATION>${xmlEsc(`${r.student_name} (${r.student_code}) - ${r.particulars} [${r.payment_mode}]`)}</NARRATION>
  <ALLLEDGERENTRIES.LIST>
   <LEDGERNAME>${xmlEsc(r.debit_ledger)}</LEDGERNAME>
   <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
   <AMOUNT>-${r.amount.toFixed(2)}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
  <ALLLEDGERENTRIES.LIST>
   <LEDGERNAME>${xmlEsc(r.credit_ledger)}</LEDGERNAME>
   <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
   <AMOUNT>${r.amount.toFixed(2)}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
 </VOUCHER>
</TALLYMESSAGE>`;
      })
      .join('\n');

    const expenseVouchers = (data.expenses || [])
      .map((e: any) => {
        const ymd = String(e.date || '').replace(/-/g, '') || new Date().toISOString().slice(0, 10).replace(/-/g, '');
        return `<TALLYMESSAGE xmlns:UDF="TallyUDF">
 <VOUCHER VCHTYPE="Payment" ACTION="Create">
  <DATE>${ymd}</DATE>
  <VOUCHERTYPENAME>Payment</VOUCHERTYPENAME>
  <VOUCHERNUMBER>${xmlEsc(e.voucher_number)}</VOUCHERNUMBER>
  <NARRATION>${xmlEsc(`${e.party} - ${e.title} (${e.category})`)}</NARRATION>
  <ALLLEDGERENTRIES.LIST>
   <LEDGERNAME>${xmlEsc(e.debit_ledger)}</LEDGERNAME>
   <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
   <AMOUNT>-${e.amount.toFixed(2)}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
  <ALLLEDGERENTRIES.LIST>
   <LEDGERNAME>${xmlEsc(e.credit_ledger)}</LEDGERNAME>
   <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
   <AMOUNT>${e.amount.toFixed(2)}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
 </VOUCHER>
</TALLYMESSAGE>`;
      })
      .join('\n');

    const envelope = `<ENVELOPE>
 <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
 <BODY>
  <IMPORTDATA>
   <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC>
   <REQUESTDATA>
${receiptVouchers}
${expenseVouchers}
   </REQUESTDATA>
  </IMPORTDATA>
 </BODY>
</ENVELOPE>`;

    const periodTag = includeAll ? 'ALL' : month;
    downloadFile(envelope, `Tally-Vouchers-${periodTag}.xml`, 'application/xml;charset=utf-8;');
    showToast('Downloaded Tally Voucher XML (.xml)', 'success');
  };

  const s = data?.summary;

  return (
    <div className="space-y-5 pb-16 max-w-7xl mx-auto">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Receipt Register</span>
            <div className="text-2xl font-bold text-emerald-600 font-mono mt-1">
              ₹{(s?.totalReceipts || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{s?.receiptsCount || 0} paid receipts</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <IndianRupee className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-rose-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Expense Register</span>
            <div className="text-2xl font-bold text-rose-600 font-mono mt-1">
              ₹{(s?.totalExpenses || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{s?.expensesCount || 0} approved/paid vouchers</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
            <Receipt className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-teal-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Payroll &amp; TDS/PF</span>
            <div className="text-2xl font-bold text-[#0f766e] font-mono mt-1">
              ₹{(s?.totalNetPayroll || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              PF ₹{(s?.totalPf || 0).toLocaleString('en-IN')} · TDS ₹{(s?.totalTds || 0).toLocaleString('en-IN')}
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#0f766e]">
            <Wallet className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-amber-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Waiver Register</span>
            <div className="text-2xl font-bold text-amber-600 font-mono mt-1">
              ₹{(s?.totalWaivers || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{s?.waiversCount || 0} concessions</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <BadgePercent className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Period Filter & One-Click Export Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="month"
              disabled={includeAll}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none disabled:opacity-40"
            />
          </div>
          <label className="flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAll}
              onChange={(e) => setIncludeAll(e.target.checked)}
            />
            <span>All Months (Full Ledger)</span>
          </label>
          <button
            type="button"
            onClick={loadPack}
            className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={!data || loading}
            onClick={handleDownloadTallyXml}
            className="h-9 px-3.5 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-[#0f766e] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tally XML (.xml)</span>
          </button>
          <button
            type="button"
            disabled={!data || loading}
            onClick={handleDownloadMultiSheetExcel}
            className="h-9 px-4 rounded-xl bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download CA Excel Pack (.xls)</span>
          </button>
        </div>
      </div>

      {/* Register Preview Tabs */}
      <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 w-fit overflow-x-auto">
        {[
          { id: 'receipts', label: `Receipt Register (${data?.receipts?.length || 0})` },
          { id: 'expenses', label: `Expense Register (${data?.expenses?.length || 0})` },
          { id: 'payroll', label: `Payroll & TDS/PF (${data?.payroll?.length || 0})` },
          { id: 'waivers', label: `Waiver Register (${data?.waivers?.length || 0})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as RegisterTab)}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap',
              tab === t.id ? 'bg-[#0f766e] text-white' : 'text-slate-600 hover:bg-slate-50'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Table Preview */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto">
        {loading ? (
          <div className="py-14 text-center text-xs text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0f766e]" />
            <span>Compiling registers...</span>
          </div>
        ) : tab === 'receipts' ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Receipt #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Mode &amp; Ledger</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.receipts || []).length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">No receipts in this period.</td></tr>
              ) : (
                data.receipts.map((r: any, i: number) => (
                  <tr key={`${r.receipt_number}-${i}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{r.receipt_number}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{r.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{r.student_name} ({r.student_code})</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.payment_mode} → {r.debit_ledger}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">
                      ₹{r.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === 'expenses' ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Voucher #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Vendor / Party</th>
                <th className="px-4 py-3">Category &amp; Ledger</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.expenses || []).length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">No approved/paid expenses in this period.</td></tr>
              ) : (
                data.expenses.map((e: any, i: number) => (
                  <tr key={`${e.voucher_number}-${i}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{e.voucher_number}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{e.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{e.party}</td>
                    <td className="px-4 py-2.5 text-slate-600">{e.debit_ledger}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600">
                      ₹{e.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === 'payroll' ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3">Gross</th>
                <th className="px-4 py-3">PF / TDS</th>
                <th className="px-4 py-3 text-right">Net Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.payroll || []).length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">No payroll slips in this period.</td></tr>
              ) : (
                data.payroll.map((p: any, i: number) => (
                  <tr key={`${p.staff_code}-${i}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{p.staff_name} ({p.staff_code})</td>
                    <td className="px-4 py-2.5 text-slate-600">{p.period}</td>
                    <td className="px-4 py-2.5 font-mono">₹{p.gross_salary.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5 font-mono text-amber-700">
                      PF ₹{p.pf_deduction.toLocaleString('en-IN')} · TDS ₹{p.tds_deduction.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#0f766e]">
                      ₹{p.net_salary.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Waiver</th>
                <th className="px-4 py-3">Granted By</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.waivers || []).length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400">No waivers in this period.</td></tr>
              ) : (
                data.waivers.map((w: any, i: number) => (
                  <tr key={`${w.student_code}-${i}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-slate-500">{w.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{w.student_name} ({w.student_code})</td>
                    <td className="px-4 py-2.5 text-slate-700">{w.title} ({w.waiver_type})</td>
                    <td className="px-4 py-2.5 text-slate-600">{w.granted_by}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-600">
                      ₹{w.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
