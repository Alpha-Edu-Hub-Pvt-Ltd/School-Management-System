'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';
import type { ModuleDefinition, ModuleKey } from '@/lib/auth/module-registry';
import { SchoolAdminInviteCard } from './SchoolAdminInviteCard';

interface ModuleRow extends ModuleDefinition {
  enabled: boolean;
  explicitlySet: boolean;
}

export interface InstitutionModulesPanelProps {
  institutionId: string;
  institutionName?: string;
}

const PHASE_BADGE: Record<string, string> = {
  P0: 'bg-blue-50 text-blue-700 border-blue-200',
  P1: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  P2: 'bg-slate-100 text-slate-600 border-slate-200',
  legacy: 'bg-amber-50 text-amber-700 border-amber-200',
};

export const InstitutionModulesPanel: React.FC<InstitutionModulesPanelProps> = ({
  institutionId,
  institutionName,
}) => {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<ModuleKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/institutions/${institutionId}/modules`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Could not load module settings.');
      } else {
        setModules(data.modules || []);
      }
    } catch {
      setError('Network error loading modules.');
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  const toggleModule = async (mod: ModuleRow) => {
    const nextValue = !mod.enabled;
    setSavingKey(mod.key);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/institutions/${institutionId}/modules`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modules: { [mod.key]: nextValue } }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || `Failed to update ${mod.label}`);
      } else {
        setModules((prev) =>
          prev.map((row) =>
            row.key === mod.key ? { ...row, enabled: nextValue, explicitlySet: true } : row
          )
        );
        setToast(`${mod.label} ${nextValue ? 'enabled' : 'disabled'} (historical data preserved).`);
      }
    } catch {
      setError('Network error updating module.');
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#185adb]" />
        Loading ERP modules...
      </div>
    );
  }

  return (
    <>
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-[#185adb]" />
            Institution ERP Modules
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Atomic per-module switches for {institutionName || 'this school'}. Disabling removes navigation,
            blocks APIs & direct URLs, bumps permission version, and preserves all historical records.
          </p>
        </div>
        <button
          type="button"
          onClick={loadModules}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {toast && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
          {toast}
        </div>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((mod) => {
          const isSaving = savingKey === mod.key;
          return (
            <div
              key={mod.key}
              className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                mod.enabled ? 'border-[#185adb]/30 bg-blue-50/20' : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{mod.label}</span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      PHASE_BADGE[mod.phase] || PHASE_BADGE.P2
                    }`}
                  >
                    {mod.phase}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{mod.description}</p>
                {mod.dependencies.length > 0 && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Depends on: <code className="font-mono">{mod.dependencies.join(', ')}</code>
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <code className="text-[11px] font-mono text-slate-400">{mod.key}</code>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mod.enabled}
                  disabled={isSaving}
                  onClick={() => toggleModule(mod)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                    mod.enabled ? 'bg-[#185adb]' : 'bg-slate-300'
                  } ${isSaving ? 'opacity-60' : ''}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      mod.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>

    <div className="mt-5">
      <SchoolAdminInviteCard institutionId={institutionId} institutionName={institutionName} />
    </div>
    </>
  );
};

export default InstitutionModulesPanel;
