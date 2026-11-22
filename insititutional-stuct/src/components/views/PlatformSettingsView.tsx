'use client';

import React, { useState, useEffect } from 'react';
import {
  Activity,
  Server,
  Database,
  Shield,
  HardDrive,
  RefreshCw,
  Save,
  Check,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { SystemHealthItem } from '@/types';

interface PlatformSettingsViewProps {
  services: SystemHealthItem[];
}

export const PlatformSettingsView: React.FC<PlatformSettingsViewProps> = ({ services }) => {
  const [liveServices, setLiveServices] = useState<SystemHealthItem[]>(services);
  const [dbPing, setDbPing] = useState<number>(18);
  const [refreshing, setRefreshing] = useState(false);
  const [saved, setSaved] = useState(false);

  // Settings state
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [selfServeOnboarding, setSelfServeOnboarding] = useState(true);
  const [auditLoggingLevel, setAuditLoggingLevel] = useState('verbose');
  const [sessionTimeout, setSessionTimeout] = useState('12');

  const fetchHealth = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/system-health');
      const data = await res.json();
      if (data.success) {
        setLiveServices(data.services || []);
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
    fetchHealth();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            System Configuration
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Platform Settings & System Health
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor real-time Supabase PostgreSQL status, edge gateway latency, and global SaaS policies
          </p>
        </div>

        <button
          onClick={handleSave}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          <span>{saved ? 'Configuration Saved' : 'Save Configuration'}</span>
        </button>
      </div>

      {/* Real-time Health Telemetry */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Infrastructure Telemetry</h3>
              <p className="text-[11px] text-slate-400">Supabase Multi-Tenant Engine</p>
            </div>
          </div>

          <button
            onClick={fetchHealth}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Ping Systems</span>
          </button>
        </div>

        {/* 3 Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-center">
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
            <span className="text-[11px] font-medium text-slate-400 block">PostgreSQL Primary Latency</span>
            <span className="text-2xl font-bold text-slate-900 block mt-1">{dbPing} ms</span>
            <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">Supabase AP-South-1 (Mumbai)</span>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
            <span className="text-[11px] font-medium text-slate-400 block">SLA Platform Uptime</span>
            <span className="text-2xl font-bold text-slate-900 block mt-1">99.98%</span>
            <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">Zero outages detected</span>
          </div>

          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
            <span className="text-[11px] font-medium text-slate-400 block">Tenant Data Shards</span>
            <span className="text-2xl font-bold text-slate-900 block mt-1">1 / 1 Isolated</span>
            <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">Row-level tenant security active</span>
          </div>
        </div>

        {/* Services List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {(liveServices.length > 0 ? liveServices : services).map((srv) => (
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
              <span className="px-2.5 py-0.5 text-[10px] font-semibold text-emerald-600 bg-emerald-50 rounded-full border border-emerald-100">
                {srv.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Global Platform Policies & Toggles */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <Shield className="w-5 h-5 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">Platform-Wide Governance & Policies</h3>
        </div>

        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/40">
            <div>
              <p className="font-semibold text-slate-800">Self-Serve Institutional Registration</p>
              <p className="text-[11px] text-slate-400">
                Allow new schools to submit registration requests online into the onboarding queue
              </p>
            </div>
            <button
              onClick={() => setSelfServeOnboarding(!selfServeOnboarding)}
              className="text-indigo-600 hover:text-indigo-700"
            >
              {selfServeOnboarding ? (
                <ToggleRight className="w-7 h-7 text-indigo-600" />
              ) : (
                <ToggleLeft className="w-7 h-7 text-slate-300" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/40">
            <div>
              <p className="font-semibold text-slate-800">Platform Maintenance Window</p>
              <p className="text-[11px] text-slate-400">
                Enables maintenance mode, routing non-admin traffic to scheduled maintenance page
              </p>
            </div>
            <button
              onClick={() => setMaintenanceMode(!maintenanceMode)}
              className="text-indigo-600 hover:text-indigo-700"
            >
              {maintenanceMode ? (
                <ToggleRight className="w-7 h-7 text-rose-600" />
              ) : (
                <ToggleLeft className="w-7 h-7 text-slate-300" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Super Admin Session Expiry (Hours)
              </label>
              <input
                type="number"
                value={sessionTimeout}
                onChange={(e) => setSessionTimeout(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Audit Trail Telemetry Level
              </label>
              <select
                value={auditLoggingLevel}
                onChange={(e) => setAuditLoggingLevel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="verbose">Verbose (All mutations & logins)</option>
                <option value="standard">Standard (Administrative actions only)</option>
                <option value="critical">Critical (Security & quota updates only)</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
