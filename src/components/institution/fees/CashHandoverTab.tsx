'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Landmark,
  Loader2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export function CashHandoverTab() {
  const { showToast } = useToast();
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [breakdown, setBreakdown] = useState({
    expectedCash: 0,
    expectedBank: 0,
    cashCount: 0,
    bankCount: 0,
  });
  const [existingHandover, setExistingHandover] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const [form, setForm] = useState({
    counted_cash: '',
    deposited_to: 'School Bank Account',
    bank_deposit_ref: '',
    clerk_notes: '',
  });

  const loadHandover = async (dateStr = selectedDate) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/institution/fees/handover?date=${dateStr}`, { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setBreakdown(json.breakdown || { expectedCash: 0, expectedBank: 0, cashCount: 0, bankCount: 0 });
        setExistingHandover(json.existingHandover || null);
        setHistory(json.history || []);
        if (json.existingHandover) {
          setForm({
            counted_cash: String(Number(json.existingHandover.counted_cash || 0)),
            deposited_to: json.existingHandover.deposited_to || 'School Bank Account',
            bank_deposit_ref: json.existingHandover.bank_deposit_ref || '',
            clerk_notes: json.existingHandover.clerk_notes || '',
          });
        } else {
          setForm({
            counted_cash: String(Number(json.breakdown?.expectedCash || 0)),
            deposited_to: 'School Bank Account',
            bank_deposit_ref: '',
            clerk_notes: '',
          });
        }
      }
    } catch {
      showToast('Failed to load cash handover', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHandover(selectedDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/fees/handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_handover',
          handover_date: selectedDate,
          counted_cash: Number(form.counted_cash || 0),
          deposited_to: form.deposited_to,
          bank_deposit_ref: form.bank_deposit_ref,
          clerk_notes: form.clerk_notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to submit handover');
      showToast(json.message, 'success');
      await loadHandover(selectedDate);
    } catch (err: any) {
      showToast(err?.message || 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const countedNum = Number(form.counted_cash || 0);
  const variance = countedNum - breakdown.expectedCash;

  return (
    <div className="p-4 sm:p-5 space-y-5">
      {/* Top Day Selector & System Totals */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none"
            />
          </div>
          {existingHandover && (
            <span
              className={cn(
                'px-2.5 py-1 rounded-full text-[11px] font-bold border',
                existingHandover.status === 'VERIFIED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : existingHandover.status === 'FLAGGED'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              )}
            >
              {existingHandover.status === 'VERIFIED'
                ? 'Verified by Principal'
                : existingHandover.status === 'FLAGGED'
                ? 'Flagged for Review'
                : 'Submitted · Awaiting Principal'}
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          <span>Loading drawer reconciliation...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: System Expected Breakdown */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                System Ledger for {selectedDate}
              </h4>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200/80">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">Counter Cash Collected</div>
                      <div className="text-[11px] text-slate-500">{breakdown.cashCount} receipt(s)</div>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    ₹{breakdown.expectedCash.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200/80">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">Bank / UPI / Razorpay</div>
                      <div className="text-[11px] text-slate-500">{breakdown.bankCount} settlement(s)</div>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#185adb] text-sm">
                    ₹{breakdown.expectedBank.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
                  <span className="font-bold text-slate-700">Total Day Collection</span>
                  <span className="font-mono font-bold text-slate-900">
                    ₹{(breakdown.expectedCash + breakdown.expectedBank).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: End-of-Day Drawer Close Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#185adb]" />
                <h4 className="text-sm font-bold text-slate-900">End-of-Day Drawer Close &amp; Deposit</h4>
              </div>
              <span
                className={cn(
                  'px-2.5 py-1 rounded-full font-mono font-bold border text-[11px]',
                  variance === 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                )}
              >
                {variance === 0
                  ? 'Variance: ₹0 (Exact)'
                  : `Variance: ${variance > 0 ? '+' : ''}₹${variance.toLocaleString('en-IN')}`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Physical Cash Counted (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.counted_cash}
                  onChange={(e) => setForm({ ...form, counted_cash: e.target.value })}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Deposited To</label>
                <select
                  value={form.deposited_to}
                  onChange={(e) => setForm({ ...form, deposited_to: e.target.value })}
                  className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="School Bank Account">School Bank Account</option>
                  <option value="Principal Safe / Vault">Principal Safe / Vault</option>
                  <option value="Petty Cash Reserve">Petty Cash Reserve</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bank Deposit Slip / UTR Ref</label>
                <input
                  type="text"
                  value={form.bank_deposit_ref}
                  onChange={(e) => setForm({ ...form, bank_deposit_ref: e.target.value })}
                  placeholder="Slip # or UTR"
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Clerk Remarks</label>
                <input
                  type="text"
                  value={form.clerk_notes}
                  onChange={(e) => setForm({ ...form, clerk_notes: e.target.value })}
                  placeholder={variance !== 0 ? 'Explain cash variance...' : 'Optional notes'}
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {variance !== 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Counter cash differs from system receipts by ₹{Math.abs(variance).toLocaleString('en-IN')}. This will be highlighted for Principal review in Analysis.</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{existingHandover ? 'Update Handover' : 'Submit EOD Handover'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Handover History */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 text-xs font-bold text-slate-800">
            Recent End-of-Day Handovers ({history.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Expected Cash</th>
                  <th className="px-4 py-2.5">Counted Cash</th>
                  <th className="px-4 py-2.5">Variance</th>
                  <th className="px-4 py-2.5">Bank / UPI</th>
                  <th className="px-4 py-2.5">Deposit Ref</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => {
                  const v = Number(h.variance || 0);
                  return (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                        {String(h.handover_date).slice(0, 10)}
                      </td>
                      <td className="px-4 py-2.5 font-mono">₹{Number(h.expected_cash || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">₹{Number(h.counted_cash || 0).toLocaleString('en-IN')}</td>
                      <td className={cn('px-4 py-2.5 font-mono font-bold', v === 0 ? 'text-emerald-600' : 'text-rose-600')}>
                        {v === 0 ? '₹0' : `${v > 0 ? '+' : ''}₹${v.toLocaleString('en-IN')}`}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#185adb]">₹{Number(h.expected_bank || 0).toLocaleString('en-IN')}</td>
                      <td className="px-4 py-2.5 text-slate-600">{h.bank_deposit_ref || h.deposited_to || '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                            h.status === 'VERIFIED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : h.status === 'FLAGGED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          )}
                        >
                          {h.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
