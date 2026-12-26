'use client';

import React, { useEffect, useState } from 'react';
import { FileClock, Loader2, ShieldAlert } from 'lucide-react';
import { PermissionGate } from '@/components/shared/PermissionGate';

interface AuditRow {
  id: string;
  actor_name: string;
  actor_email: string;
  actor_role?: string | null;
  action: string;
  entity: string;
  module_key?: string | null;
  details: string;
  severity: string;
  time_ago?: string;
  created_at: string;
}

export default function InstitutionAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/audit-logs?limit=100', { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;
        if (res.ok && data.success) setLogs(data.logs || []);
        else setError(data.error || 'Could not load audit logs.');
      } catch {
        if (active) setError('Network error loading audit logs.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <PermissionGate permission="audit_logs:view" showForbiddenState>
      <div className="space-y-6 p-4 md:p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <FileClock className="h-6 w-6 text-[#185adb]" />
            Institution Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tamper-evident record of security, RBAC, approval, and sensitive operational events scoped to your campus.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading audit history...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Module / Entity</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                  <th className="px-4 py-3 text-right font-semibold">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.severity === 'critical'
                            ? 'bg-red-50 text-red-700'
                            : row.severity === 'warning'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {row.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{row.actor_name}</div>
                      <div className="text-[11px] text-slate-500">{row.actor_email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{row.module_key || row.entity}</td>
                    <td className="max-w-md px-4 py-3 text-slate-600">{row.details}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-400">
                      {row.time_ago || new Date(row.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      No audit events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PermissionGate>
  );
}
