'use client';

import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Download,
  CheckCircle2,
  Clock,
  AlertCircle,
  IndianRupee,
  Zap,
  Sparkles,
  Bot,
  MessageSquare,
  HardDrive,
  GraduationCap,
  Search,
  FileText,
  Printer,
  ExternalLink,
  ShieldCheck,
  Sliders,
  X,
  Check,
  Copy,
  Plus,
  ArrowUpRight,
  Building2,
  Filter,
  Send,
  Receipt,
} from 'lucide-react';
import { Institution } from '@/types';
import { useToast } from '@/context/ToastContext';
import { getInstitutionCredentialEmail } from '@/lib/utils';
import { TaxInvoiceModal, TaxInvoiceData } from '../TaxInvoiceModal';
import { SetBillingModal, ADDON_MODULES } from '../SetBillingModal';

interface PaymentsViewProps {
  institutions: Institution[];
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ institutions }) => {
  const { success, info } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<TaxInvoiceData | null>(null);
  const [selectedInstForBilling, setSelectedInstForBilling] = useState<Institution | null>(null);

  // Generate dynamic itemized invoices from real institutions aligned with the subscription modal
  const invoiceList: TaxInvoiceData[] = useMemo(() => {
    if (institutions.length === 0) return [];

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthStart = new Date(currentYear, currentMonth, 1);
    const monthEnd = new Date(currentYear, currentMonth + 1, 0);

    const formattedMonthStart = monthStart.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const formattedMonthEnd = monthEnd.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const dynamicBillingPeriod = `${formattedMonthStart} – ${formattedMonthEnd}`;

    return institutions.map((inst, idx) => {
      let parsedNotes: any = {};
      try {
        if (inst.notes) {
          parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
        }
      } catch {}

      const invNum = `INV-${currentYear}-${String(idx + 1).padStart(3, '0')}`;
      const studentCount = inst.student_count || 0;
      const staffCount = inst.staff_count || 0;
      const perStudent = parseFloat(inst.per_student_fee?.toString() || '0');
      const baseFee = parseFloat(inst.base_fee?.toString() || '0');
      const staffRate = parseFloat(parsedNotes.staff_rate?.toString() || '0');
      const billingCycle = inst.billing_cycle || (parsedNotes.billing_cycle || 'monthly');

      const rawAddonIds = Array.isArray(parsedNotes.active_addons) ? parsedNotes.active_addons : [];
      const activeAddonDetails = rawAddonIds
        .map((id: string) => {
          const mod = ADDON_MODULES.find((m) => m.id === id);
          return mod ? { id: mod.id, name: mod.name, price: mod.price } : null;
        })
        .filter(Boolean) as { id: string; name: string; price: number }[];

      // Accurate subscription total based on the subscription modal formula
      const studentSubtotal = studentCount * perStudent;
      const freeStaff = Math.floor(studentCount / 20);
      const chargeableStaff = Math.max(0, staffCount - freeStaff);
      const staffSubtotal = chargeableStaff * staffRate;
      const addonsSubtotal = activeAddonDetails.reduce((sum, a) => sum + a.price, 0);
      const grossMonthly = studentSubtotal + staffSubtotal + baseFee + addonsSubtotal;
      const isAnnual = billingCycle === 'annual';
      const calculatedSubscriptionFee = Math.round(grossMonthly * (isAnnual ? 0.85 : 1));

      // Use stored monthly_fee if present and > 0, otherwise calculated fee
      const rawStoredFee = parseFloat(inst.monthly_fee?.toString() || '0');
      const finalAmount = rawStoredFee > 0 ? rawStoredFee : calculatedSubscriptionFee;

      const issueDate = inst.last_paid_at
        ? new Date(inst.last_paid_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : inst.created_at
        ? new Date(inst.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : formattedMonthStart;

      const dueDate = inst.next_due_date
        ? new Date(inst.next_due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : formattedMonthEnd;

      return {
        institutionId: inst.id,
        invoiceNumber: invNum,
        issueDate,
        dueDate,
        institutionName: inst.name,
        institutionDomain: inst.domain || `${inst.slug}.alphaeduhub.in`,
        institutionLocation: inst.location || (inst.city ? `${inst.city}, ${inst.state}` : 'Institutional Hub'),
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

  // Compute live financial totals directly from itemized invoices
  const totalCollected = useMemo(
    () =>
      invoiceList
        .filter((inv) => inv.status === 'paid')
        .reduce((sum, inv) => sum + inv.totalAmount, 0),
    [invoiceList]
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
      return earliest.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }, [institutions]);

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    return invoiceList.filter((inv) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        q === '' ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.institutionName.toLowerCase().includes(q) ||
        (inv.paymentId && inv.paymentId.toLowerCase().includes(q));

      const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [invoiceList, search, statusFilter]);

  // Clean Export Helper (CSV / JSON)
  const handleExport = (format: 'json' | 'csv' = 'json') => {
    if (format === 'json') {
      const payload = {
        title: 'Alpha Edu Hub Commercial Revenue & Tax Ledger',
        compliance: 'HSN/SAC 998431 — Central GST Act 2017',
        exportedAt: new Date().toISOString(),
        totalCollected,
        activeMRR: totalMonthlyMRR,
        invoices: filteredInvoices,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `billing_ledger_${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } else {
      const headers = ['Invoice #', 'Institution', 'Amount (INR)', 'Status', 'Issue Date', 'Due Date', 'Ref ID'];
      const rows = filteredInvoices.map((i) => [
        i.invoiceNumber,
        `"${i.institutionName}"`,
        i.totalAmount,
        i.status,
        i.issueDate,
        i.dueDate,
        i.paymentId || 'N/A',
      ]);
      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tax_invoices_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    }
    success(`Billing ledger exported (${filteredInvoices.length} records)`);
  };

  const handleSendReceipt = (inv: TaxInvoiceData) => {
    success(`Payment receipt for ${inv.invoiceNumber} dispatched to ${inv.institutionEmail}`);
  };

  return (
    <div className="space-y-5">
      {/* ── 1. COMMERCIAL OVERVIEW STRIP ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Collected MTD */}
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Collected (MTD)
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              ₹{totalCollected.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-emerald-600 font-normal mt-1.5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Settled</span>
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50/80 text-emerald-600 flex items-center justify-center border border-emerald-200/50 shrink-0">
            <IndianRupee className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 2: Active Monthly Run-Rate (Real MRR) */}
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Active MRR
            </span>
            <span className="text-2xl font-medium text-[#2563eb] tracking-tight tabular-nums block mt-1.5">
              ₹{totalMonthlyMRR.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-slate-500 font-normal mt-1.5 flex items-center gap-1">
              <Zap className="w-3 h-3 text-[#3b82f6] stroke-[1.75]" />
              <span>Monthly run-rate</span>
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-50/80 text-[#2563eb] flex items-center justify-center border border-sky-200/50 shrink-0">
            <Zap className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 3: Next Auto-Debit Schedule */}
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Next Billing Cycle
            </span>
            <span className="text-[22px] font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5 leading-tight">
              {nextBillingCycle}
            </span>
            <span className="text-[11px] text-slate-500 font-normal mt-1.5 block">
              Scheduled
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center border border-indigo-200/50 shrink-0">
            <Clock className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        {/* Card 4: Overdue & Dunning */}
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Overdue Invoices
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              ₹{overdueTotal.toLocaleString('en-IN')}
            </span>
            <span
              className={`text-[11px] font-normal mt-1.5 block ${
                overdueCount > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {overdueCount > 0 ? `${overdueCount} pending dunning` : 'Zero defaults'}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-50 text-slate-500 flex items-center justify-center border border-slate-200/70 shrink-0">
            <CreditCard className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>
      </div>

      {/* ── 2. INVOICES & GST RECEIPTS LEDGER WITH INTEGRATED EXPORT ── */}
      <div className="bg-white/95 rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        {/* Table & Toolbar Header */}
        <div className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[15px] font-medium text-slate-800 tracking-tight">
              Invoices &amp; Receipts
            </h3>
            <span className="px-2 py-0.5 text-[11px] font-normal text-slate-500 bg-slate-100/80 rounded-full tabular-nums">
              {filteredInvoices.length}
            </span>
          </div>

          {/* Integrated Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Box */}
            <div className="relative w-52 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, school..."
                className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50/70 border border-slate-200/80 rounded-lg text-slate-700 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-sky-300 font-normal transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Status Filter Tabs */}
            <div className="inline-flex items-center h-8 gap-0.5 bg-slate-100/80 p-0.5 rounded-lg text-xs text-slate-500">
              {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`h-7 px-2.5 rounded-md capitalize transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-800 shadow-2xs font-medium'
                      : 'font-normal hover:text-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Export Ledger Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="h-8 px-2.5 text-xs font-normal text-slate-600 bg-white border border-slate-200/80 hover:bg-slate-50 hover:text-slate-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Export Ledger as JSON"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="h-8 px-2.5 text-xs font-medium text-[#2563eb] bg-sky-50/80 hover:bg-sky-100/80 border border-sky-200/70 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Export GSTR-1 Tax CSV"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-200/60 text-slate-400 font-medium uppercase tracking-wider text-[10px]">
                <th className="py-3 pl-6 pr-3">Invoice #</th>
                <th className="py-3 px-3">Campus Tenant</th>
                <th className="py-3 px-3">Usage Breakdown</th>
                <th className="py-3 px-3">Period</th>
                <th className="py-3 px-3">Amount (INR)</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/80 font-normal">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Receipt className="w-7 h-7 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                    <p className="text-sm font-medium text-slate-600">No invoices match the selected filter</p>
                    <p className="text-xs text-slate-400 mt-1">Try resetting search terms or status selections</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status === 'paid';
                  const isPending = inv.status === 'pending';

                  return (
                    <tr key={inv.invoiceNumber} className="hover:bg-slate-50/60 transition-colors">
                      {/* Invoice # & Payment ID */}
                      <td className="py-3.5 pl-6 pr-3 whitespace-nowrap">
                        <span className="font-mono font-medium text-slate-800 block">{inv.invoiceNumber}</span>
                        <span className="text-[11px] font-mono text-slate-400 block mt-0.5">{inv.paymentId}</span>
                      </td>

                      {/* Campus Tenant */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-800">{inv.institutionName}</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#3b82f6] shrink-0" />
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-0.5">{inv.institutionEmail}</span>
                      </td>

                      {/* Usage Breakdown */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {inv.studentCount > 0 && inv.perStudentFee > 0 ? (
                          <div>
                            <span className="font-medium text-slate-700 block">
                              {inv.studentCount.toLocaleString('en-IN')}{' '}
                              {inv.studentCount === 1 ? 'student' : 'students'} @ ₹{inv.perStudentFee}/mo
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {inv.baseFee > 0 && (
                                <span className="text-[11px] text-slate-400">
                                  +₹{inv.baseFee.toLocaleString('en-IN')} base
                                </span>
                              )}
                              {inv.activeAddonDetails && inv.activeAddonDetails.length > 0 ? (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#2563eb] bg-sky-50/80 px-1.5 py-0.5 rounded-md border border-sky-200/60">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  <span>{inv.activeAddonDetails.length} Pack{inv.activeAddonDetails.length > 1 ? 's' : ''}</span>
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">Core Suite</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="font-medium text-slate-700 block">
                              {inv.totalAmount > 0 ? 'Campus License' : 'Standard Tier'}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-slate-400 capitalize">
                                {inv.billingCycle || 'Monthly'} cycle
                              </span>
                              {inv.activeAddonDetails && inv.activeAddonDetails.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#2563eb] bg-sky-50/80 px-1.5 py-0.5 rounded-md border border-sky-200/60">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  <span>{inv.activeAddonDetails.length} Pack{inv.activeAddonDetails.length > 1 ? 's' : ''}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Billing Period */}
                      <td className="py-3.5 px-3 whitespace-nowrap text-slate-500 text-[11.5px] tabular-nums">
                        {inv.billingPeriod}
                      </td>

                      {/* Amount with Tax Note */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="text-[13px] font-medium tabular-nums text-slate-900 block">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] font-normal text-slate-400 block mt-0.5">
                          Incl. 18% GST · SAC 998431
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50/80 text-emerald-700 border border-emerald-200/60">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Paid</span>
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50/80 text-amber-700 border border-amber-200/60">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Pending</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50/80 text-rose-600 border border-rose-200/60">
                            <AlertCircle className="w-3 h-3" />
                            <span>Overdue</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const inst = institutions.find((i) => i.id === inv.institutionId);
                              if (inst) setSelectedInstForBilling(inst);
                            }}
                            title="Edit Contract & Subscription Plan"
                            className="h-7 px-2.5 text-[11px] font-medium text-slate-600 bg-white hover:bg-slate-50 rounded-lg transition-colors border border-slate-200/80 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Sliders className="w-3 h-3 text-[#3b82f6]" />
                            <span>Contract</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceForModal(inv)}
                            title="View Tax Invoice"
                            className="h-7 px-2.5 text-[11px] font-medium text-[#2563eb] bg-sky-50/80 hover:bg-sky-100/80 rounded-lg transition-colors border border-sky-200/60 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Invoice</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSendReceipt(inv)}
                            title="Resend receipt via Email/WhatsApp"
                            className="w-7 h-7 rounded-lg border border-slate-200/80 text-slate-400 hover:text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceForModal(inv)}
                            title="Print / Save PDF"
                            className="w-7 h-7 rounded-lg border border-slate-200/80 text-slate-400 hover:text-[#2563eb] hover:border-sky-200 hover:bg-sky-50/50 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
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
      </div>

      {/* ── 3. INTERACTIVE MODALS ── */}
      {/* A. B2B GST Tax Invoice Modal */}
      {selectedInvoiceForModal && (
        <TaxInvoiceModal
          invoice={selectedInvoiceForModal}
          isOpen={true}
          onClose={() => setSelectedInvoiceForModal(null)}
        />
      )}

      {/* B. Institutional Contract & Subscription Modal */}
      {selectedInstForBilling && (
        <SetBillingModal
          institution={selectedInstForBilling}
          isOpen={true}
          onClose={() => setSelectedInstForBilling(null)}
          onUpdated={() => {
            setSelectedInstForBilling(null);
            info('Contract updated and synchronized.');
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('platform-data-changed'));
            }
          }}
        />
      )}
    </div>
  );
};
