'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  CreditCard,
  Trash2,
  Power,
  Lock,
  Save,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  KeyRound,
  Layers,
  Building2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface MaintenanceState {
  enabled: boolean;
  readOnly: boolean;
  message: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface InstRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  plan_id: string | null;
  monthly_fee: number | string | null;
  student_count: number | null;
  staff_count: number | null;
}

interface PlanRow {
  id: string;
  name: string;
  monthly_price: number | string;
  student_limit: number;
  staff_limit: number;
  description: string | null;
  is_active: boolean;
}

export const DestructiveFinanceView: React.FC<{ onPlatformChanged?: () => void }> = ({
  onPlatformChanged,
}) => {
  const { success, error: toastError } = useToast();

  const [loading, setLoading] = useState(true);
  const [maintenance, setMaintenance] = useState<MaintenanceState>({
    enabled: false,
    readOnly: false,
    message: 'Scheduled platform maintenance is in progress. Please check back shortly.',
    updatedAt: null,
    updatedBy: null,
  });
  const [institutions, setInstitutions] = useState<InstRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [r2Configured, setR2Configured] = useState(false);

  // Maintenance saving
  const [savingMaint, setSavingMaint] = useState(false);
  const [togglingInstId, setTogglingInstId] = useState<string | null>(null);

  // Razorpay Vault State (Popup Modal)
  const [isGatewayModalOpen, setIsGatewayModalOpen] = useState(false);
  const [gwInstId, setGwInstId] = useState('');
  const [gwSummary, setGwSummary] = useState<any>(null);
  const [gwLoading, setGwLoading] = useState(false);
  const [gwKeyId, setGwKeyId] = useState('');
  const [gwKeySecret, setGwKeySecret] = useState('');
  const [gwWebhookSecret, setGwWebhookSecret] = useState('');
  const [gwEnabled, setGwEnabled] = useState(true);
  const [gwVerify, setGwVerify] = useState(true);
  const [savingGw, setSavingGw] = useState(false);
  const [removingGw, setRemovingGw] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Plan editor state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planDraft, setPlanDraft] = useState<{
    monthlyPrice: string;
    studentLimit: string;
    staffLimit: string;
    description: string;
    isActive: boolean;
  }>({ monthlyPrice: '0', studentLimit: '500', staffLimit: '50', description: '', isActive: true });
  const [savingPlan, setSavingPlan] = useState(false);

  // Hard Delete State
  const [deleteInstId, setDeleteInstId] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [deletingInst, setDeletingInst] = useState(false);

  const loadRootControls = useCallback(async () => {
    try {
      const res = await fetch('/api/superadmin/root-controls', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load root controls');
      setMaintenance(data.maintenance);
      setInstitutions(data.institutions || []);
      setPlans(data.plans || []);
      setR2Configured(Boolean(data.r2Configured));
      if (!gwInstId && data.institutions?.length > 0) {
        setGwInstId(data.institutions[0].id);
      }
      if (!deleteInstId && data.institutions?.length > 0) {
        setDeleteInstId(data.institutions[0].id);
      }
    } catch (err: any) {
      toastError(err?.message || 'Unable to load Root Controls');
    } finally {
      setLoading(false);
    }
  }, [gwInstId, deleteInstId, toastError]);

  useEffect(() => {
    loadRootControls();
  }, [loadRootControls]);

  const loadGatewaySummary = useCallback(async (instId: string) => {
    if (!instId) return;
    setGwLoading(true);
    try {
      const res = await fetch(`/api/institutions/${instId}/payment-gateway`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setGwSummary(data.paymentGateway);
        setGwKeyId(data.paymentGateway?.keyId || '');
        setGwEnabled(
          data.paymentGateway?.configured ? Boolean(data.paymentGateway.isEnabled) : true
        );
      } else {
        setGwSummary(null);
      }
    } catch {
      setGwSummary(null);
    } finally {
      setGwLoading(false);
    }
  }, []);

  useEffect(() => {
    if (gwInstId) loadGatewaySummary(gwInstId);
  }, [gwInstId, loadGatewaySummary]);

  const handleSaveMaintenance = async () => {
    setSavingMaint(true);
    try {
      const res = await fetch('/api/superadmin/root-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_global_maintenance',
          enabled: maintenance.enabled,
          readOnly: maintenance.readOnly,
          message: maintenance.message,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update maintenance state');
      setMaintenance(data.maintenance);
      success(
        data.maintenance.enabled
          ? 'Global Maintenance Mode is now ACTIVE.'
          : 'Platform Maintenance Mode disabled.'
      );
    } catch (err: any) {
      toastError(err?.message || 'Failed to save maintenance mode');
    } finally {
      setSavingMaint(false);
    }
  };

  const handleToggleInstMaintenance = async (inst: InstRow) => {
    setTogglingInstId(inst.id);
    try {
      const nextMaint = inst.status !== 'maintenance';
      const res = await fetch('/api/superadmin/root-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_institution_maintenance',
          institutionId: inst.id,
          maintenance: nextMaint,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update institution');
      success(`${inst.name} is now ${nextMaint ? 'in Maintenance Mode' : 'Active'}.`);
      await loadRootControls();
      onPlatformChanged?.();
    } catch (err: any) {
      toastError(err?.message || 'Failed to toggle institution maintenance');
    } finally {
      setTogglingInstId(null);
    }
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gwInstId || savingGw) return;
    setSavingGw(true);
    try {
      const res = await fetch(`/api/institutions/${gwInstId}/payment-gateway`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key_id: gwKeyId.trim(),
          key_secret: gwKeySecret.trim() || undefined,
          webhook_secret: gwWebhookSecret.trim() || undefined,
          is_enabled: gwEnabled,
          verify_with_razorpay: gwVerify && Boolean(gwKeySecret.trim()),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save Razorpay keys');
      setGwSummary(data.paymentGateway);
      setGwKeySecret('');
      setGwWebhookSecret('');
      success(data.message || 'Razorpay credentials saved in encrypted vault.');
    } catch (err: any) {
      toastError(err?.message || 'Razorpay update failed');
    } finally {
      setSavingGw(false);
    }
  };

  const handleRemoveGateway = async () => {
    if (!gwInstId || removingGw) return;
    setRemovingGw(true);
    try {
      const res = await fetch(`/api/institutions/${gwInstId}/payment-gateway`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to disconnect gateway');
      setGwKeyId('');
      setGwKeySecret('');
      setGwWebhookSecret('');
      await loadGatewaySummary(gwInstId);
      success('Razorpay keys purged for selected institution.');
    } catch (err: any) {
      toastError(err?.message || 'Failed to remove Razorpay keys');
    } finally {
      setRemovingGw(false);
    }
  };

  const startEditPlan = (p: PlanRow) => {
    setEditingPlanId(p.id);
    setPlanDraft({
      monthlyPrice: String(p.monthly_price ?? 0),
      studentLimit: String(p.student_limit ?? 500),
      staffLimit: String(p.staff_limit ?? 50),
      description: p.description || '',
      isActive: p.is_active !== false,
    });
  };

  const handleSavePlan = async (planId: string) => {
    setSavingPlan(true);
    try {
      const res = await fetch('/api/superadmin/root-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_subscription_plan',
          planId,
          monthlyPrice: Number(planDraft.monthlyPrice),
          studentLimit: Number(planDraft.studentLimit),
          staffLimit: Number(planDraft.staffLimit),
          description: planDraft.description,
          isActive: planDraft.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update plan');
      setEditingPlanId(null);
      success(`Subscription tier "${data.plan.name}" updated.`);
      await loadRootControls();
      onPlatformChanged?.();
    } catch (err: any) {
      toastError(err?.message || 'Plan update failed');
    } finally {
      setSavingPlan(false);
    }
  };

  const selectedDeleteInst = institutions.find((i) => i.id === deleteInstId) || null;

  const handleHardDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeleteInst || deletingInst) return;
    setDeletingInst(true);
    try {
      const res = await fetch('/api/superadmin/root-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'hard_delete_institution',
          institutionId: selectedDeleteInst.id,
          confirmName: confirmName.replace(/\s+/g, ' ').trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Hard delete failed');
      success(
        `${data.message}${data.snapshotKey ? ` Snapshot archived to ${data.snapshotKey}.` : ''}`
      );
      setConfirmName('');
      setDeleteInstId('');
      await loadRootControls();
      onPlatformChanged?.();
    } catch (err: any) {
      toastError(err?.message || 'Hard delete failed');
    } finally {
      setDeletingInst(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-10 flex items-center justify-center gap-2.5 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#185adb]" />
        <span>Loading root controls...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Top Action Strip */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-slate-900 text-white">
            Root Owner
          </span>
          <span className="text-xs font-medium text-slate-500">
            {institutions.length} Tenants · {plans.length} Tiers
          </span>
        </div>
        <button
          type="button"
          onClick={loadRootControls}
          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span>Refresh</span>
        </button>
      </div>

      {/* SECTION 1: PLATFORM LOCKS & ISOLATION */}
      <section className="space-y-2.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-400 px-0.5">
          Platform Locks
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Power className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-semibold text-slate-900">Global Maintenance</h3>
              </div>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide',
                  maintenance.enabled
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                )}
              >
                {maintenance.enabled ? 'Locked' : 'Operational'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenance.enabled}
                  onChange={(e) => setMaintenance((m) => ({ ...m, enabled: e.target.checked }))}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="font-medium text-slate-800">Maintenance Lock</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenance.readOnly}
                  onChange={(e) => setMaintenance((m) => ({ ...m, readOnly: e.target.checked }))}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="font-medium text-slate-800">Read-Only Mode</span>
              </label>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-500 block mb-1">
                Notice Banner
              </label>
              <input
                type="text"
                value={maintenance.message}
                onChange={(e) => setMaintenance((m) => ({ ...m, message: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#185adb]"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-mono text-slate-400">
                {maintenance.updatedAt
                  ? new Date(maintenance.updatedAt).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '—'}
              </span>
              <button
                type="button"
                onClick={handleSaveMaintenance}
                disabled={savingMaint}
                className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {savingMaint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Apply</span>
              </button>
            </div>
          </div>

          {/* Per-School Maintenance Isolator */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-semibold text-slate-900">Campus Isolator</h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">{institutions.length} campuses</span>
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
              {institutions.map((inst) => {
                const isMaint = inst.status === 'maintenance';
                return (
                  <div key={inst.id} className="flex items-center justify-between px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{inst.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {inst.slug} · {inst.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={togglingInstId === inst.id}
                      onClick={() => handleToggleInstMaintenance(inst)}
                      className={cn(
                        'h-7 px-2.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer shrink-0',
                        isMaint
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      )}
                    >
                      {togglingInstId === inst.id
                        ? 'Updating...'
                        : isMaint
                        ? 'Resume'
                        : 'Isolate'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: BILLING, GATEWAY & PRICING */}
      <section className="space-y-2.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-400 px-0.5">
          Payments &amp; Pricing
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-[#185adb]" />
            <h3 className="text-sm font-semibold text-slate-900">Razorpay Secret Vault</h3>
          </div>

          <button
            type="button"
            onClick={() => setIsGatewayModalOpen(true)}
            className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Setup Payment Gateway</span>
          </button>
        </div>

        {/* Subscription Pricing Tiers */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">Subscription Tiers</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/70 text-[10.5px] font-mono font-semibold uppercase text-slate-500">
                  <th className="py-2.5 px-5">Plan</th>
                  <th className="py-2.5 px-4">Monthly (₹)</th>
                  <th className="py-2.5 px-4">Students</th>
                  <th className="py-2.5 px-4">Staff</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plans.map((plan) => {
                  const isEditing = editingPlanId === plan.id;
                  return (
                    <tr key={plan.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-5 font-semibold text-slate-900">{plan.name}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={planDraft.monthlyPrice}
                            onChange={(e) => setPlanDraft((d) => ({ ...d, monthlyPrice: e.target.value }))}
                            className="w-24 h-7 px-2 rounded-md border border-slate-300"
                          />
                        ) : (
                          `₹${Number(plan.monthly_price).toLocaleString('en-IN')}`
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={planDraft.studentLimit}
                            onChange={(e) => setPlanDraft((d) => ({ ...d, studentLimit: e.target.value }))}
                            className="w-24 h-7 px-2 rounded-md border border-slate-300"
                          />
                        ) : (
                          plan.student_limit
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            value={planDraft.staffLimit}
                            onChange={(e) => setPlanDraft((d) => ({ ...d, staffLimit: e.target.value }))}
                            className="w-20 h-7 px-2 rounded-md border border-slate-300"
                          />
                        ) : (
                          plan.staff_limit
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase',
                            plan.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          )}
                        >
                          {plan.is_active ? 'Active' : 'Hidden'}
                        </span>
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={savingPlan}
                              onClick={() => handleSavePlan(plan.id)}
                              className="h-7 px-2.5 rounded-md bg-[#185adb] text-white font-semibold cursor-pointer"
                            >
                              {savingPlan ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPlanId(null)}
                              className="h-7 px-2.5 rounded-md border border-slate-200 text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditPlan(plan)}
                            className="h-7 px-2.5 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Razorpay Setup Popup Modal */}
      {isGatewayModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#185adb]" />
                <h3 className="text-sm font-semibold text-slate-900">Razorpay Secret Vault</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGatewayModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <select
                value={gwInstId}
                onChange={(e) => setGwInstId(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#185adb]"
              >
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
              {gwSummary?.configured && (
                <button
                  type="button"
                  onClick={handleRemoveGateway}
                  disabled={removingGw}
                  className="h-9 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer shrink-0"
                >
                  {removingGw ? 'Removing...' : 'Disconnect'}
                </button>
              )}
            </div>

            {gwLoading ? (
              <div className="py-8 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#185adb]" />
                Loading vault status...
              </div>
            ) : (
              <form onSubmit={handleSaveGateway} className="space-y-3.5 text-xs">
                {gwSummary?.webhookUrl && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase block">
                        Webhook URL
                      </span>
                      <code className="font-mono text-[11px] text-slate-800 truncate block">
                        {gwSummary.webhookUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(gwSummary.webhookUrl);
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 1800);
                      }}
                      className="h-7 px-2.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedWebhook ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      {copiedWebhook ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Key ID *</label>
                    <input
                      type="text"
                      required
                      value={gwKeyId}
                      onChange={(e) => setGwKeyId(e.target.value)}
                      placeholder="rzp_live_..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-slate-900 focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Key Secret {!gwSummary?.configured && '*'}
                      </label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={gwKeySecret}
                        onChange={(e) => setGwKeySecret(e.target.value)}
                        placeholder={gwSummary?.hasKeySecret ? '••••••••' : 'Key Secret'}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-slate-900 focus:outline-none focus:border-[#185adb]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Webhook Secret</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={gwWebhookSecret}
                        onChange={(e) => setGwWebhookSecret(e.target.value)}
                        placeholder={gwSummary?.hasWebhookSecret ? '••••••••' : 'Optional'}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-slate-900 focus:outline-none focus:border-[#185adb]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={gwEnabled}
                        onChange={(e) => setGwEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-[#185adb]"
                      />
                      Enabled
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={gwVerify}
                        onChange={(e) => setGwVerify(e.target.checked)}
                        className="rounded border-slate-300 text-[#185adb]"
                      />
                      Verify Live
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsGatewayModalOpen(false)}
                      className="h-8 px-3 rounded-lg border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={savingGw}
                      className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {savingGw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      Save
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: DANGER ZONE */}
      <section className="space-y-2.5">
        <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-rose-500 px-0.5">
          Danger Zone
        </div>
        <form
          onSubmit={handleHardDelete}
          className="bg-white rounded-xl border border-rose-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Permanent Tenant Purge
              </h3>
            </div>
            <span className="text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
              {r2Configured ? 'R2 Snapshot + Purge' : 'Direct Purge'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tenant</label>
              <select
                value={deleteInstId}
                onChange={(e) => {
                  setDeleteInstId(e.target.value);
                  setConfirmName('');
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 font-medium focus:outline-none focus:border-rose-500"
              >
                <option value="">Select institution...</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.student_count ?? 0} students · {inst.staff_count ?? 0} staff)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Confirm Name {selectedDeleteInst ? `("${selectedDeleteInst.name}")` : ''}
              </label>
              <input
                type="text"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={selectedDeleteInst?.name || 'Exact institution name'}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                !selectedDeleteInst ||
                confirmName.replace(/\s+/g, ' ').trim() !==
                  selectedDeleteInst.name.replace(/\s+/g, ' ').trim() ||
                deletingInst
              }
              className="h-8 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {deletingInst ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Purge Tenant</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
