'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  ArrowUpRight,
  Receipt,
  BadgePercent,
  Wallet,
  CreditCard,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface FinancePayload {
  summary: {
    totalCollected: number;
    totalDue: number;
    paidStudents: number;
    partialStudents: number;
    pendingStudents: number;
    totalStudents: number;
    totalExpenses: number;
    monthExpenses: number;
    expenseCount: number;
    totalWaived: number;
    activeWaivers: number;
    monthlyPayroll: number;
    activeStaff: number;
  };
  gradeWiseCollections: Array<{
    class_grade: string;
    student_count: number;
    collected: number;
    due: number;
  }>;
  paymentModes: Array<{ payment_mode: string; tx_count: number; amount: number }>;
  recentReceipts: Array<any>;
  topDefaulters: Array<any>;
  recentExpenses: Array<any>;
}

const formatINR = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function FinanceDashboardPage() {
  const [data, setData] = useState<FinancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/finance', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load financial overview');
      }
      setData(json);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Unable to reach finance ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && !data) {
    return (
      <div className="py-20 flex items-center justify-center text-slate-400 gap-2 text-xs font-medium">
        <Loader2 className="w-4 h-4 animate-spin text-[#0f766e]" />
        <span>Loading ledger...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-5 flex items-center justify-between text-xs text-rose-700">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const s = data?.summary;
  const totalFeeBase = (s?.totalCollected || 0) + (s?.totalDue || 0);
  const collectionPct = totalFeeBase > 0 ? Math.round(((s?.totalCollected || 0) / totalFeeBase) * 100) : 0;
  const maxModeAmount = Math.max(1, ...(data?.paymentModes.map((m) => m.amount) || [1]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link
          href="/finance/tally-export"
          className="px-3.5 py-2 rounded-xl bg-[#0f766e] hover:bg-[#115e59] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
        >
          <span>One-Click Tally / CA Export Pack</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Fees Collected</span>
            <IndianRupee className="w-3.5 h-3.5 text-[#0f766e]" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatINR(s?.totalCollected || 0)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-teal-700 font-semibold">
            <span>{collectionPct}% recovered</span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-500 font-normal">{s?.paidStudents || 0} cleared</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Outstanding Dues</span>
            <CreditCard className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatINR(s?.totalDue || 0)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {s?.pendingStudents || 0} pending accounts
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Fee Waivers</span>
            <BadgePercent className="w-3.5 h-3.5 text-[#0f766e]" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatINR(s?.totalWaived || 0)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {s?.activeWaivers || 0} active concessions
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Expenses (MTD)</span>
            <Receipt className="w-3.5 h-3.5 text-slate-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatINR(s?.monthExpenses || 0)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            Total {formatINR(s?.totalExpenses || 0)} · {s?.expenseCount || 0} vouchers
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <span>Monthly Payroll</span>
            <Wallet className="w-3.5 h-3.5 text-[#0f766e]" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatINR(s?.monthlyPayroll || 0)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500">
            {s?.activeStaff || 0} active staff
          </div>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/institution/fees"
          className="bg-white hover:border-[#0f766e]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors group"
        >
          <span>Collect Fee Counter</span>
          <ArrowUpRight className="w-4 h-4 text-[#0f766e] group-hover:translate-x-0.5 transition-transform" />
        </Link>
        <Link
          href="/finance/expenses"
          className="bg-white hover:border-[#0f766e]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors group"
        >
          <span>Record Expense Voucher</span>
          <ArrowUpRight className="w-4 h-4 text-[#0f766e] group-hover:translate-x-0.5 transition-transform" />
        </Link>
        <Link
          href="/finance/waivers"
          className="bg-white hover:border-[#0f766e]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors group"
        >
          <span>Issue Scholarship / Waiver</span>
          <ArrowUpRight className="w-4 h-4 text-[#0f766e] group-hover:translate-x-0.5 transition-transform" />
        </Link>
        <Link
          href="/institution/payroll"
          className="bg-white hover:border-[#0f766e]/40 rounded-xl border border-slate-200/80 px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors group"
        >
          <span>Run Staff Payroll</span>
          <ArrowUpRight className="w-4 h-4 text-[#0f766e] group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Class Recovery + Recent Receipts */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent Fee Receipts</h2>
              <Link href="/institution/fees" className="text-xs font-semibold text-[#0f766e] hover:underline">
                View All
              </Link>
            </div>
            {data?.recentReceipts && data.recentReceipts.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                      <th className="py-2.5 px-4 font-semibold">Receipt</th>
                      <th className="py-2.5 px-4 font-semibold">Student</th>
                      <th className="py-2.5 px-4 font-semibold">Mode</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentReceipts.slice(0, 7).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-slate-700">
                          {r.receipt_number}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-800">{r.student_name || r.student_code}</div>
                          <div className="text-[11px] text-slate-400">{r.class_grade || r.student_code}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0f766e] font-medium text-[11px]">
                            {r.payment_mode || 'Counter'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatINR(Number(r.amount_paid || 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                No fee receipts recorded yet.
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Grade-Wise Fee Recovery</h2>
              <span className="text-[11px] font-mono text-slate-500">
                {data?.gradeWiseCollections.length || 0} grades
              </span>
            </div>
            {data?.gradeWiseCollections && data.gradeWiseCollections.length > 0 ? (
              <div className="p-4 space-y-3">
                {data.gradeWiseCollections.map((g) => {
                  const total = g.collected + g.due;
                  const pct = total > 0 ? Math.round((g.collected / total) * 100) : 100;
                  return (
                    <div key={g.class_grade} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {g.class_grade}{' '}
                          <span className="text-slate-400 font-normal">({g.student_count})</span>
                        </span>
                        <span className="tabular-nums text-slate-600">
                          <strong className="text-slate-900">{formatINR(g.collected)}</strong> / {formatINR(total)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0f766e] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">No student accounts yet.</div>
            )}
          </div>
        </div>

        {/* Right 5 cols: Channel Split + Pending Dues + Expenses */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">Payment Channels</h2>
            {data?.paymentModes && data.paymentModes.length > 0 ? (
              <div className="space-y-2.5">
                {data.paymentModes.map((m) => (
                  <div key={m.payment_mode} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {m.payment_mode} <span className="text-slate-400">({m.tx_count})</span>
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">{formatINR(m.amount)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-600"
                        style={{ width: `${Math.max(4, Math.round((m.amount / maxModeAmount) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">No transactions yet.</div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Top Pending Fee Accounts</h2>
              <Link href="/institution/fees" className="text-xs font-semibold text-[#0f766e] hover:underline">
                Collect
              </Link>
            </div>
            {data?.topDefaulters && data.topDefaulters.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {data.topDefaulters.slice(0, 6).map((d) => (
                  <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{d.full_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {d.class_grade} {d.section ? `- ${d.section}` : ''} · {d.student_code}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-rose-600 tabular-nums">{formatINR(d.amount_due)}</div>
                      <div className="text-[10px] text-slate-400">{d.parent_phone || 'No phone'}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-emerald-700 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>All student fees cleared</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Recent Vouchers</h2>
              <Link href="/finance/expenses" className="text-xs font-semibold text-[#0f766e] hover:underline">
                Manage
              </Link>
            </div>
            {data?.recentExpenses && data.recentExpenses.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {data.recentExpenses.slice(0, 5).map((e) => (
                  <div key={e.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{e.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {e.category} · {e.voucher_number}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-bold text-slate-900 tabular-nums">
                      {formatINR(e.amount)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-400">No expense vouchers logged.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
