'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import ModalPortal from '@/components/ui/ModalPortal';

interface InstallmentRow {
  code: string;
  label: string;
  due_date: string;
  amount: number;
}

interface FeeInstallmentsTabProps {
  classes: Array<{ id: string; class_grade: string; section: string; class_label?: string; academic_year?: string }>;
  structures: Array<{ class_id?: string | null; class_grade: string; total_annual_fee: number }>;
  onFeesUpdated: () => void;
}

function buildPresetInstallments(cycle: 'QUARTERLY' | 'TERM' | 'MONTHLY', annualFee: number): InstallmentRow[] {
  const year = new Date().getFullYear();
  if (cycle === 'QUARTERLY') {
    const base = Math.floor(annualFee / 4);
    const rem = annualFee - base * 4;
    return [
      { code: 'Q1', label: 'Q1 (Apr–Jun)', due_date: `${year}-04-10`, amount: base + rem },
      { code: 'Q2', label: 'Q2 (Jul–Sep)', due_date: `${year}-07-10`, amount: base },
      { code: 'Q3', label: 'Q3 (Oct–Dec)', due_date: `${year}-10-10`, amount: base },
      { code: 'Q4', label: 'Q4 (Jan–Mar)', due_date: `${year + 1}-01-10`, amount: base },
    ];
  }
  if (cycle === 'TERM') {
    const base = Math.floor(annualFee / 2);
    const rem = annualFee - base * 2;
    return [
      { code: 'T1', label: 'Term 1 (Apr–Sep)', due_date: `${year}-04-15`, amount: base + rem },
      { code: 'T2', label: 'Term 2 (Oct–Mar)', due_date: `${year}-10-15`, amount: base },
    ];
  }
  const base = Math.floor(annualFee / 12);
  const rem = annualFee - base * 12;
  const months = [
    ['M04', 'Apr', year, '04'],
    ['M05', 'May', year, '05'],
    ['M06', 'Jun', year, '06'],
    ['M07', 'Jul', year, '07'],
    ['M08', 'Aug', year, '08'],
    ['M09', 'Sep', year, '09'],
    ['M10', 'Oct', year, '10'],
    ['M11', 'Nov', year, '11'],
    ['M12', 'Dec', year, '12'],
    ['M01', 'Jan', year + 1, '01'],
    ['M02', 'Feb', year + 1, '02'],
    ['M03', 'Mar', year + 1, '03'],
  ] as const;
  return months.map(([code, name, y, mm], idx) => ({
    code,
    label: `${name} ${y}`,
    due_date: `${y}-${mm}-10`,
    amount: idx === 0 ? base + rem : base,
  }));
}

