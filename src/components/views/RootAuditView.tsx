'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Loader2,
  UserCheck,
  AlertTriangle,
  KeyRound,
  Lock,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface RootAuditRow {
  id: string;
  actor_name: string;
  actor_email: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string;
  ip_address: string | null;
  severity: string;
  created_at: string;
  isRootActor: boolean;
}

type AuditFilter = 'all' | 'other_admins' | 'impersonation' | 'financial' | 'destructive';

export const RootAuditView: React.FC = () => {
  const { error: toastError } = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<RootAuditRow[]>([]);
  const [filter, setFilter] = useState<AuditFilter>('all');
  const [search, setSearch] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/superadmin/root-controls', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load root audit logs');
      setLogs(data.rootAuditLogs || []);
    } catch (err: any) {
      toastError(err?.message || 'Unable to load root audit trail');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((row) => {
      if (filter === 'other_admins' && row.isRootActor) return false;
      if (filter === 'impersonation') {
        const hay = `${row.action} ${row.details}`.toLowerCase();
        if (!hay.includes('impersonat') && !hay.includes('password') && !hay.includes('credential') && !hay.includes('login')) {
          return false;
        }
      }
      if (filter === 'financial') {
        const hay = `${row.action} ${row.entity} ${row.details}`.toLowerCase();
        if (!hay.includes('razorpay') && !hay.includes('plan') && !hay.includes('subscription') && !hay.includes('fee')) {
          return false;
        }
      }
      if (filter === 'destructive') {
        const hay = `${row.action} ${row.details}`.toLowerCase();
        if (
          row.severity !== 'critical' &&
          !hay.includes('delete') &&
          !hay.includes('maintenance') &&
          !hay.includes('backup')
        ) {
          return false;
        }
      }

      if (!q) return true;
      return (
        row.actor_email?.toLowerCase().includes(q) ||
        row.actor_name?.toLowerCase().includes(q) ||
        row.action?.toLowerCase().includes(q) ||
        row.details?.toLowerCase().includes(q) ||
        row.entity?.toLowerCase().includes(q)
      );
    });
  }, [logs, filter, search]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-sky-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Root Audit Trail &amp; Impersonation Log
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-slate-900 text-white">
                Root Owner Only
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Monitor every privileged action, credential rotation, impersonation, and plan change across all super admins.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'other_admins', label: 'Other Super Admins' },
                { id: 'impersonation', label: 'Impersonation & Credentials' },
                { id: 'financial', label: 'Financial & Razorpay' },
                { id: 'destructive', label: 'Destructive & Maintenance' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  'px-3 py-1.5 rounded-xl transition-colors cursor-pointer',
                  filter === f.id
                    ? 'bg-[#3e83f7] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, details..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#3e83f7]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#3e83f7]" />
            Loading root audit feed...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No matching audit events found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] font-mono font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((row) => (
                  <tr key={row.id} className="hover:bg-sky-50/30">
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                      {new Date(row.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        {row.isRootActor ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#3e83f7] shrink-0" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                        <span>{row.actor_email || row.actor_name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {row.isRootActor ? 'Root Owner' : 'Admin / Staff'}
                        {row.ip_address ? ` · ${row.ip_address}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-700">
                      {row.action}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-md">{row.details}</td>
                    <td className="py-3 px-4">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase',
                          row.severity === 'critical'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : row.severity === 'warning'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-sky-50 text-[#3e83f7] border border-sky-200/80'
                        )}
                      >
                        {row.severity === 'critical' && <AlertTriangle className="w-3 h-3" />}
                        {row.severity === 'warning' && <KeyRound className="w-3 h-3" />}
                        {row.severity || 'info'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
