'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  History,
  IndianRupee,
  Landmark,
  Loader2,
  MessageSquareWarning,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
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
    activeStudents: number;
    activeStaff: number;
    collectionRate: number;
    attendanceRate: number;
    attPresent: number;
    attTotal: number;
    attLatestDate: string | null;
    totalOutflow: number;
    totalExpenseOutflow: number;
    totalPayrollOutflow: number;
    netPosition: number;
    pendingApprovalCount: number;
    pendingApprovalAmount: number;
    approvedAwaitingPayCount: number;
    pendingLeavesCount: number;
    openGrievancesCount: number;
    pendingHandoversCount?: number;
    totalSignOffs: number;
    totalWaiversGranted: number;
  };
  monthlyCashflow: { key: string; label: string; inflow: number; outflow: number }[];
  topDefaulters: {
    id: string;
    student_code: string;
    full_name: string;
    class_grade: string | null;
    section: string | null;
    fee_amount_due: number;
    fee_amount_paid: number;
  }[];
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
  pendingLeaves: {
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
  }[];
  openGrievances: {
    id: string;
    ticket_number: string | null;
    reporter_name: string | null;
    reporter_type: string | null;
    category: string | null;
    priority: string | null;
    subject: string;
    status: string;
    created_at: string;
  }[];
  pendingHandovers?: {
    id: string;
    handover_date: string;
    expected_cash: number;
    expected_bank: number;
    counted_cash: number;
    variance: number;
    bank_deposit_ref: string | null;
    deposited_to: string | null;
    clerk_notes: string | null;
    submitted_by_name: string | null;
    status: string;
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
  const [tab, setTab] = useState<'overview' | 'approvals' | 'treasury' | 'history'>('overview');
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
        showToast(json.error || 'Failed to load executive analysis', 'error');
      }
    } catch {
      showToast('Failed to load executive analysis', 'error');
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
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(
        status === 'APPROVED'
          ? 'Voucher approved for payout.'
          : status === 'PAID'
          ? 'Payment confirmed & bank outflow recorded.'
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

  const handleLeaveDecision = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      setBusyId(id);
      const res = await fetch('/api/institution/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'leave_decision', id, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message || 'Leave updated.', 'success');
      await loadAnalysis();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTicketDecision = async (id: string, status: 'IN_PROGRESS' | 'RESOLVED') => {
    try {
      setBusyId(id);
      const res = await fetch('/api/institution/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ticket_decision', id, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message || 'Ticket updated.', 'success');
      await loadAnalysis();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleHandoverDecision = async (id: string, status: 'VERIFIED' | 'FLAGGED') => {
    try {
      setBusyId(id);
      const res = await fetch('/api/institution/fees/handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_handover', id, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      showToast(json.message || 'Handover updated.', 'success');
      await loadAnalysis();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filteredHistory = useMemo(() => {
    const list = data?.ledgerHistory || [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (historyFilter !== 'ALL' && item.direction !== historyFilter) return false;
      if (!q) return true;
      return (
        item.reference.toLowerCase().includes(q) ||
        item.party.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.initiatedBy.toLowerCase().includes(q)
      );
    });
  }, [data?.ledgerHistory, historyFilter, search]);

  const handleExportCsv = () => {
    const headers = ['Direction', 'Reference', 'Party', 'Category', 'Mode', 'Amount', 'Status', 'Initiated By', 'Approved By', 'Date'];
    const rows = filteredHistory.map((h) => [
      h.direction,
      h.reference,
      `"${h.party.replace(/"/g, '""')}"`,
      h.category,
      h.mode,
      h.amount,
      h.status,
      h.initiatedBy,
      h.approvedBy,
      h.timestamp.slice(0, 10),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `principal-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="min-h-[340px] flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200/90 text-xs font-medium text-slate-600 shadow-xs">
          <Loader2 className="w-4 h-4 animate-spin text-[#185adb]" />
          <span>Loading executive intelligence...</span>
        </div>
      </div>
    );
  }

  const s = data?.summary;
  const maxMonthVal = Math.max(
    1,
    ...(data?.monthlyCashflow || []).flatMap((m) => [m.inflow, m.outflow])
  );
  const maxCatSpend = Math.max(1, ...(data?.spendByCategory || []).map((c) => c.amount));

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto">
      {/* 1. Executive Pulse Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Net Position</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <IndianRupee className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={cn('text-2xl font-bold mt-1.5 font-mono', (s?.netPosition || 0) >= 0 ? 'text-slate-900' : 'text-rose-600')}>
            ₹{(s?.netPosition || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Today: ₹{(s?.todayTotal || 0).toLocaleString('en-IN')} • Out: ₹{(s?.totalOutflow || 0).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-sky-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Fee Collection</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Landmark className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#185adb] mt-1.5 font-mono">
            {s?.collectionRate ?? 0}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Pending Dues: ₹{(s?.totalPendingDues || 0).toLocaleString('en-IN')} ({s?.defaultersCount || 0})
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Campus Attendance</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 font-mono">
            {s?.attTotal ? `${s.attendanceRate}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {s?.attTotal ? `${s.attPresent}/${s.attTotal} present` : `${s?.activeStudents || 0} students`} • {s?.activeStaff || 0} staff
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-amber-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Pending Sign-Offs</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-1.5 font-mono">
            {s?.totalSignOffs || 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {(s?.pendingApprovalCount || 0) + (s?.approvedAwaitingPayCount || 0)} vouchers • {s?.pendingLeavesCount || 0} leaves • {s?.openGrievancesCount || 0} tickets
          </div>
        </div>
      </div>

      {/* 2. Executive Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 w-fit overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview & Trends', icon: BarChart3 },
            {
              id: 'approvals',
              label: `Approvals (${s?.totalSignOffs || 0})`,
              icon: ShieldCheck,
            },
            { id: 'treasury', label: 'Money & Bank Control', icon: CreditCard },
            { id: 'history', label: `Ledger (${data?.ledgerHistory.length || 0})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as any)}
                className={cn(
                  'px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap',
                  tab === t.id ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={loadAnalysis}
          disabled={loading}
          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          <span>Refresh</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: OVERVIEW & TRENDS                                  */}
      {/* ========================================================= */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* 6-Month Cashflow Trajectory */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-bold text-slate-900">6-Month Cashflow (Inflow vs Outflow)</h3>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#185adb]" /> Inflow
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Outflow
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-3 pt-2 items-end h-48 border-b border-slate-100 pb-3">
              {(data?.monthlyCashflow || []).map((m) => {
                const inPct = Math.round((m.inflow / maxMonthVal) * 100);
                const outPct = Math.round((m.outflow / maxMonthVal) * 100);
                return (
                  <div key={m.key} className="flex flex-col items-center h-full justify-end gap-1.5">
                    <div className="w-full flex items-end justify-center gap-1.5 flex-1">
                      <div
                        title={`Inflow: ₹${m.inflow.toLocaleString('en-IN')}`}
                        style={{ height: `${Math.max(m.inflow > 0 ? 8 : 2, inPct)}%` }}
                        className="w-4 sm:w-5 rounded-t-md bg-[#185adb] transition-all"
                      />
                      <div
                        title={`Outflow: ₹${m.outflow.toLocaleString('en-IN')}`}
                        style={{ height: `${Math.max(m.outflow > 0 ? 8 : 2, outPct)}%` }}
                        className="w-4 sm:w-5 rounded-t-md bg-rose-500 transition-all"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600">{m.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Total Collected</div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  ₹{(s?.totalCollected || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Total Outflow</div>
                <div className="font-mono font-bold text-rose-600 mt-0.5">
                  ₹{(s?.totalOutflow || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <div className="text-[11px] text-slate-500">Waivers Granted</div>
                <div className="font-mono font-bold text-amber-600 mt-0.5">
                  ₹{(s?.totalWaiversGranted || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          {/* Risk & Attention Radar */}
          <div className="lg:col-span-5 space-y-4">
            {/* Top Fee Defaulters */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Top Pending Fee Dues</h3>
                <Link href="/institution/fees" className="text-[11px] font-semibold text-[#185adb] hover:underline">
                  Open Fees →
                </Link>
              </div>
              {(data?.topDefaulters.length || 0) === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">All active students cleared.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data?.topDefaulters.map((d) => (
                    <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{d.full_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {d.student_code} • {d.class_grade || '—'}{d.section ? `-${d.section}` : ''}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-rose-600 shrink-0">
                        ₹{d.fee_amount_due.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Open Grievances */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Active Campus Grievances</h3>
                <Link href="/institution/grievances" className="text-[11px] font-semibold text-[#185adb] hover:underline">
                  View All →
                </Link>
              </div>
              {(data?.openGrievances.length || 0) === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">No open grievances.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data?.openGrievances.slice(0, 4).map((g) => (
                    <div key={g.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{g.subject}</div>
                        <div className="text-[11px] text-slate-500">
                          {g.reporter_name || 'Campus User'} • {g.category || 'General'}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                        {g.priority || g.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: PRINCIPAL APPROVALS & SIGN-OFFS                    */}
      {/* ========================================================= */}
      {tab === 'approvals' && (
        <div className="space-y-5">
          {/* A. Finance Expense & Vendor Vouchers */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-bold text-slate-900">Vendor &amp; Expense Payout Sign-Offs</h3>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                {data?.approvalsQueue.length || 0} Awaiting Action
              </span>
            </div>

            {!data?.approvalsQueue.length ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-1.5" />
                No expense vouchers awaiting Principal approval.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                      <th className="py-2.5 px-4">Voucher</th>
                      <th className="py-2.5 px-4">Vendor / Purpose</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Initiated By</th>
                      <th className="py-2.5 px-4">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Principal Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {data.approvalsQueue.map((v) => {
                      const isBusy = busyId === v.id;
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            {v.voucher_number}
                            <div className="text-[10px] font-normal text-slate-400">{v.expense_date}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{v.vendor_name || v.title}</div>
                            {v.vendor_name && <div className="text-[11px] text-slate-500">{v.title}</div>}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{v.category}</td>
                          <td className="py-3 px-4 text-slate-600">{v.recorded_by_name || 'Finance'}</td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            ₹{v.amount.toLocaleString('en-IN')}
                            <div className="text-[10px] font-normal text-slate-400">{v.payment_mode}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                                v.status === 'PENDING'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-sky-50 text-[#185adb] border-sky-200'
                              )}
                            >
                              {v.status === 'PENDING' ? 'Awaiting Approval' : 'Approved (Unpaid)'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {v.status === 'PENDING' && (
                                <button
                                  disabled={isBusy}
                                  onClick={() => handleVoucherDecision(v.id, 'APPROVED')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}
                              <button
                                disabled={isBusy}
                                onClick={() => handleVoucherDecision(v.id, 'PAID')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirm Paid</span>
                              </button>
                              <button
                                disabled={isBusy}
                                onClick={() => handleVoucherDecision(v.id, 'REJECTED')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* B. End-of-Day Cash Handover Sign-Offs */}
          {(data?.pendingHandovers?.length || 0) > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">End-of-Day Cash Handover Verification</h3>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                  {data?.pendingHandovers?.length} Pending Review
                </span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {data?.pendingHandovers?.map((h) => {
                  const isBusy = busyId === h.id;
                  return (
                    <div key={h.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-slate-900">
                          {h.handover_date} · {h.submitted_by_name || 'Finance Desk'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          Expected: ₹{h.expected_cash.toLocaleString('en-IN')} · Counted: ₹{h.counted_cash.toLocaleString('en-IN')} ·{' '}
                          <span className={h.variance === 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                            Variance: {h.variance > 0 ? '+' : ''}₹{h.variance.toLocaleString('en-IN')}
                          </span>
                          {h.bank_deposit_ref ? ` · Ref: ${h.bank_deposit_ref}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          disabled={isBusy}
                          onClick={() => handleHandoverDecision(h.id, 'VERIFIED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Verify
                        </button>
                        <button
                          disabled={isBusy}
                          onClick={() => handleHandoverDecision(h.id, 'FLAGGED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Flag
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* C. Staff & Campus Leave Approvals + Open Grievances */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarCheck2 className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">Pending Leave Requests</h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {data?.pendingLeaves.length || 0} pending
                </span>
              </div>
              {!data?.pendingLeaves.length ? (
                <div className="py-8 text-center text-xs text-slate-400">No pending leave applications.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.pendingLeaves.map((lv) => {
                    const isBusy = busyId === lv.id;
                    return (
                      <div key={lv.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 truncate">{lv.applicant_name}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                              {lv.applicant_type}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {lv.leave_type} • {lv.start_date} to {lv.end_date} ({lv.days_count}d)
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">{lv.reason}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            disabled={isBusy}
                            onClick={() => handleLeaveDecision(lv.id, 'APPROVED')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={isBusy}
                            onClick={() => handleLeaveDecision(lv.id, 'REJECTED')}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquareWarning className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">Grievances &amp; Escalations</h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {data?.openGrievances.length || 0} open
                </span>
              </div>
              {!data?.openGrievances.length ? (
                <div className="py-8 text-center text-xs text-slate-400">No unresolved campus grievances.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.openGrievances.map((t) => {
                    const isBusy = busyId === t.id;
                    return (
                      <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{t.subject}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {t.ticket_number || 'Ticket'} • {t.reporter_name || 'Campus'} • {t.category || 'General'}
                          </div>
                        </div>
                        <button
                          disabled={isBusy}
                          onClick={() => handleTicketDecision(t.id, 'RESOLVED')}
                          className="px-3 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          Resolve
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: MONEY & BANK CONTROL                               */}
      {/* ========================================================= */}
      {tab === 'treasury' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Cash &amp; Bank Accountability
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Collected Today (Bank / Cash)</span>
                  <span className="font-mono font-bold text-slate-900">
                    ₹{(s?.todayBank || 0).toLocaleString('en-IN')} / ₹{(s?.todayCash || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Total Collected (All-Time)</span>
                  <span className="font-mono font-bold text-slate-900">
                    ₹{(s?.totalCollected || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Bank / UPI / Razorpay Inflow</span>
                  <span className="font-mono font-semibold text-[#185adb]">
                    ₹{(s?.totalBankIn || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Counter Cash Inflow</span>
                  <span className="font-mono font-semibold text-slate-900">
                    ₹{(s?.totalCashIn || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600">Approved Outflow (Vendors + Payroll)</span>
                  <span className="font-mono font-semibold text-rose-600">
                    ₹{(s?.totalOutflow || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="font-bold text-slate-900">Net Cash / Bank Position</span>
                  <span className={cn('font-mono font-bold', (s?.netPosition || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                    ₹{(s?.netPosition || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Outflow by Category
                </h3>
                <Building2 className="w-4 h-4 text-slate-400" />
              </div>
              {!data?.spendByCategory.length ? (
                <div className="py-10 text-center text-xs text-slate-400">No approved outflows yet.</div>
              ) : (
                <div className="space-y-3">
                  {data.spendByCategory.map((c) => {
                    const pct = Math.max(4, Math.round((c.amount / maxCatSpend) * 100));
                    return (
                      <div key={c.category} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800">{c.category}</span>
                          <span className="font-mono font-bold text-slate-900">
                            ₹{c.amount.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-rose-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Fee Waivers & Concessions Audit */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Fee Waivers &amp; Concessions Log</h3>
              <span className="text-xs font-mono font-bold text-amber-600">
                Total: ₹{(s?.totalWaiversGranted || 0).toLocaleString('en-IN')}
              </span>
            </div>
            {!data?.waivers.length ? (
              <div className="py-8 text-center text-xs text-slate-400">No fee waivers recorded.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Waiver</th>
                      <th className="py-2.5 px-4">Granted By</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.waivers.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {w.student_name} <span className="font-mono text-slate-400">({w.student_code})</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{w.title} ({w.waiver_type})</td>
                        <td className="py-2.5 px-4 text-slate-500">{w.applied_by_name || 'Admin'}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-600">
                          ₹{w.amount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: UNIFIED MONEY IN & OUT LEDGER                      */}
      {/* ========================================================= */}
      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(['ALL', 'IN', 'OUT'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setHistoryFilter(f)}
                  className={cn(
                    'px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer',
                    historyFilter === f
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  )}
                >
                  {f === 'ALL' ? 'All Transactions' : f === 'IN' ? 'Money In' : 'Money Out'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search reference, party..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-52 focus:outline-none focus:border-[#185adb]"
                />
              </div>
              <button
                onClick={handleExportCsv}
                className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Reference</th>
                  <th className="py-2.5 px-4">Party / Description</th>
                  <th className="py-2.5 px-4">Category &amp; Mode</th>
                  <th className="py-2.5 px-4">Initiated / Approved</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No transactions match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        {h.direction === 'IN' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ArrowDownLeft className="w-3 h-3" /> In
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <ArrowUpRight className="w-3 h-3" /> Out
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                        {h.reference}
                        <div className="text-[10px] font-normal text-slate-400">
                          {h.timestamp ? h.timestamp.slice(0, 10) : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{h.party}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {h.category} <span className="text-[10px] text-slate-400 font-mono">• {h.mode}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        <div>{h.initiatedBy}</div>
                        <div className="text-[10px] text-slate-400">{h.approvedBy}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {h.status}
                        </span>
                      </td>
                      <td
                        className={cn(
                          'py-2.5 px-4 text-right font-mono font-bold',
                          h.direction === 'IN' ? 'text-emerald-600' : 'text-rose-600'
                        )}
                      >
                        {h.direction === 'IN' ? '+' : '-'}₹{h.amount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