export function FeeInstallmentsTab({ classes, structures, onFeesUpdated }: FeeInstallmentsTabProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [plans, setPlans] = useState<any[]>([]);
  const [lateFeeLogs, setLateFeeLogs] = useState<any[]>([]);
  const [eligibleOverdue, setEligibleOverdue] = useState<any[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    class_id: '',
    academic_year: '2026-2027',
    billing_cycle: 'QUARTERLY' as 'QUARTERLY' | 'TERM' | 'MONTHLY',
    grace_days: '10',
    late_fee_type: 'FIXED' as 'FIXED' | 'PER_DAY',
    late_fee_amount: '200',
    late_fee_cap: '1000',
    auto_apply_late_fee: true,
    installments: buildPresetInstallments('QUARTERLY', 0),
  });

  const loadInstallments = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/fees/installments', { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setPlans(json.plans || []);
        setLateFeeLogs(json.lateFeeLogs || []);
        setEligibleOverdue(json.eligibleOverdue || []);
      }
    } catch {
      showToast('Failed to load installment plans', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInstallments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getAnnualFeeForClass = (classId: string) => {
    const cls = classes.find((c) => c.id === classId);
    const fs =
      structures.find((s) => s.class_id === classId) ||
      (cls && structures.find((s) => s.class_grade.toLowerCase() === cls.class_grade.toLowerCase()));
    return Number(fs?.total_annual_fee || 0);
  };

  const openNewPlanModal = (existingPlan?: any) => {
    if (existingPlan) {
      setPlanForm({
        class_id: existingPlan.class_id,
        academic_year: existingPlan.academic_year || '2026-2027',
        billing_cycle: existingPlan.billing_cycle || 'QUARTERLY',
        grace_days: String(existingPlan.grace_days ?? 10),
        late_fee_type: existingPlan.late_fee_type || 'FIXED',
        late_fee_amount: String(existingPlan.late_fee_amount ?? 200),
        late_fee_cap: String(existingPlan.late_fee_cap ?? 1000),
        auto_apply_late_fee: existingPlan.auto_apply_late_fee !== false,
        installments: Array.isArray(existingPlan.installments) ? existingPlan.installments : [],
      });
    } else {
      const firstId = classes[0]?.id || '';
      const annual = firstId ? getAnnualFeeForClass(firstId) : 0;
      setPlanForm({
        class_id: firstId,
        academic_year: classes[0]?.academic_year || '2026-2027',
        billing_cycle: 'QUARTERLY',
        grace_days: '10',
        late_fee_type: 'FIXED',
        late_fee_amount: '200',
        late_fee_cap: '1000',
        auto_apply_late_fee: true,
        installments: buildPresetInstallments('QUARTERLY', annual),
      });
    }
    setIsModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await fetch('/api/institution/fees/installments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_plan', ...planForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to save plan');
      showToast(json.message, 'success');
      setIsModalOpen(false);
      await loadInstallments();
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyLateFees = async () => {
    try {
      setBusy(true);
      const res = await fetch('/api/institution/fees/installments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply_overdue_late_fees' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to apply late fees');
      showToast(json.message, 'success');
      await loadInstallments();
      onFeesUpdated();
    } catch (err: any) {
      showToast(err?.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      const res = await fetch('/api/institution/fees/installments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_plan', id }),
      });
      const json = await res.json();
      if (json.success) {
        showToast('Plan removed', 'success');
        await loadInstallments();
      }
    } catch {
      showToast('Delete failed', 'error');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="p-4 sm:p-5 space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-[#185adb] border border-sky-200 font-semibold">
            {plans.length} Class Plan(s)
          </span>
          {eligibleOverdue.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {eligibleOverdue.length} Overdue Past Grace Period
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            disabled={busy || eligibleOverdue.length === 0}
            onClick={handleApplyLateFees}
            className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Apply Late Fees ({eligibleOverdue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => openNewPlanModal()}
            className="h-9 px-4 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Configure Schedule</span>
          </button>
        </div>
      </div>

      {/* Configured Class Installment Plans */}
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
          <span>Loading installment schedules...</span>
        </div>
      ) : plans.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
          No quarterly/term/monthly installment plans configured yet. Click &quot;Configure Schedule&quot; to set due dates &amp; late fees.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plans.map((p) => {
            const insts: InstallmentRow[] = Array.isArray(p.installments) ? p.installments : [];
            return (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{p.class_label || p.class_grade}</h4>
                      <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] border border-sky-200 text-[10px] font-bold">
                        {p.billing_cycle}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Grace: {p.grace_days}d · Late Fee: ₹{Number(p.late_fee_amount).toLocaleString('en-IN')}{' '}
                      {p.late_fee_type === 'PER_DAY' ? '/ day' : 'flat'} (cap ₹{Number(p.late_fee_cap).toLocaleString('en-IN')})
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openNewPlanModal(p)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(p.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {insts.map((it) => {
                    const isPast = it.due_date < todayStr;
                    return (
                      <div
                        key={it.code}
                        className={cn(
                          'rounded-xl border p-2.5 text-xs bg-white',
                          isPast ? 'border-amber-200' : 'border-slate-200'
                        )}
                      >
                        <div className="font-bold text-slate-900">{it.code}</div>
                        <div className="text-[10px] text-slate-500 truncate">{it.due_date}</div>
                        <div className="font-mono font-bold text-[#185adb] mt-1">
                          ₹{Number(it.amount || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Late Fee Application Audit Log */}
      {lateFeeLogs.length > 0 && (
        <div className="rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-800">
            <span>Auto Late-Fee Application Log ({lateFeeLogs.length})</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/50 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Student</th>
                  <th className="px-4 py-2.5">Installment</th>
                  <th className="px-4 py-2.5">Due Date</th>
                  <th className="px-4 py-2.5">Overdue</th>
                  <th className="px-4 py-2.5 text-right">Late Fee Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lateFeeLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {l.student_name} <span className="font-mono text-slate-400">({l.student_code})</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{l.installment_label}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500">{String(l.due_date).slice(0, 10)}</td>
                    <td className="px-4 py-2.5 font-mono text-rose-600">{l.days_overdue}d</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-rose-600">
                      +₹{Number(l.late_fee_applied).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Configure Installment Schedule Modal */}
      {isModalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#185adb]" />
                  <h3 className="text-sm font-bold text-slate-900">Configure Installment &amp; Late-Fee Plan</h3>
                </div>
                <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSavePlan} className="p-5 space-y-4 text-xs overflow-y-auto">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Class *</label>
                    <select
                      required
                      value={planForm.class_id}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const annual = getAnnualFeeForClass(cid);
                        setPlanForm((prev) => ({
                          ...prev,
                          class_id: cid,
                          installments: buildPresetInstallments(prev.billing_cycle, annual),
                        }));
                      }}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    >
                      <option value="">Select Class</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.class_label || `${c.class_grade}-${c.section}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Billing Cycle</label>
                    <select
                      value={planForm.billing_cycle}
                      onChange={(e) => {
                        const cycle = e.target.value as 'QUARTERLY' | 'TERM' | 'MONTHLY';
                        const annual = planForm.class_id ? getAnnualFeeForClass(planForm.class_id) : 0;
                        setPlanForm((prev) => ({
                          ...prev,
                          billing_cycle: cycle,
                          installments: buildPresetInstallments(cycle, annual),
                        }));
                      }}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    >
                      <option value="QUARTERLY">Quarterly (3-Mo Ahead)</option>
                      <option value="TERM">Term-Wise (2 Terms)</option>
                      <option value="MONTHLY">Monthly (12 Months)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Grace Days</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={planForm.grace_days}
                      onChange={(e) => setPlanForm({ ...planForm, grace_days: e.target.value })}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Late Fee Rule</label>
                    <select
                      value={planForm.late_fee_type}
                      onChange={(e) => setPlanForm({ ...planForm, late_fee_type: e.target.value as any })}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    >
                      <option value="FIXED">Flat Penalty (₹)</option>
                      <option value="PER_DAY">Per Day (₹/day)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Late Fee ({planForm.late_fee_type === 'PER_DAY' ? '₹ / Day' : 'Flat ₹'})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={planForm.late_fee_amount}
                      onChange={(e) => setPlanForm({ ...planForm, late_fee_amount: e.target.value })}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Max Cap / Installment (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={planForm.late_fee_cap}
                      onChange={(e) => setPlanForm({ ...planForm, late_fee_cap: e.target.value })}
                      className="w-full h-9 px-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={planForm.auto_apply_late_fee}
                        onChange={(e) => setPlanForm({ ...planForm, auto_apply_late_fee: e.target.checked })}
                      />
                      <span className="font-semibold text-slate-700">Auto-apply after grace</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">Installment Due Dates &amp; Amounts</span>
                    <span className="font-mono font-bold text-[#185adb]">
                      Total: ₹{planForm.installments.reduce((s, i) => s + Number(i.amount || 0), 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {planForm.installments.map((inst, idx) => (
                      <div key={inst.code} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={inst.label}
                          onChange={(e) => {
                            const next = [...planForm.installments];
                            next[idx] = { ...next[idx], label: e.target.value };
                            setPlanForm({ ...planForm, installments: next });
                          }}
                          className="col-span-5 h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                        />
                        <input
                          type="date"
                          value={inst.due_date}
                          onChange={(e) => {
                            const next = [...planForm.installments];
                            next[idx] = { ...next[idx], due_date: e.target.value };
                            setPlanForm({ ...planForm, installments: next });
                          }}
                          className="col-span-4 h-8 px-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                        />
                        <input
                          type="number"
                          min="0"
                          value={inst.amount}
                          onChange={(e) => {
                            const next = [...planForm.installments];
                            next[idx] = { ...next[idx], amount: Number(e.target.value) || 0 };
                            setPlanForm({ ...planForm, installments: next });
                          }}
                          className="col-span-3 h-8 px-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="h-9 px-3.5 rounded-xl border border-slate-200 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="h-9 px-4 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer">
                    {busy ? 'Saving...' : 'Save Schedule'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
