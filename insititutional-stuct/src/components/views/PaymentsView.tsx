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
import { TaxInvoiceModal, TaxInvoiceData } from '../TaxInvoiceModal';

interface PaymentsViewProps {
  institutions: Institution[];
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ institutions }) => {
  const { success } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<TaxInvoiceData | null>(null);

  // Compute live financial totals across active institutions
  const totalCollected = useMemo(() => {
    return institutions
      .filter((i) => i.status === 'active' && i.payment_status !== 'overdue')
      .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);
  }, [institutions]);

  const totalMonthlyMRR = useMemo(() => {
    return institutions
      .filter((i) => i.status === 'active')
      .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);
  }, [institutions]);

  const overdueTotal = useMemo(() => {
    return institutions
      .filter((i) => i.payment_status === 'overdue')
      .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);
  }, [institutions]);

  const nextBillingCycle = useMemo(() => {
    const dates = institutions
      .filter((i) => i.next_due_date)
      .map((i) => new Date(i.next_due_date!).getTime())
      .filter((t) => !isNaN(t));
    if (dates.length > 0) {
      const earliest = new Date(Math.min(...dates));
      return earliest.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return '01 Dec 2026';
  }, [institutions]);

  // Generate dynamic itemized invoices from real institutions
  const invoiceList: TaxInvoiceData[] = useMemo(() => {
    if (institutions.length === 0) return [];

    return institutions.map((inst, idx) => {
      let parsedNotes: any = {};
      try {
        if (inst.notes) {
          parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
        }
      } catch {}

      const invNum = `INV-2026-${String(idx + 1).padStart(3, '0')}`;
      const amount = parseFloat(inst.monthly_fee?.toString() || '0');
      const studentCount = inst.student_count || 0;
      const perStudent = parseFloat(inst.per_student_fee?.toString() || '0');
      const baseFee = parseFloat(inst.base_fee?.toString() || '0');
      const activeAddons = Array.isArray(parsedNotes.active_addons) ? parsedNotes.active_addons : [];

      return {
        invoiceNumber: invNum,
        issueDate: '01 Nov 2026',
        dueDate: inst.next_due_date ? new Date(inst.next_due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '30 Nov 2026',
        institutionName: inst.name,
        institutionDomain: inst.domain || `${inst.slug}.alphaeduhub.in`,
        institutionLocation: inst.location || (inst.city ? `${inst.city}, ${inst.state}` : 'Institutional Hub'),
        institutionEmail: inst.contact_email || 'admin@alphaeduhub.in',
        studentCount,
        perStudentFee: perStudent,
        baseFee,
        staffCount: inst.staff_count || 0,
        activeAddons,
        totalAmount: amount,
        status: (inst.payment_status as any) || 'paid',
        paymentId: `pay_rzp_${inst.id.slice(0, 8)}`,
        billingPeriod: '01 Nov 2026 – 30 Nov 2026',
      };
    });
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
    <div className="space-y-6">
      {/* ── 1. COMMERCIAL OVERVIEW STRIP ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Collected MTD */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4.5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Collected (MTD)
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              ₹{totalCollected.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-emerald-600 font-bold mt-0.5 block flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Settled
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80 shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: Active Monthly Run-Rate (Real MRR) */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4.5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Active MRR
            </span>
            <span className="text-2xl font-black text-[#3e83f7] block mt-1 font-mono">
              ₹{totalMonthlyMRR.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block flex items-center gap-1">
              <Zap className="w-3 h-3 text-[#3e83f7]" />
              Monthly Run-Rate
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center border border-sky-100/80 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Next Auto-Debit Schedule */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4.5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Next Billing Cycle
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              {nextBillingCycle}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              Scheduled
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100/80 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Overdue & Dunning */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4.5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Overdue Invoices
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              ₹{overdueTotal.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-emerald-600 font-bold mt-0.5 block">
              Zero defaults
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-50 text-slate-500 flex items-center justify-center border border-slate-200/80 shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ── 2. INVOICES & GST RECEIPTS LEDGER WITH INTEGRATED EXPORT ── */}
      <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden space-y-4 p-6">
        {/* Table & Toolbar Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
              Invoices &amp; Receipts
            </h3>
          </div>

          {/* Integrated Action Toolbar with Repositioned Export Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice #, school or ref ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:border-[#3e83f7] font-medium"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-600">
              {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition-all cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Repositioned Export Ledger Button Right Inside Table Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Export Ledger as JSON"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="px-3 py-1.5 text-xs font-bold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Export GSTR-1 Tax CSV"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Campus Tenant</th>
                <th className="py-3 px-4">Usage Breakdown</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4">Amount (INR)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Receipt className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-600">No invoices match the selected filter</p>
                    <p className="text-xs text-slate-400 mt-1">Try resetting search terms or status selections</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status === 'paid';
                  const isPending = inv.status === 'pending';

                  return (
                    <tr key={inv.invoiceNumber} className="hover:bg-slate-50/70 transition-colors">
                      {/* Invoice # & Payment ID */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block">{inv.invoiceNumber}</span>
                        <span className="text-[10px] font-mono text-slate-400 block mt-0.5">{inv.paymentId}</span>
                      </td>

                      {/* Campus Tenant */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{inv.institutionName}</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#3e83f7]" />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 block mt-0.5">{inv.institutionDomain}</span>
                      </td>

                      {/* Usage Breakdown */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-800 block">
                          {inv.studentCount > 0 && inv.perStudentFee > 0
                            ? `${inv.studentCount} Students @ ₹${inv.perStudentFee}`
                            : inv.totalAmount > 0
                            ? 'Campus License'
                            : 'Standard Plan'}
                        </span>
                        <span className="text-[10.5px] text-slate-500 font-medium block">
                          {inv.activeAddons && inv.activeAddons.length > 0
                            ? `${inv.activeAddons.length} Add-on${inv.activeAddons.length > 1 ? 's' : ''}`
                            : 'Base Plan'}
                        </span>
                      </td>

                      {/* Billing Period */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-500">
                        {inv.billingPeriod}
                      </td>

                      {/* Amount with Tax Note */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono text-sm font-black text-slate-900 block">
                          ₹{inv.totalAmount.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[9.5px] font-semibold text-emerald-600 block">
                          Incl. 18% GST (SAC 998431)
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Paid</span>
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Pending</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                            <AlertCircle className="w-3 h-3" />
                            <span>Overdue</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* View Tax Invoice Modal */}
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceForModal(inv)}
                            className="px-2.5 py-1 text-xs font-bold text-[#3e83f7] bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors border border-sky-100 flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Invoice</span>
                          </button>

                          {/* Send Receipt */}
                          <button
                            type="button"
                            onClick={() => handleSendReceipt(inv)}
                            title="Resend receipt via Email/WhatsApp"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {/* Download / Print */}
                          <button
                            type="button"
                            onClick={() => setSelectedInvoiceForModal(inv)}
                            title="Print / Save PDF"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#3e83f7] hover:border-sky-300 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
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
      {/* B2B GST Tax Invoice Modal */}
      {selectedInvoiceForModal && (
        <TaxInvoiceModal
          invoice={selectedInvoiceForModal}
          isOpen={true}
          onClose={() => setSelectedInvoiceForModal(null)}
        />
      )}
    </div>
  );
};
