'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, Activity, RefreshCw } from 'lucide-react';
import { SystemHealthItem } from '@/types';

interface SystemHealthModalProps {
  isOpen: boolean;
  onClose: () => void;
  services: SystemHealthItem[];
}

export const SystemHealthModal: React.FC<SystemHealthModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [liveData, setLiveData] = useState<SystemHealthItem[] | null>(null);
  const [dbPing, setDbPing] = useState<number | null>(null);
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

      setLiveData(Array.isArray(data.services) ? data.services : []);
      setDbPing(typeof data.primaryDbPingMs === 'number' ? data.primaryDbPingMs : null);
    } catch (err) {
      setLiveData(null);
      setDbPing(null);
      setLoadError(err instanceof Error ? err.message : 'System health data is unavailable.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) void fetchHealth();
  }, [isOpen, fetchHealth]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">System Health & Metrics</h3>
              <p className="text-xs text-slate-400">Persisted platform health telemetry</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void fetchHealth()}
              disabled={refreshing}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              title="Refresh Health"
              aria-label="Refresh health data"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#3e83f7]' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              aria-label="Close system health"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">Health Query Time</span>
              <span className="text-lg font-bold text-slate-900">
                {dbPing === null ? '—' : `${dbPing} ms`}
              </span>
              <span className="text-[10px] text-slate-500 block">Current request</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">SLA Uptime</span>
              <span className="text-lg font-bold text-slate-900">—</span>
              <span className="text-[10px] text-slate-500 block">No persisted period data</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">Tenant Shards</span>
              <span className="text-lg font-bold text-slate-900">—</span>
              <span className="text-[10px] text-slate-500 block">Not tracked</span>
            </div>
          </div>

          {loadError && (
            <p role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700">
              {loadError}
            </p>
          )}

          {!loadError && liveData !== null && liveData.length === 0 && (
            <p className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
              No system health records are present in the database.
            </p>
          )}

          {liveData?.map((srv) => {
            const status = String(srv.status || '').toLowerCase();
            const healthy = status === 'healthy' || status === 'operational';
            const degraded = status === 'degraded';
            const statusClass = healthy
              ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
              : degraded
                ? 'text-amber-700 bg-amber-50 border-amber-100'
                : 'text-slate-600 bg-slate-100 border-slate-200';
            const dotClass = healthy
              ? 'bg-emerald-500'
              : degraded
                ? 'bg-amber-500'
                : 'bg-slate-400';

            return (
              <div
                key={srv.id || srv.service_name}
                className="p-3.5 rounded-xl border border-slate-100 bg-white flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
                  <div>
                    <p className="text-xs font-semibold text-slate-800">{srv.service_name}</p>
                    <span className="text-[10px] text-slate-500">
                      Uptime: {srv.uptime_percentage ?? '—'}%
                      {' • '}
                      Latency: {srv.latency_ms ?? '—'} ms
                    </span>
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${statusClass}`}>
                  {srv.status || 'Unknown'}
                </span>
              </div>
            );
          })}

          {liveData === null && !loadError && (
            <p className="text-sm text-slate-500">Health telemetry has not been loaded.</p>
          )}
        </div>
      </div>
    </div>
  );
};
