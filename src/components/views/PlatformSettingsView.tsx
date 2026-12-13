'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { SystemHealthItem } from '@/types';

interface PlatformSettingsViewProps {
  services: SystemHealthItem[];
}

export const PlatformSettingsView: React.FC<PlatformSettingsViewProps> = () => {
  const [liveServices, setLiveServices] = useState<SystemHealthItem[] | null>(null);
  const [queryTime, setQueryTime] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    setRefreshing(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/system-health', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'System health data is unavailable.');
      }
      setLiveServices(Array.isArray(data.services) ? data.services : []);
      setQueryTime(typeof data.primaryDbPingMs === 'number' ? data.primaryDbPingMs : null);
    } catch (err) {
      setLiveServices(null);
      setQueryTime(null);
      setLoadError(err instanceof Error ? err.message : 'System health data is unavailable.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
    const handlePlatformRefresh = () => void fetchHealth();
    window.addEventListener('platform-data-changed', handlePlatformRefresh);
    window.addEventListener('refresh-active-view', handlePlatformRefresh);
    return () => {
      window.removeEventListener('platform-data-changed', handlePlatformRefresh);
      window.removeEventListener('refresh-active-view', handlePlatformRefresh);
    };
  }, [fetchHealth]);

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Infrastructure Status</h3>
            <p className="text-[11px] text-slate-400">Database-backed health telemetry</p>
          </div>
        </div>
        <button
          onClick={() => void fetchHealth()}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#3e83f7]' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-center">
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-[11px] font-medium text-slate-400 block">Health Query Time</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">{queryTime === null ? '—' : `${queryTime} ms`}</span>
          <span className="text-[10px] text-slate-500 block">Current request</span>
        </div>
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-[11px] font-medium text-slate-400 block">SLA Platform Uptime</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">—</span>
          <span className="text-[10px] text-slate-500 block">No persisted uptime history</span>
        </div>
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
          <span className="text-[11px] font-medium text-slate-400 block">Tenant Data Shards</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">—</span>
          <span className="text-[10px] text-slate-500 block">Not tracked</span>
        </div>
      </div>

      {loadError && <p role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700">{loadError}</p>}
      {!loadError && liveServices?.length === 0 && (
        <p className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
          No system health records are present in the database.
        </p>
      )}
      {liveServices?.map((srv) => {
        const status = String(srv.status || '').toLowerCase();
        const healthy = status === 'healthy' || status === 'operational';
        const degraded = status === 'degraded';
        const statusClass = healthy ? 'text-emerald-700 bg-emerald-50 border-emerald-100' : degraded ? 'text-amber-700 bg-amber-50 border-amber-100' : 'text-slate-600 bg-slate-100 border-slate-200';
        const dotClass = healthy ? 'bg-emerald-500' : degraded ? 'bg-amber-500' : 'bg-slate-400';
        return (
          <div key={srv.id || srv.service_name} className="p-3.5 rounded-xl border border-slate-100 bg-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
              <div>
                <p className="text-xs font-semibold text-slate-800">{srv.service_name}</p>
                <span className="text-[10px] text-slate-500">
                  Uptime: {srv.uptime_percentage ?? '—'}% • Latency: {srv.latency_ms ?? '—'} ms
                </span>
              </div>
            </div>
            <span className={`px-2.5 py-0.5 text-[10px] font-semibold rounded-full border ${statusClass}`}>{srv.status || 'Unknown'}</span>
          </div>
        );
      })}
    </div>
  );
};
