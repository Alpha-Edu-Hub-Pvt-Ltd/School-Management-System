'use client';

import React, { useState, useEffect } from 'react';
import { X, Activity, Server, Database, Shield, HardDrive, RefreshCw } from 'lucide-react';
import { SystemHealthItem } from '@/types';

interface SystemHealthModalProps {
  isOpen: boolean;
  onClose: () => void;
  services: SystemHealthItem[];
}

export const SystemHealthModal: React.FC<SystemHealthModalProps> = ({
  isOpen,
  onClose,
  services,
}) => {
  const [liveData, setLiveData] = useState<SystemHealthItem[]>(services);
  const [dbPing, setDbPing] = useState<number>(18);
  const [refreshing, setRefreshing] = useState(false);

  const fetchHealth = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/system-health');
      const data = await res.json();
      if (data.success) {
        setLiveData(data.services || []);
        if (data.primaryDbPingMs) {
          setDbPing(data.primaryDbPingMs);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchHealth();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">System Health & Telemetry</h3>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200">
                  All Systems Operational
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Supabase Multi-Tenant PostgreSQL & Edge Infrastructure
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchHealth}
              disabled={refreshing}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              title="Refresh Health"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Real-time Telemetry Stats */}
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">DB Query Latency</span>
              <span className="text-lg font-bold text-slate-900">{dbPing} ms</span>
              <span className="text-[10px] text-emerald-600 block font-medium">Optimal</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">SLA Uptime</span>
              <span className="text-lg font-bold text-slate-900">99.98%</span>
              <span className="text-[10px] text-emerald-600 block font-medium">Last 30 Days</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[11px] font-medium text-slate-400 block">Tenant Shards</span>
              <span className="text-lg font-bold text-slate-900">24 / 24</span>
              <span className="text-[10px] text-emerald-600 block font-medium">Isolated</span>
            </div>
          </div>

          {/* Service items */}
          <div className="space-y-2 pt-2">
            {(liveData.length > 0 ? liveData : services).map((srv) => (
              <div
                key={srv.id || srv.service_name}
                className="p-3.5 rounded-xl border border-slate-100 bg-white hover:bg-slate-50/60 transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-50" />
                  <div>
                    <p className="text-xs font-semibold text-slate-800">{srv.service_name}</p>
                    <span className="text-[10px] text-slate-400">
                      Uptime: {srv.uptime_percentage}% • Latency: {srv.latency_ms}ms
                    </span>
                  </div>
                </div>

                <span className="px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 bg-emerald-50 rounded-full border border-emerald-100">
                  {srv.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
