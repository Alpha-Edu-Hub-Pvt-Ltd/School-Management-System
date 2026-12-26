'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Percent, RotateCcw, ArrowRightLeft, Loader2 } from 'lucide-react';

export const FinanceErpTabs: React.FC = () => {
  const [tab, setTab] = useState<'handoffs' | 'discounts' | 'refunds'>('handoffs');
  const [handoffs, setHandoffs] = useState<any[]>([]);
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, dRes, rRes] = await Promise.all([
        fetch('/api/institution/fees/handoffs', { cache: 'no-store' }),
        fetch('/api/institution/fees/discounts', { cache: 'no-store' }),
        fetch('/api/institution/fees/refunds', { cache: 'no-store' }),
      ]);
      const [hData, dData, rData] = await Promise.all([
        hRes.json().catch(() => ({})),
        dRes.json().catch(() => ({})),
        rRes.json().catch(() => ({})),
      ]);
      if (hData.success) setHandoffs(hData.handoffs || []);
      if (dData.success) setDiscounts(dData.discounts || []);
      if (rData.success) setRefunds(rData.refunds || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const completeHandoff = async (applicationId: string) => {
    setMsg(null);
    const res = await fetch('/api/institution/fees/handoffs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ application_id: applicationId }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setMsg(`Marked handoff ${data.handoff.admission_number} complete.`);
      await load();
    } else {
      setMsg(data.error || 'Could not complete handoff.');
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <h3 className="text-sm font-semibold text-slate-900">Finance ERP Workflows</h3>
        <div className="flex gap-1.5">
          {[
            { id: 'handoffs', label: `Handoffs (${handoffs.length})`, icon: ArrowRightLeft },
            { id: 'discounts', label: `Discounts (${discounts.length})`, icon: Percent },
            { id: 'refunds', label: `Refunds (${refunds.length})`, icon: RotateCcw },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.id ? 'bg-[#185adb] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-medium text-[#185adb]">{msg}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#185adb]" />
          Loading Finance workflows...
        </div>
      ) : tab === 'handoffs' ? (
        <div className="space-y-2">
          {handoffs.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{h.student_name} ({h.admission_number})</div>
                <div className="text-slate-500">{h.target_class_grade} · Expected Fee: ₹{Number(h.finance_fee_due || 0)}</div>
              </div>
              <button
                type="button"
                onClick={() => completeHandoff(h.id)}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Acknowledge
              </button>
            </div>
          ))}
          {handoffs.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No pending admission handoffs.</p>}
        </div>
      ) : tab === 'discounts' ? (
        <div className="space-y-2">
          {discounts.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{d.title} — {d.student_name}</div>
                <div className="text-slate-500">{d.discount_type} · ₹{Number(d.computed_amount || 0)}</div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-slate-700">{d.status}</span>
            </div>
          ))}
          {discounts.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No discount requests yet.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {refunds.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">₹{Number(r.amount || 0)} — {r.student_name}</div>
                <div className="text-slate-500">{r.reason}</div>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-amber-700">{r.status}</span>
            </div>
          ))}
          {refunds.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No refund requests yet.</p>}
        </div>
      )}
    </div>
  );
};

export default FinanceErpTabs;
