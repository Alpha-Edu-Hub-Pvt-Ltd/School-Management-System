'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Bus,
  CreditCard,
  Loader2,
  Nfc,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

type DashboardFilter =
  | 'all'
  | 'admin'
  | 'finance'
  | 'admissions'
  | 'exams'
  | 'operations'
  | 'faculty'
  | 'rfid';

interface ActivityLogEntry {
  id: string;
  dashboard: Exclude<DashboardFilter, 'all'>;
  dashboardLabel: string;
  actor: string;
  action: string;
  entity: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

const DASHBOARD_TABS: {
  id: DashboardFilter;
  label: string;
  icon: React.ElementType;
  badgeClass: string;
}[] = [
  { id: 'all', label: 'All Dashboards', icon: Activity, badgeClass: 'bg-slate-100 text-slate-700' },
  { id: 'admin', label: 'Administration', icon: ShieldCheck, badgeClass: 'bg-sky-50 text-[#185adb]' },
  { id: 'finance', label: 'Finance', icon: CreditCard, badgeClass: 'bg-violet-50 text-violet-700' },
  { id: 'admissions', label: 'Admissions', icon: UserCheck, badgeClass: 'bg-teal-50 text-teal-700' },
  { id: 'exams', label: 'Examinations', icon: Award, badgeClass: 'bg-amber-50 text-amber-800' },
  { id: 'operations', label: 'Operations & Transport', icon: Bus, badgeClass: 'bg-cyan-50 text-cyan-800' },
  { id: 'faculty', label: 'Faculty & Academics', icon: BookOpen, badgeClass: 'bg-emerald-50 text-emerald-700' },
  { id: 'rfid', label: 'RFID / Kiosk', icon: Nfc, badgeClass: 'bg-indigo-50 text-indigo-700' },
];

export default function InstitutionActivityLogsPage() {
  const { showToast } = useToast();
  const [selectedDashboard, setSelectedDashboard] = useState<DashboardFilter>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const loadLogs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/activity-logs');
      const json = await res.json();
      if (json.success) {
        setLogs(json.logs || []);
        setCounts(json.counts || {});
      } else {
        showToast(json.error || 'Failed to load activity logs', 'error');
      }
    } catch {
      showToast('Failed to load activity logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (selectedDashboard !== 'all' && entry.dashboard !== selectedDashboard) return false;
      if (!q) return true;
      return (
        entry.actor.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.dashboardLabel.toLowerCase().includes(q)
      );
    });
  }, [logs, search, selectedDashboard]);

  const tabMetaMap = useMemo(() => {
    const map = new Map<string, (typeof DASHBOARD_TABS)[number]>();
    DASHBOARD_TABS.forEach((t) => map.set(t.id, t));
    return map;
  }, []);

  return (
    <div className="space-y-4 pb-16">
      {/* Dashboard Toggle Bar */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
          <div className="text-xs font-semibold text-slate-700">
            Filter by Portal <span className="text-slate-400 font-normal">({visibleLogs.length} entries)</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, action, details..."
                className="h-8 pl-8 pr-3 w-full sm:w-64 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={loading}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DASHBOARD_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = selectedDashboard === tab.id;
            const count = counts[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedDashboard(tab.id)}
                className={cn(
                  'h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-between gap-2 border transition-colors cursor-pointer',
                  active
                    ? 'bg-[#185adb] text-white border-[#185adb] font-semibold'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-full text-[10px] tabular-nums font-semibold shrink-0',
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Activity Feed Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="px-4 py-2.5">Time</th>
              <th className="px-4 py-2.5">Dashboard</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Action</th>
              <th className="px-4 py-2.5">Work / Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && visibleLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-400">
                  Loading campus activity...
                </td>
              </tr>
            ) : visibleLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-400">
                  No activity recorded for this dashboard filter yet.
                </td>
              </tr>
            ) : (
              visibleLogs.map((entry) => {
                const meta = tabMetaMap.get(entry.dashboard);
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {entry.timestamp
                        ? new Date(entry.timestamp).toLocaleString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[11px] font-semibold',
                          meta?.badgeClass || 'bg-slate-100 text-slate-700'
                        )}
                      >
                        {entry.dashboardLabel}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                      {entry.actor}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded text-[11px] font-mono font-semibold',
                          entry.severity === 'critical'
                            ? 'bg-rose-50 text-rose-700'
                            : entry.severity === 'warning'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                        )}
                      >
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {entry.details || '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
