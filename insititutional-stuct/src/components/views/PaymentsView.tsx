'use client';

import React from 'react';
import { CreditCard, Download, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { Institution } from '@/types';

interface PaymentsViewProps {
  institutions: Institution[];
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ institutions }) => {
  const activeInstitution = institutions[0];
  const fee = activeInstitution ? parseFloat(activeInstitution.monthly_fee?.toString() || '0') : 0;

  const handleExport = () => {
    const payload = {
      title: 'Alpha Edu Hub Billing Ledger',
      generatedAt: new Date().toISOString(),
      activeMRR: fee,
      invoices: activeInstitution
        ? [
            {
              invoiceNumber: 'INV-2026-001',
              tenant: activeInstitution.name,
              plan: activeInstitution.plan_id,
              period: '01 Nov 2026 – 30 Nov 2026',
              amount: fee,
              status: 'Settled',
            },
          ]
        : [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `billing_ledger_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            Billing Ledger
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Institutional Payments & Invoices
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track subscription fee collections, recurring automated payouts, and GST tax invoices
          </p>
        </div>

        <button
          onClick={handleExport}
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white/90 backdrop-blur-sm border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-slate-400" />
          <span>Export Ledger</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Total Collected (Nov 2026)</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">₹{fee.toLocaleString('en-IN')}</span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">100% on-time settlement</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Next Billing Cycle</span>
          <span className="text-2xl font-bold text-indigo-600 block mt-1">01 Dec 2026</span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">Automated direct debit</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Overdue Invoices</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">₹0</span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">Zero default accounts</span>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Recent Platform Invoices</h3>
          <span className="text-xs text-slate-400">
            {activeInstitution ? '1 recorded invoice' : '0 recorded invoices'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Institution Tenant</th>
                <th className="py-3 px-4">Plan Tier</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeInstitution && (
                <tr className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                    INV-2026-001
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">
                    {activeInstitution.name}
                  </td>
                  <td className="py-3.5 px-4 capitalize">
                    <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                      {activeInstitution.plan_id}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500">
                    01 Nov 2026 – 30 Nov 2026
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    ₹{fee.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Paid
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                      Download PDF
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
