'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  History,
  IndianRupee,
  Landmark,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

interface AnalysisData {
  summary: {
    todayTotal: number;
    todayCash: number;
    todayBank: number;
    totalCollected: number;
    totalBankIn: number;
    totalCashIn: number;
    totalPendingDues: number;
    defaultersCount: number;
    totalOutflow: number;
    totalExpenseOutflow: number;
    totalPayrollOutflow: number;
    netPosition: number;
    pendingApprovalCount: number;
    pendingApprovalAmount: number;
    approvedAwaitingPayCount: number;
    totalWaiversGranted: number;
  };
  approvalsQueue: {
    id: string;
    voucher_number: string;
    category: string;
    title: string;
    vendor_name: string | null;
    amount: number;
    payment_mode: string;
    expense_date: string;
    status: string;
    reference_no: string | null;
    notes: string | null;
    recorded_by_name: string | null;
    approved_by: string | null;
  }[];
  spendByCategory: { category: string; amount: number }[];
  waivers: {
    id: string;
    student_code: string;
    student_name: string;
    waiver_type: string;
    title: string;
    amount: number;
    applied_by_name: string | null;
    applied_at: string;
  }[];
  ledgerHistory: {
    id: string;
    direction: 'IN' | 'OUT';
    reference: string;
    party: string;
    category: string;
    mode: string;
    amount: number;
    status: string;
    initiatedBy: string;
    approvedBy: string;
    timestamp: string;
  }[];
}

