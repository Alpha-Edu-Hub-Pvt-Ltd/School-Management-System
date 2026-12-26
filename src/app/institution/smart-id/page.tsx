'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { QrCode, ShieldOff, Loader2, ScanLine } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';
import { SmartIdScannerModal } from '@/components/shared/SmartIdScannerModal';

export default function SmartIdPage() {
  const [cards, setCards] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'cards' | 'logs'>('cards');
  const [loading, setLoading] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, lRes] = await Promise.all([
        fetch('/api/institution/smart-id', { cache: 'no-store' }),
        fetch('/api/institution/smart-id/logs', { cache: 'no-store' }),
      ]);
      const [cData, lData] = await Promise.all([cRes.json().catch(() => ({})), lRes.json().catch(() => ({}))]);
      if (cData.success) setCards(cData.cards || []);
      if (lData.success) setLogs(lData.logs || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = async (cardId: string) => {
    const res = await fetch(`/api/institution/smart-id/${cardId}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lost: true, reason: 'reported_lost' }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setMsg(`Card ${data.card.card_number} deactivated.`);
      await load();
    } else {
      setMsg(data.error || 'Failed to revoke card.');
    }
  };

  return (
    <ModuleGate moduleKey="smart_id">
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <QrCode className="h-6 w-6 text-[#185adb]" />
              Smart ID Card Center
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Zero-PII revocable QR identifiers validated server-side per role and institution.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144bb8]"
          >
            <ScanLine className="h-4 w-4" />
            Verify Card
          </button>
        </div>

        <div className="flex gap-2">
          {(['cards', 'logs'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize ${
                tab === t ? 'bg-[#185adb] text-white' : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              {t === 'cards' ? `Issued Cards (${cards.length})` : `Scan History (${logs.length})`}
            </button>
          ))}
        </div>

        {msg && <div className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">{msg}</div>}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading Smart ID registry...
          </div>
        ) : tab === 'cards' ? (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Card #</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Token Ref</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cards.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-mono text-[11px]">{c.card_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{c.full_name}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{c.token_prefix}••••</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${c.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(c.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                        >
                          <ShieldOff className="h-3 w-3" />
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {cards.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">No Smart ID cards issued yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{l.card_number || 'Unknown'} · {l.scan_purpose}</div>
                  <div className="text-slate-500">Scanned by {l.scanner_role} · {new Date(l.scanned_at).toLocaleString()}</div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${l.outcome === 'allowed' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                  {l.outcome}
                </span>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-sm text-slate-500">No scan logs recorded yet.</div>
            )}
          </div>
        )}

        {showScanner && <SmartIdScannerModal onClose={() => { setShowScanner(false); load(); }} />}
      </div>
    </ModuleGate>
  );
}
