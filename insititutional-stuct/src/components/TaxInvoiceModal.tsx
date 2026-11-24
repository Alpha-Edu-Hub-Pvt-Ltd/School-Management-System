'use client';

import React from 'react';
import {
  X,
  Printer,
  Download,
  Copy,
  Check,
  Building2,
  ShieldCheck,
  Receipt,
  IndianRupee,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

export interface TaxInvoiceData {
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  institutionName: string;
  institutionDomain?: string;
  institutionLocation?: string;
  institutionEmail?: string;
  studentCount: number;
  perStudentFee: number;
  baseFee: number;
  staffCount?: number;
  activeAddons?: string[];
  totalAmount: number;
  status: 'paid' | 'pending' | 'overdue';
  paymentId?: string;
  billingPeriod: string;
}

interface TaxInvoiceModalProps {
  invoice: TaxInvoiceData | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TaxInvoiceModal: React.FC<TaxInvoiceModalProps> = ({
  invoice,
  isOpen,
  onClose,
}) => {
  const { success } = useToast();
  const [copied, setCopied] = React.useState(false);

  if (!isOpen || !invoice) return null;

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleCopyLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(
        `https://alphaeduhub.in/invoices/${invoice.invoiceNumber}?ref=${invoice.paymentId || 'rzp_live'}`
      );
      setCopied(true);
      success('Invoice link copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Calculations
  const studentsCost = invoice.studentCount * invoice.perStudentFee;
  const subtotal = invoice.totalAmount;
  const taxableAmount = Math.round(subtotal / 1.18); // 18% GST inclusive
  const totalGst = subtotal - taxableAmount;
  const cgst = Math.round(totalGst / 2);
  const sgst = totalGst - cgst;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:p-0 print:bg-white">
      <div className="bg-white rounded-3xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8 print:border-none print:shadow-none print:rounded-none print:max-w-none">
        {/* Modal Controls (Hidden in Print) */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold text-slate-800">
              Tax Invoice Preview • {invoice.invoiceNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
              <span>{copied ? 'Copied' : 'Share Link'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-bold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Invoice Printable Sheet */}
        <div className="p-8 sm:p-10 text-xs text-slate-700 space-y-8 font-sans">
          {/* 1. Header with Company Logo & Status */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3e83f7] to-[#1d4ed8] text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                  α
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 tracking-tight">Alpha Edu Hub Technologies</h2>
                  <span className="text-[10px] font-mono text-slate-400 block">SaaS Multi-Tenant Cloud Platform</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                CIN: U72900DL2024PTC123456 • SAC Code: 998431 (Cloud Software)<br />
                GSTIN: 07AAACA1234A1Z5 • Support: billing@alphaeduhub.in
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 inline-block mb-2">
                {invoice.status === 'paid' ? 'Tax Invoice • Paid' : 'Tax Invoice • Pending'}
              </span>
              <div className="font-mono text-sm font-black text-slate-900">{invoice.invoiceNumber}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Period: {invoice.billingPeriod}</div>
            </div>
          </div>

          {/* 2. Bill To & Payment Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50/70 p-5 rounded-2xl border border-slate-100">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Billed To (Institution):
              </span>
              <h4 className="text-sm font-black text-slate-900">{invoice.institutionName}</h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {invoice.institutionDomain || 'Connected Campus Workspace'}<br />
                {invoice.institutionLocation || 'Institutional Hub, India'}
              </p>
              {invoice.institutionEmail && (
                <p className="text-[11px] text-slate-500 mt-1 font-mono">
                  Email: {invoice.institutionEmail}
                </p>
              )}
            </div>

            <div className="space-y-1 text-[11px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Payment Details:
              </span>
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice Date:</span>
                <span className="font-semibold text-slate-800">{invoice.issueDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Due Date:</span>
                <span className="font-semibold text-slate-800">{invoice.dueDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Rail:</span>
                <span className="font-semibold text-[#3e83f7]">Razorpay Direct Mandate / UPI</span>
              </div>
              {invoice.paymentId && (
                <div className="flex justify-between font-mono">
                  <span className="text-slate-500">Ref ID:</span>
                  <span className="text-slate-800">{invoice.paymentId}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3. Itemized Tax Ledger */}
          <div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px] font-bold">
                  <th className="py-2.5 px-3">Description of Services</th>
                  <th className="py-2.5 px-3 text-center">HSN/SAC</th>
                  <th className="py-2.5 px-3 text-center">Units</th>
                  <th className="py-2.5 px-3 text-right">Unit Rate</th>
                  <th className="py-2.5 px-3 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {invoice.studentCount > 0 ? (
                  <tr>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900 block">Student Platform Licenses</span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-500">998431</td>
                    <td className="py-3 px-3 text-center font-mono">{invoice.studentCount.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-3 text-right font-mono">₹{invoice.perStudentFee}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                      ₹{studentsCost.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900 block">Institutional Campus License</span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-500">998431</td>
                    <td className="py-3 px-3 text-center font-mono">1</td>
                    <td className="py-3 px-3 text-right font-mono">₹{invoice.totalAmount.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                      ₹{invoice.totalAmount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}

                {invoice.baseFee > 0 && invoice.studentCount > 0 && (
                  <tr>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900 block">Dedicated Platform Infrastructure</span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-500">998431</td>
                    <td className="py-3 px-3 text-center font-mono">1</td>
                    <td className="py-3 px-3 text-right font-mono">₹{invoice.baseFee}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                      ₹{invoice.baseFee.toLocaleString('en-IN')}
                    </td>
                  </tr>
                )}

                {invoice.activeAddons && invoice.activeAddons.length > 0 && (
                  <tr>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900 block">Modular Add-ons</span>
                      <span className="text-[10px] text-slate-500">
                        {invoice.activeAddons.join(' • ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-500">998431</td>
                    <td className="py-3 px-3 text-center font-mono">{invoice.activeAddons.length}</td>
                    <td className="py-3 px-3 text-right font-mono">-</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                      Included
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 4. Tax Calculation Breakdown */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pt-4 border-t border-slate-200">
            <div className="max-w-xs text-[11px] text-slate-500">
              <span className="font-bold text-slate-800 block mb-1">Tax Declaration:</span>
              <p className="leading-relaxed">
                This is a computer-generated tax invoice issued in accordance with Section 31 of the Central Goods and Services Tax Act, 2017. Reverse charge is not applicable.
              </p>
            </div>

            <div className="w-full sm:w-64 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Taxable Value:</span>
                <span className="font-mono font-semibold">₹{taxableAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>CGST @ 9%:</span>
                <span className="font-mono font-semibold">₹{cgst.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>SGST @ 9%:</span>
                <span className="font-mono font-semibold">₹{sgst.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-black text-slate-900">
                <span>Total Amount:</span>
                <span className="font-mono text-[#3e83f7]">₹{invoice.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* 5. Footer Signature Stamp */}
          <div className="pt-6 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <div className="flex items-center gap-1.5 text-emerald-600 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Digitally Verified &amp; Signed via Alpha Key Vault</span>
            </div>
            <span>Page 1 of 1</span>
          </div>
        </div>
      </div>
    </div>
  );
};