export default function PrincipalAnalysisPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AnalysisData | null>(null);
  const [tab, setTab] = useState<'control' | 'history'>('control');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAnalysis = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/analysis', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setData(json as AnalysisData);
      } else {
        showToast(json.error || 'Failed to load financial analysis', 'error');
      }
    } catch {
      showToast('Failed to load financial analysis', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVoucherDecision = async (id: string, status: 'APPROVED' | 'PAID' | 'REJECTED') => {
    try {
      setBusyId(id);
      const res = await fetch('/api/institution/finance/expenses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Action failed');
      }
      showToast(
        status === 'PAID'
          ? 'Payout confirmed and recorded.'
          : status === 'APPROVED'
            ? 'Voucher approved for payout.'
            : 'Voucher rejected.',
        'success'
      );
      await loadAnalysis();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.ledgerHistory ?? []).filter((row) => {
      if (historyFilter !== 'ALL' && row.direction !== historyFilter) return false;
      if (!q) return true;
      return (
        row.party.toLowerCase().includes(q) ||
        row.reference.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.initiatedBy.toLowerCase().includes(q)
      );
    });
  }, [data?.ledgerHistory, historyFilter, search]);

  const handleExportCsv = () => {
    const headers = ['Direction', 'Reference', 'Party', 'Category', 'Mode', 'Amount (INR)', 'Status', 'Initiated By', 'Approved By', 'Date'];
    const rows = filteredHistory.map((r) => [
      r.direction,
      r.reference,
      `"${r.party}"`,
      r.category,
      r.mode,
      r.amount,
      r.status,
      `"${r.initiatedBy}"`,
      `"${r.approvedBy}"`,
      r.timestamp ? new Date(r.timestamp).toISOString().slice(0, 10) : '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `money_ledger_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Money ledger exported.', 'success');
  };

  const summary = data?.summary;
  const maxCategorySpend = Math.max(1, ...(data?.spendByCategory ?? []).map((c) => c.amount));

  if (loading && !data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/90 p-12 flex items-center justify-center gap-2.5 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#185adb]" />
        <span>Loading campus money control...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-16">
      {/* 1. MONEY CONTROL KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Collected Today</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            ₹{(summary?.todayTotal ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            Bank ₹{(summary?.todayBank ?? 0).toLocaleString('en-IN')} · Cash ₹
            {(summary?.todayCash ?? 0).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Expected in Bank</span>
            <Landmark className="w-4 h-4 text-[#185adb]" />
          </div>
          <div className="text-2xl font-bold text-[#185adb] tabular-nums mt-1.5">
            ₹{(summary?.totalBankIn ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            Pending Dues: ₹{(summary?.totalPendingDues ?? 0).toLocaleString('en-IN')} (
            {summary?.defaultersCount ?? 0})
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Approved Outflow</span>
            <Wallet className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            ₹{(summary?.totalOutflow ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            Vendors ₹{(summary?.totalExpenseOutflow ?? 0).toLocaleString('en-IN')} · Payroll ₹
            {(summary?.totalPayrollOutflow ?? 0).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Pending Approval</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
            {summary?.pendingApprovalCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
            ₹{(summary?.pendingApprovalAmount ?? 0).toLocaleString('en-IN')} awaiting sign-off
          </div>
        </div>
      </div>

      {/* 2. PRINCIPAL PAYMENT APPROVAL QUEUE (Main Maker-Checker Container) */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#185adb]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Principal Payment Approval Queue
            </h2>
            <span className="px-2 py-0.5 rounded-md text-[10.5px] font-mono font-semibold bg-amber-50 text-amber-800">
              {(data?.approvalsQueue ?? []).length} Pending / Approved
            </span>
          </div>

          <button
            type="button"
            onClick={() => void loadAnalysis()}
            disabled={loading}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200/70 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pl-5 pr-3">Voucher</th>
                <th className="py-2.5 px-3">Vendor / Purpose</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Initiated By</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Principal Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.approvalsQueue ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-500 mb-1.5" />
                    No outgoing payments awaiting your approval.
                  </td>
                </tr>
              ) : (
                (data?.approvalsQueue ?? []).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pl-5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {v.voucher_number}
                      <span className="block text-[10.5px] font-normal text-slate-400">
                        {v.expense_date}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{v.vendor_name || v.title}</div>
                      {v.vendor_name && (
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">{v.title}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{v.category}</td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {v.recorded_by_name || 'Finance Desk'}
                    </td>
                    <td className="py-3 px-3 font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      ₹{v.amount.toLocaleString('en-IN')}
                      <span className="block text-[10.5px] font-normal text-slate-400">
                        {v.payment_mode}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[11px] font-semibold',
                          v.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-sky-50 text-[#185adb]'
                        )}
                      >
                        {v.status === 'PENDING' ? 'Awaiting Approval' : 'Approved (Unpaid)'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {v.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={busyId === v.id}
                            onClick={() => void handleVoucherDecision(v.id, 'APPROVED')}
                            className="h-7 px-2.5 rounded-md bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === v.id}
                          onClick={() => void handleVoucherDecision(v.id, 'PAID')}
                          className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Confirm Paid</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === v.id}
                          onClick={() => void handleVoucherDecision(v.id, 'REJECTED')}
                          className="h-7 px-2.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. SUB-TABS: MONEY BREAKDOWN VS FULL IN/OUT HISTORY */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('control')}
              className={cn(
                'h-7 px-3 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                tab === 'control'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Reconciliation &amp; Outflow Breakdown</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={cn(
                'h-7 px-3 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                tab === 'history'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <History className="w-3.5 h-3.5" />
              <span>Money In &amp; Out History ({filteredHistory.length})</span>
            </button>
          </div>

          {tab === 'history' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search party, ref, category..."
                  className="h-8 pl-8 pr-3 w-52 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#185adb]"
                />
              </div>

              <div className="inline-flex items-center h-8 gap-0.5 bg-slate-100 p-0.5 rounded-lg text-xs">
                {(['ALL', 'IN', 'OUT'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setHistoryFilter(dir)}
                    className={cn(
                      'h-7 px-2.5 rounded-md cursor-pointer transition-colors',
                      historyFilter === dir
                        ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {dir === 'ALL' ? 'All' : dir === 'IN' ? 'Money In' : 'Money Out'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="h-8 px-2.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#185adb] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          )}
        </div>

        {tab === 'control' ? (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Cash vs Bank & Net Position */}
            <div className="lg:col-span-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cash &amp; Bank Accountability
              </h3>
              <div className="rounded-xl border border-slate-200/80 divide-y divide-slate-100 text-xs">
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600">Total Collected (All-Time)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₹{(summary?.totalCollected ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600">Bank / UPI / Razorpay Inflow</span>
                  <span className="font-semibold text-[#185adb] tabular-nums">
                    ₹{(summary?.totalBankIn ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600">Counter Cash Inflow</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    ₹{(summary?.totalCashIn ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between">
                  <span className="text-slate-600">Fee Waivers / Concessions Granted</span>
                  <span className="font-semibold text-amber-700 tabular-nums">
                    ₹{(summary?.totalWaiversGranted ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between bg-slate-50/70">
                  <span className="font-semibold text-slate-900">Net Cash / Bank Position</span>
                  <span
                    className={cn(
                      'font-bold tabular-nums',
                      (summary?.netPosition ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    )}
                  >
                    ₹{(summary?.netPosition ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Spend by Category */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Outflow by Category (Approved &amp; Paid)
                </h3>
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
              </div>

              {(data?.spendByCategory ?? []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-slate-100 rounded-xl">
                  No approved expenses or payroll disbursements yet.
                </div>
              ) : (
                <div className="space-y-3 border border-slate-200/80 rounded-xl p-4">
                  {(data?.spendByCategory ?? []).map((item) => {
                    const pct = Math.max(6, Math.round((item.amount / maxCategorySpend) * 100));
                    return (
                      <div key={item.category} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-800">{item.category}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            ₹{item.amount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-rose-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* MONEY IN & OUT HISTORY TABLE */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/70 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Party / Student / Vendor</th>
                  <th className="py-2.5 px-3">Category · Mode</th>
                  <th className="py-2.5 px-3">Initiated / Approved</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No money movement records match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 pl-5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {row.timestamp
                          ? new Date(row.timestamp).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {row.direction === 'IN' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-emerald-50 text-emerald-700">
                            <ArrowDownLeft className="w-3 h-3" />
                            IN
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-rose-50 text-rose-700">
                            <ArrowUpRight className="w-3 h-3" />
                            OUT
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {row.reference}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{row.party}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {row.category} · <span className="font-mono text-[11px]">{row.mode}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {row.initiatedBy} → <span className="font-medium text-slate-800">{row.approvedBy}</span>
                      </td>
                      <td
                        className={cn(
                          'py-2.5 pl-3 pr-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap',
                          row.direction === 'IN' ? 'text-emerald-700' : 'text-rose-700'
                        )}
                      >
                        {row.direction === 'IN' ? '+' : '-'}₹{row.amount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
