'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Clock, Loader2 } from 'lucide-react';

interface ApprovalItem {
  id: string;
  module_key: string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  title: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  requested_by_name: string | null;
  requested_by_role: string | null;
  reviewed_by_name: string | null;
  decision_note: string | null;
  requested_at: string;
}

export const ApprovalInbox: React.FC = () => {
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all' | 'approved' | 'rejected'>('pending');
  const [loading, setLoading] = useState(true);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/institution/approvals?status=${filter}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) setItems(data.approvals || []);
      else setError(data.error || 'Could not load approval requests.');
    } catch {
      setError('Network error loading approvals.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setDecidingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/institution/approvals/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Decision failed.');
      } else {
        await load();
      }
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
              filter === tab
                ? 'bg-[#185adb] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#185adb]" />
          Loading approval inbox...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          No {filter === 'all' ? '' : filter} approval requests found.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                    {item.module_key}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Requested by {item.requested_by_name || 'Staff'} ({item.requested_by_role || 'user'}) ·{' '}
                  {new Date(item.requested_at).toLocaleString()}
                </p>
              </div>

              {item.status === 'pending' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={decidingId === item.id}
                    onClick={() => decide(item.id, 'reject')}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={decidingId === item.id}
                    onClick={() => decide(item.id, 'approve')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-700">
                  <Clock className="h-3 w-3" />
                  {item.status}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ApprovalInbox;
