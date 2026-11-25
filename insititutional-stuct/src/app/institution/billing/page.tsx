'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Download,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Search,
  FileText,
  Printer,
  Sparkles,
  ShieldCheck,
  Building2,
  Users,
  Layers,
  ArrowRight,
  X,
  Receipt,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface InvoiceRecord {
  id: string;
  invoice_number: string;
  plan_id: string;
  amount: number | string;
  status: string;
  billing_date: string;
  due_date: string;
  paid_at?: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  student_count: number;
  per_student_fee: number | string;
  created_at: string;
}

interface BillingOverview {
  institution_id: string;
  institution_name: string;
  plan_id: string;
  payment_status: string;
  student_count: number;
  staff_count: number;
  per_student_fee: number;
  base_fee: number;
  monthly_run_rate: number;
  next_due_date?: string;
  last_paid_at?: string;
  last_paid_amount: number;
  max_student_capacity: number;
  max_staff_capacity: number;
}

export default function CampusBillingPage() {
  const { institution, refresh } = useInstitution();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);

  const fetchBillingData = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/billing');
      const data = await res.json();
      if (data.success) {
        setBilling(data.billing);
        setInvoices(data.invoices || []);
      } else {
        throw new Error(data.error || 'Failed to load billing records');
      }
    } catch (err: any) {
      console.error('Error fetching billing data:', err);
      showToast(err.message || 'Error fetching billing data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBillingData();
  }, [institution?.id]);

  const handleOpenPaymentGateway = () => {
    const instId = institution?.id || '';
    if (typeof window !== 'undefined') {
      window.open(instId ? `/pay?institutionId=${encodeURIComponent(instId)}` : '/pay', '_blank');
    }
  };

  // Export Invoices CSV
  const handleExportCSV = () => {
    if (!invoices.length) {
      showToast('No invoices to export.', 'info');
      return;
    }
    const headers = ['Invoice Number', 'Plan', 'Amount (INR)', 'Status', 'Billing Date', 'Paid At', 'Payment Reference', 'Student Count', 'Rate/Student'];
    const rows = invoices.map((inv) => [
      `"${inv.invoice_number}"`,
      `"${inv.plan_id}"`,
      `"${inv.amount}"`,
      `"${inv.status}"`,
      `"${inv.billing_date ? new Date(inv.billing_date).toLocaleDateString() : ''}"`,
      `"${inv.paid_at ? new Date(inv.paid_at).toLocaleDateString() : ''}"`,
      `"${inv.razorpay_payment_id || inv.razorpay_order_id || 'N/A'}"`,
      `"${inv.student_count || 0}"`,
      `"${inv.per_student_fee || 0}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `platform_billing_${institution?.name || 'campus'}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported billing ledger to CSV.', 'success');
  };

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
      inv.razorpay_payment_id?.toLowerCase().includes(search.toLowerCase()) ||
      inv.plan_id?.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter === 'paid') return inv.status.toLowerCase() === 'paid';
    if (statusFilter === 'pending') return inv.status.toLowerCase() === 'pending';
    if (statusFilter === 'overdue') return inv.status.toLowerCase() === 'overdue';
    return true;
  });

  const isGoodStanding =
    billing?.payment_status === 'paid' ||
    billing?.monthly_run_rate === 0 ||
    (billing?.next_due_date && new Date(billing.next_due_date) > new Date() && billing.payment_status !== 'overdue');

  const totalSettledLifetime = invoices
    .filter((inv) => inv.status.toLowerCase() === 'paid')
    .reduce((sum, inv) => sum + (parseFloat(inv.amount.toString()) || 0), 0);

  return (
    <div className="space-y-6">
      {/* 1. TOP BREADCRUMB & CONTEXT HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-sky-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
            <span className="text-slate-600">Campus Operations &amp; Finance</span>
            <span className="text-slate-300 font-mono">/</span>
            <span className="text-[#185adb] font-bold">Platform Billing</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Campus Platform Billing &amp; Invoicing</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-mono font-bold uppercase bg-sky-50 text-[#185adb] border border-sky-200">
              ERP LICENSING
            </span>
          </h1>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchBillingData}
            title="Refresh Ledger"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPaymentGateway}
            className="px-4 py-2 text-xs font-bold text-white bg-[#185adb] hover:bg-[#1344a8] rounded-xl shadow-xs shadow-sky-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            <span>Open Payment Gateway</span>
            <ExternalLink className="w-3 h-3 text-sky-200" />
          </button>
        </div>
      </div>

      {/* 2. OPERATIONAL ERP RUN-TIME STATUS BANNER */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-sky-50/90 via-blue-50/40 to-white border border-sky-200/90 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#185adb] text-white flex items-center justify-center shadow-md shadow-sky-500/20 shrink-0 font-bold">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-slate-900 tracking-tight">
                {institution?.name || 'Campus'} • ERP Production License
              </h2>
              <span
                className={cn(
                  'px-2.5 py-0.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 border',
                  isGoodStanding
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-300'
                )}
              >
                <span
                  className={cn(
                    'w-2 h-2 rounded-full',
                    isGoodStanding ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                  )}
                />
                <span>{isGoodStanding ? 'Operational • Good Standing' : 'Payment Overdue'}</span>
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Automated multi-tenant school operating system license maintained by Alpha Edu Hub platform operations.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[10px] font-mono text-slate-400 font-semibold uppercase block">
              Current Billing Cycle
            </span>
            <span className="text-xs font-bold text-slate-900">
              {billing?.next_due_date
                ? `Due: ${new Date(billing.next_due_date).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}`
                : '30-Day Rolling Cycle'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. FINANCIAL & LICENSING METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Monthly Run-Rate */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Monthly Run-Rate</span>
            <span className="p-1.5 bg-sky-50 text-[#185adb] rounded-lg">
              <CreditCard className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 tracking-tight font-mono">
              ₹{(billing?.monthly_run_rate || 0).toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
              ₹{billing?.per_student_fee || 0}/student + ₹{billing?.base_fee || 0} base
            </span>
          </div>
        </div>

        {/* Card 2: Enrolled Active Headcount */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Enrolled Students</span>
            <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 tracking-tight font-mono">
              {billing?.student_count || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
              Capacity: {billing?.max_student_capacity || 1000} seats
            </span>
          </div>
        </div>

        {/* Card 3: Total Settled Payments */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Settled (Lifetime)</span>
            <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-black text-emerald-700 tracking-tight font-mono">
              ₹{totalSettledLifetime.toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
              {invoices.filter((i) => i.status.toLowerCase() === 'paid').length} Paid Invoices
            </span>
          </div>
        </div>

        {/* Card 4: Last Payment Date */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Last Payment Settled</span>
            <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
            </span>
          </div>
          <div>
            <div className="text-sm font-bold text-slate-800 tracking-tight mt-1 truncate">
              {billing?.last_paid_at
                ? new Date(billing.last_paid_at).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'Initial Setup Period'}
            </div>
            <span className="text-[11px] text-slate-400 font-mono block mt-0.5">
              {billing?.last_paid_amount ? `₹${billing.last_paid_amount.toLocaleString('en-IN')} Paid` : 'Zero Defaults'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. INVOICES & PAYMENT RECEIPTS LEDGER */}
      <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_4px_20px_rgba(24,90,219,0.05)] overflow-hidden">
        {/* Table Header Filter Toolbar */}
        <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#185adb]" />
              <span>Platform Invoices &amp; Payment Receipts</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-100 text-[#185adb]">
                {filteredInvoices.length} Record{filteredInvoices.length > 1 ? 's' : ''}
              </span>
            </h3>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search invoice #, ref..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8.5 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb]/20"
              />
            </div>

            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-0.5">
              {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'px-2.5 py-1 text-[11px] font-semibold rounded-lg capitalize transition-colors cursor-pointer',
                    statusFilter === st ? 'bg-[#185adb] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table Body */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-600 uppercase tracking-wider font-mono">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Campus Tenant</th>
                <th className="py-3 px-4">Usage Breakdown</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Amount (INR)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">No billing records found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Completed payments via the platform gateway will automatically populate here.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status.toLowerCase() === 'paid';
                  const amountNum = parseFloat(inv.amount.toString()) || 0;
                  const billingDateFormatted = inv.billing_date
                    ? new Date(inv.billing_date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'N/A';
                  const dueDateFormatted = inv.due_date
                    ? new Date(inv.due_date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'N/A';

                  return (
                    <tr key={inv.id} className="hover:bg-sky-50/20 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-slate-900">{inv.invoice_number}</div>
                        {inv.razorpay_payment_id && (
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                            Ref: {inv.razorpay_payment_id}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{institution?.name || 'Campus Tenant'}</div>
                        <div className="text-[10.5px] text-slate-400 capitalize">{inv.plan_id || 'Campus'} Plan</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div className="font-medium">
                          {inv.student_count || billing?.student_count || 1} Enrolled Student{(inv.student_count || billing?.student_count || 1) > 1 ? 's' : ''}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          ₹{inv.per_student_fee || billing?.per_student_fee || 0}/student/month
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                        {billingDateFormatted} – {dueDateFormatted}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-black text-slate-900 text-xs">
                          ₹{amountNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-emerald-600 font-semibold">Incl. 18% GST (SAC 998431)</div>
                      </td>
                      <td className="py-3.5 px-4">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Paid</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>Payment Due</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-semibold text-xs border border-sky-100 transition-colors flex items-center gap-1 cursor-pointer"
                            title="View Printable Tax Invoice Receipt"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Invoice</span>
                          </button>
                          {!isPaid && (
                            <button
                              type="button"
                              onClick={handleOpenPaymentGateway}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <span>Pay</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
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

      {/* 5. TAX INVOICE & RECEIPT MODAL */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-2xl p-6 sm:p-8 shadow-2xl border border-slate-100 space-y-6 max-h-[90vh] overflow-y-auto">
            {/* Modal Top Action Controls */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center font-bold">
                  α
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Alpha Edu Hub Platform Tax Invoice</h3>
                  <span className="text-[10px] font-mono text-slate-400">GST Registration: 03ABCDE1234F1Z5</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Tax Invoice Content */}
            <div className="space-y-6 text-xs">
              {/* Header Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Billed To (Campus Tenant):</span>
                  <div className="text-sm font-black text-slate-900 mt-1">{institution?.name || 'Campus Tenant'}</div>
                  <div className="text-slate-600 font-mono text-[11px]">Tenant ID: {institution?.id}</div>
                  <div className="text-slate-500 mt-0.5">Contact: {institution?.contact_email || 'admin@campus.edu.in'}</div>
                </div>

                <div className="text-right space-y-1">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">Invoice Number:</span>
                    <div className="font-mono font-black text-sm text-[#185adb]">{selectedInvoice.invoice_number}</div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400">Date of Issue:</span>
                    <div className="font-mono text-slate-700">
                      {new Date(selectedInvoice.billing_date || selectedInvoice.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                  {selectedInvoice.razorpay_payment_id && (
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400">Gateway Ref:</span>
                      <div className="font-mono text-emerald-700 font-semibold">{selectedInvoice.razorpay_payment_id}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-mono font-bold text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 text-center">SAC Code</th>
                      <th className="py-2.5 px-3 text-center">Qty / Students</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                      <th className="py-2.5 px-3 text-right">Taxable Amt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        Alpha Edu Hub Cloud ERP Multi-Tenant SaaS License
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500">998431</td>
                      <td className="py-2.5 px-3 text-center font-mono">{selectedInvoice.student_count || billing?.student_count || 1}</td>
                      <td className="py-2.5 px-3 text-right font-mono">₹{selectedInvoice.per_student_fee || billing?.per_student_fee || 0}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        ₹{(parseFloat(selectedInvoice.amount.toString()) / 1.18).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="py-2 px-3 text-right text-slate-500 text-[11px]">CGST (9.0%)</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">
                        ₹{((parseFloat(selectedInvoice.amount.toString()) / 1.18) * 0.09).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={4} className="py-2 px-3 text-right text-slate-500 text-[11px]">SGST (9.0%)</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">
                        ₹{((parseFloat(selectedInvoice.amount.toString()) / 1.18) * 0.09).toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50/80 font-bold">
                      <td colSpan={4} className="py-2.5 px-3 text-right text-slate-900">Total Settled Amount (INR):</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 text-sm font-black">
                        ₹{parseFloat(selectedInvoice.amount.toString()).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Status Verification Footer */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <div>
                    <span className="font-bold text-emerald-900 block text-xs">Payment Verified &amp; Settled</span>
                    <span className="text-[10.5px] text-emerald-700 block font-mono">
                      Settled on {selectedInvoice.paid_at ? new Date(selectedInvoice.paid_at).toLocaleString() : 'Live Gateway'}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  PAID IN FULL
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
