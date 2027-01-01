'use client';

import { calculateSaasTotals, formatINR } from '@/lib/billing-math';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  History,
  IndianRupee,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Institution } from '@/types';
import { useToast } from '@/context/ToastContext';
import { cn, getInstitutionCredentialEmail } from '@/lib/utils';
import { TaxInvoiceModal, TaxInvoiceData } from '../TaxInvoiceModal';
import { SetBillingModal, ADDON_MODULES } from '../SetBillingModal';

interface PaymentsViewProps {
  institutions: Institution[];
}

interface BillingHistoryRow {
  id: string;
  institutionId: string;
  institutionName: string;
  institutionSlug: string;
  institutionEmail: string;
  invoiceNumber: string;
  amount: number;
  status: string;
  billingDate: string | null;
  dueDate: string | null;
  paidAt: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ institutions }) => {
  const { success, info } = useToast();

  const [activeTab, setActiveTab] = useState<'ledger' | 'history'>('ledger');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<TaxInvoiceData | null>(null);
  const [selectedInstForBilling, setSelectedInstForBilling] = useState<Institution | null>(null);

  const [historyRows, setHistoryRows] = useState<BillingHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHistory = async () => {
    try {
      setHistoryLoading(true);
      const res = await fetch('/api/superadmin/billing-history', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && Array.isArray(json.history)) {
        setHistoryRows(json.history);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const invoiceList: TaxInvoiceData[] = useMemo(() => {
    if (institutions.length === 0) return [];

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthStart = new Date(currentYear, currentMonth, 1);
    const monthEnd = new Date(currentYear, currentMonth + 1, 0);

    const formattedMonthStart = monthStart.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const formattedMonthEnd = monthEnd.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const dynamicBillingPeriod = `${formattedMonthStart} – ${formattedMonthEnd}`;

    return institutions.map((inst, idx) => {
      const parsedNotes = inst.metadata ?? {};
      const invNum = `INV-${currentYear}-${String(idx + 1).padStart(3, '0')}`;
      const studentCount = inst.student_count || 0;
      const staffCount = inst.staff_count || 0;
      const perStudent = parseFloat(inst.per_student_fee?.toString() || '0');
      const baseFee = parseFloat(inst.base_fee?.toString() || '0');
      const staffRate = parseFloat(parsedNotes.staff_rate?.toString() || '0');
      const billingCycle = inst.billing_cycle || parsedNotes.billing_cycle || 'monthly';

      const rawAddonIds = Array.isArray(parsedNotes.active_addons) ? parsedNotes.active_addons : [];
      const activeAddonDetails = rawAddonIds
        .map((id: string) => {
          const mod = ADDON_MODULES.find((m) => m.id === id);
          return mod ? { id: mod.id, name: mod.name, price: mod.price } : null;
        })
        .filter(Boolean) as { id: string; name: string; price: number }[];

      const studentSubtotal = studentCount * perStudent;
      const freeStaff = Math.floor(studentCount / 20);
      const chargeableStaff = Math.max(0, staffCount - freeStaff);
      const staffSubtotal = chargeableStaff * staffRate;
      const addonsSubtotal = activeAddonDetails.reduce((sum, a) => sum + a.price, 0);
      const grossMonthly = studentSubtotal + staffSubtotal + baseFee + addonsSubtotal;
      const isAnnual = billingCycle === 'annual';
      const calculatedSubscriptionFee = calculateSaasTotals(grossMonthly, isAnnual ? 0.85 : 1).monthlyTotal;

      const rawStoredFee = parseFloat(inst.monthly_fee?.toString() || '0');
      const finalAmount = rawStoredFee > 0 ? rawStoredFee : calculatedSubscriptionFee;

      const issueDate = inst.last_paid_at
        ? new Date(inst.last_paid_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : inst.created_at
          ? new Date(inst.created_at).toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : formattedMonthStart;

      const dueDate = inst.next_due_date
        ? new Date(inst.next_due_date).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : formattedMonthEnd;

      return {
        institutionId: inst.id,
        invoiceNumber: invNum,
        issueDate,
        dueDate,
        institutionName: inst.name,
        institutionDomain: inst.domain || `${inst.slug}.alphaeduhub.in`,
        institutionLocation:
          inst.location || (inst.city ? `${inst.city}, ${inst.state}` : 'Institutional Hub'),
        institutionEmail: getInstitutionCredentialEmail(inst),
        studentCount,
        perStudentFee: perStudent,
        baseFee,
        staffCount,
        staffRate,
        activeAddons: rawAddonIds,
        activeAddonDetails,
        billingCycle,
        totalAmount: finalAmount,
        status: (inst.payment_status as any) || 'paid',
        paymentId: parsedNotes.razorpay_payment_id || `pay_rzp_${inst.id.slice(0, 8)}`,
        billingPeriod: dynamicBillingPeriod,
      };
    });
  }, [institutions]);

  const totalCollected = useMemo(
    () =>
      historyRows.length > 0
        ? historyRows
            .filter((h) => h.status === 'paid')
            .reduce((sum, h) => sum + Number(h.amount || 0), 0)
        : invoiceList
            .filter((inv) => inv.status === 'paid')
            .reduce((sum, inv) => sum + inv.totalAmount, 0),
    [historyRows, invoiceList]
  );

  const totalMonthlyMRR = useMemo(
    () => invoiceList.reduce((sum, inv) => sum + inv.totalAmount, 0),
    [invoiceList]
  );

  const overdueTotal = useMemo(
    () =>
      invoiceList
        .filter((inv) => inv.status === 'overdue')
        .reduce((sum, inv) => sum + inv.totalAmount, 0),
    [invoiceList]
  );

  const overdueCount = useMemo(
    () => invoiceList.filter((inv) => inv.status === 'overdue').length,
    [invoiceList]
  );

  const nextBillingCycle = useMemo(() => {
    const dates = institutions
      .filter((i) => i.next_due_date)
      .map((i) => new Date(i.next_due_date!).getTime())
      .filter((t) => !isNaN(t));
    if (dates.length > 0) {
      const earliest = new Date(Math.min(...dates));
      return earliest.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [institutions]);

  const filteredInvoices = useMemo(() => {
    const q = search.toLowerCase().trim();
    return invoiceList.filter((inv) => {
      const matchesSearch =
        q === '' ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.institutionName.toLowerCase().includes(q) ||
        (inv.paymentId && inv.paymentId.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [invoiceList, search, statusFilter]);

  const filteredHistory = useMemo(() => {
    const q = search.toLowerCase().trim();
    return historyRows.filter((row) => {
      if (!q) return true;
      return (
        row.institutionName.toLowerCase().includes(q) ||
        row.invoiceNumber.toLowerCase().includes(q) ||
        (row.razorpayPaymentId && row.razorpayPaymentId.toLowerCase().includes(q)) ||
        row.institutionEmail.toLowerCase().includes(q)
      );
    });
  }, [historyRows, search]);

  const handleExport = (format: 'json' | 'csv' = 'csv') => {
    if (format === 'json') {
      const payload = {
        title: 'Alpha Edu Hub Revenue & Payment Ledger',
        exportedAt: new Date().toISOString(),
        totalCollected,
        activeMRR: totalMonthlyMRR,
        invoices: filteredInvoices,
        paymentHistory: filteredHistory,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `billing_ledger_${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } else {
      const headers = ['Invoice #', 'Client', 'Amount (INR)', 'Status', 'Paid / Issue Date', 'Ref ID'];
      const rows =
        activeTab === 'history'
          ? filteredHistory.map((h) => [
              h.invoiceNumber,
              `"${h.institutionName}"`,
              h.amount,
              h.status,
              h.paidAt ? new Date(h.paidAt).toISOString().slice(0, 10) : '',
              h.razorpayPaymentId || h.razorpayOrderId || 'N/A',
            ])
          : filteredInvoices.map((i) => [
              i.invoiceNumber,
              `"${i.institutionName}"`,
              i.totalAmount,
              i.status,
              i.issueDate,
              i.paymentId || 'N/A',
            ]);
      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `revenue_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    }
    success('Ledger exported.');
  };

  const openHistoryInvoice = (row: BillingHistoryRow) => {
    const matched = invoiceList.find((i) => i.institutionId === row.institutionId);
    if (matched) {
      setSelectedInvoiceForModal({
        ...matched,
        invoiceNumber: row.invoiceNumber || matched.invoiceNumber,
        totalAmount: row.amount > 0 ? row.amount : matched.totalAmount,
        paymentId: row.razorpayPaymentId || matched.paymentId,
        issueDate: row.paidAt
          ? new Date(row.paidAt).toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : matched.issueDate,
        status: (row.status as any) || matched.status,
      });
    }
  };

  return (
    <div className="space-y-5 pb-16">
      {/* 1. COMPACT KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
              Total Collected
            </span>
            <span className="text-2xl font-bold text-slate-900 tabular-nums block mt-1">
              ₹{formatINR(totalCollected)}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <IndianRupee className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
              Active MRR
            </span>
            <span className="text-2xl font-bold text-[#185adb] tabular-nums block mt-1">
              ₹{formatINR(totalMonthlyMRR)}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
              Next Cycle
            </span>
            <span className="text-lg font-bold text-slate-900 tabular-nums block mt-1.5">
              {nextBillingCycle}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between">
          <div>
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
              Overdue ({overdueCount})
            </span>
            <span className="text-2xl font-bold text-slate-900 tabular-nums block mt-1">
              ₹{formatINR(overdueTotal)}
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
            <CreditCard className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 2. MAIN REVENUE CONTAINER */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {/* Primary Tabs */}
          <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={cn(
                'h-7 px-3 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                activeTab === 'ledger'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Invoices &amp; Contracts ({filteredInvoices.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={cn(
                'h-7 px-3 rounded-md font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <History className="w-3.5 h-3.5" />
              <span>Payment History ({filteredHistory.length})</span>
            </button>
          </div>

          {/* Search, Filters & Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search client, invoice #..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 pr-3 w-48 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#185adb]"
              />
            </div>

            {activeTab === 'ledger' && (
              <div className="inline-flex items-center h-8 gap-0.5 bg-slate-100 p-0.5 rounded-lg text-xs">
                {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      'h-7 px-2.5 rounded-md capitalize cursor-pointer transition-colors',
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'history' && (
              <button
                type="button"
                onClick={() => void loadHistory()}
                disabled={historyLoading}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', historyLoading && 'animate-spin')} />
                <span>Refresh</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="h-8 px-2.5 text-xs font-medium text-[#185adb] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* TAB 1: INVOICES & CONTRACTS */}
        {activeTab === 'ledger' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/70 text-slate-500 font-semibold uppercase tracking-wider text-[10.5px]">
                  <th className="py-2.5 pl-5 pr-3">Invoice</th>
                  <th className="py-2.5 px-3">Client</th>
                  <th className="py-2.5 px-3">Plan / Usage</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No matching billing records.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const isPaid = inv.status === 'paid';
                    const isPending = inv.status === 'pending';

                    return (
                      <tr key={inv.invoiceNumber} className="hover:bg-slate-50/60">
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <span className="font-mono font-semibold text-slate-900 block">
                            {inv.invoiceNumber}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 block">
                            {inv.paymentId}
                          </span>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{inv.institutionName}</span>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#185adb] shrink-0" />
                          </div>
                          <span className="text-[11px] text-slate-400 block truncate max-w-[200px]">
                            {inv.institutionEmail}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-medium text-slate-700 block">
                            {inv.studentCount > 0 && inv.perStudentFee > 0
                              ? `${inv.studentCount} students @ ₹${formatINR(inv.perStudentFee)}`
                              : inv.billingCycle === 'annual'
                                ? 'Annual License'
                                : 'Monthly License'}
                          </span>
                          {inv.activeAddonDetails && inv.activeAddonDetails.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#185adb] mt-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              {inv.activeAddonDetails.length} Add-on
                              {inv.activeAddonDetails.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-semibold tabular-nums text-slate-900 block">
                            ₹{formatINR(inv.totalAmount)}
                          </span>
                          <span className="text-[10.5px] text-slate-400 block">
                            {inv.issueDate}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                              Paid
                            </span>
                          ) : isPending ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700">
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700">
                              <AlertCircle className="w-3 h-3" />
                              Overdue
                            </span>
                          )}
                        </td>

                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const inst = institutions.find((i) => i.id === inv.institutionId);
                                if (inst) setSelectedInstForBilling(inst);
                              }}
                              className="h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 rounded-md border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sliders className="w-3 h-3 text-[#185adb]" />
                              <span>Contract</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedInvoiceForModal(inv)}
                              className="h-7 px-2.5 text-[11px] font-medium text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-md border border-sky-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Invoice</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                success(`Receipt for ${inv.invoiceNumber} dispatched to ${inv.institutionEmail}`)
                              }
                              title="Send Receipt"
                              className="w-7 h-7 rounded-md border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* TAB 2: PAYMENT HISTORY */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/70 text-slate-500 font-semibold uppercase tracking-wider text-[10.5px]">
                  <th className="py-2.5 pl-5 pr-3">Paid Date</th>
                  <th className="py-2.5 px-3">Client / School</th>
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Gateway Ref</th>
                  <th className="py-2.5 px-3">Amount (INR)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyLoading && filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-[#185adb]" />
                      Loading payment history...
                    </td>
                  </tr>
                ) : filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No client payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-3 pl-5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {row.paidAt
                          ? new Date(row.paidAt).toLocaleString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{row.institutionName}</div>
                        <div className="text-[11px] text-slate-400">{row.institutionEmail || row.institutionSlug}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {row.invoiceNumber}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {row.razorpayPaymentId || row.razorpayOrderId || '—'}
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        ₹{formatINR(row.amount)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize',
                            row.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : row.status === 'pending'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                          )}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openHistoryInvoice(row)}
                          className="h-7 px-2.5 text-[11px] font-medium text-[#185adb] bg-sky-50 hover:bg-sky-100 rounded-md border border-sky-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. INTERACTIVE MODALS */}
      {selectedInvoiceForModal && (
        <TaxInvoiceModal
          invoice={selectedInvoiceForModal}
          isOpen={true}
          onClose={() => setSelectedInvoiceForModal(null)}
        />
      )}

      {selectedInstForBilling && (
        <SetBillingModal
          institution={selectedInstForBilling}
          isOpen={true}
          onClose={() => setSelectedInstForBilling(null)}
          onUpdated={() => {
            setSelectedInstForBilling(null);
            info('Contract updated and synchronized.');
            void loadHistory();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('platform-data-changed'));
            }
          }}
        />
      )}
    </div>
  );
};
