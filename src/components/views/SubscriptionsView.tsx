'use client';

import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  CheckCircle2,
  Sparkles,
  Building2,
  IndianRupee,
  Clock,
  Calculator,
  Zap,
  Layers,
  Users,
  Search,
} from 'lucide-react';
import { SubscriptionPlan, Institution } from '@/types';
import { useToast } from '@/context/ToastContext';
import { getInstitutionCredentialEmail } from '@/lib/utils';
import { SetBillingModal, ADDON_MODULES } from '../SetBillingModal';

interface SubscriptionsViewProps {
  plans: SubscriptionPlan[];
  institutions: Institution[];
}

function computeInstitutionMonthlyFee(inst: Institution): number {
  const storedFee = parseFloat(inst.monthly_fee?.toString() || '0');
  if (storedFee > 0) return storedFee;

  let parsedNotes: any = {};
  try {
    if (inst.notes) {
      parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
    }
  } catch {}

  const studentCount = inst.student_count || 0;
  const staffCount = inst.staff_count || 0;
  const perStudent = parseFloat(inst.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(inst.base_fee?.toString() || '0');
  const staffRate = parseFloat(parsedNotes.staff_rate?.toString() || '0');
  const billingCycle = inst.billing_cycle || parsedNotes.billing_cycle || 'monthly';
  const rawAddonIds: string[] = Array.isArray(parsedNotes.active_addons) ? parsedNotes.active_addons : [];
  const addonsSubtotal = rawAddonIds.reduce((sum, id) => {
    const mod = ADDON_MODULES.find((m) => m.id === id);
    return sum + (mod ? mod.price : 0);
  }, 0);

  const freeStaff = Math.floor(studentCount / 20);
  const chargeableStaff = Math.max(0, staffCount - freeStaff);
  const gross = studentCount * perStudent + chargeableStaff * staffRate + baseFee + addonsSubtotal;
  return Math.round(gross * (billingCycle === 'annual' ? 0.85 : 1));
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  plans,
  institutions,
}) => {
  const { info } = useToast();
  const [selectedInstForBilling, setSelectedInstForBilling] = useState<Institution | null>(null);
  const [search, setSearch] = useState('');

  const activeInstitutions = useMemo(
    () => institutions.filter((i) => i.status === 'active'),
    [institutions]
  );

  const totalMonthlyMRR = useMemo(
    () => activeInstitutions.reduce((sum, inst) => sum + computeInstitutionMonthlyFee(inst), 0),
    [activeInstitutions]
  );

  const totalBilledSeats = useMemo(
    () => activeInstitutions.reduce((sum, i) => sum + (i.max_student_capacity || i.student_count || 0), 0),
    [activeInstitutions]
  );

  const totalEnrolledStudents = useMemo(
    () => activeInstitutions.reduce((sum, i) => sum + (i.student_count || 0), 0),
    [activeInstitutions]
  );

  const avgPerStudentYield =
    totalEnrolledStudents > 0
      ? (totalMonthlyMRR / totalEnrolledStudents).toFixed(2)
      : '0.00';

  const filteredInstitutions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        getInstitutionCredentialEmail(i).toLowerCase().includes(q) ||
        (i.slug && i.slug.toLowerCase().includes(q)) ||
        (i.domain && i.domain.toLowerCase().includes(q))
    );
  }, [institutions, search]);

  return (
    <div className="space-y-5">
      {/* 1. Live Subscription KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Monthly Run-Rate (MRR)
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              ₹{totalMonthlyMRR.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-emerald-600 font-normal mt-1.5 block">
              {activeInstitutions.length} active campus{activeInstitutions.length === 1 ? '' : 'es'}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-50/80 text-[#2563eb] flex items-center justify-center border border-sky-200/50 shrink-0">
            <IndianRupee className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Annual Run-Rate (ARR)
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              ₹{(totalMonthlyMRR * 12).toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-slate-500 font-normal mt-1.5 block">
              Contracted projection
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50/80 text-emerald-600 flex items-center justify-center border border-emerald-200/50 shrink-0">
            <Zap className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Enrolled / Seat Cap
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              {totalEnrolledStudents.toLocaleString('en-IN')}
              <span className="text-sm text-slate-400 font-normal">
                {' '}
                / {totalBilledSeats.toLocaleString('en-IN')}
              </span>
            </span>
            <span className="text-[11px] text-[#2563eb] font-normal mt-1.5 block">
              Live student capacity
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center border border-indigo-200/50 shrink-0">
            <GraduationCap className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-slate-400 block uppercase tracking-wider">
              Avg. Per-Student Yield
            </span>
            <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">
              ₹{avgPerStudentYield}
            </span>
            <span className="text-[11px] text-slate-500 font-normal mt-1.5 block">
              Per active student / mo
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50/80 text-amber-600 flex items-center justify-center border border-amber-200/50 shrink-0">
            <Calculator className="w-4 h-4 stroke-[1.75]" />
          </div>
        </div>
      </div>

      {/* 2. Live Campus Commercial Contracts Matrix */}
      <div className="bg-white/95 rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[15px] font-medium text-slate-800 tracking-tight">
              Campus Subscription Contracts
            </h3>
            <span className="px-2 py-0.5 text-[11px] font-normal text-slate-500 bg-slate-100/80 rounded-full tabular-nums">
              {filteredInstitutions.length}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search school or domain..."
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-slate-50/80 border border-slate-200/80 text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {filteredInstitutions.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Building2 className="w-8 h-8 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
            <p className="text-sm font-medium text-slate-600">No matching institution contracts</p>
            <p className="text-xs text-slate-400 mt-1">
              Provision a campus or clear your search filter to manage billing contracts.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-400 font-medium uppercase tracking-wider text-[10.5px]">
                  <th className="py-3 px-6">Institution</th>
                  <th className="py-3 px-4">Student Seats</th>
                  <th className="py-3 px-4">Faculty Quota</th>
                  <th className="py-3 px-4">Unit Rate</th>
                  <th className="py-3 px-4">Add-ons</th>
                  <th className="py-3 px-4">Monthly Rate</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInstitutions.map((inst) => {
                  let parsedNotes: any = {};
                  try {
                    if (inst.notes) {
                      parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
                    }
                  } catch {}

                  const activeAddonsCount = Array.isArray(parsedNotes.active_addons)
                    ? parsedNotes.active_addons.length
                    : 0;
                  const unitRate = parseFloat(inst.per_student_fee?.toString() || '0');
                  const effectiveMonthlyFee = computeInstitutionMonthlyFee(inst);
                  const isPaid = inst.payment_status === 'paid';
                  const isOverdue = inst.payment_status === 'overdue';

                  return (
                    <tr key={inst.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#2563eb] border border-sky-200/60 font-medium text-xs flex items-center justify-center shrink-0">
                            {inst.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-900">{inst.name}</span>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#3b82f6]" />
                            </div>
                            <span className="text-[11px] text-slate-400 block mt-0.5">
                              {getInstitutionCredentialEmail(inst)}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="text-xs">
                          <span className="font-medium text-slate-800">{inst.student_count || 0}</span>
                          <span className="text-slate-400">
                            {' '}
                            / {(inst.max_student_capacity || 1000).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-slate-400 block">Enrolled / cap</span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="text-xs">
                          <span className="font-medium text-slate-800">{inst.staff_count || 0}</span>
                          <span className="text-slate-400"> / {inst.max_staff_capacity || 60}</span>
                        </div>
                        <span className="text-[10.5px] text-emerald-600 block">
                          {Math.floor((inst.student_count || 0) / 20)} free seats
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <span className="text-xs font-medium text-slate-800">
                          ₹{unitRate}
                          <span className="text-[10.5px] text-slate-400 font-normal"> / student</span>
                        </span>
                        {Number(inst.base_fee || 0) > 0 ? (
                          <span className="text-[10.5px] text-slate-400 block">
                            +₹{Number(inst.base_fee).toLocaleString('en-IN')} base
                          </span>
                        ) : null}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {activeAddonsCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-[#2563eb] border border-sky-200/60">
                            <Sparkles className="w-3 h-3" />
                            <span>
                              {activeAddonsCount} pack{activeAddonsCount === 1 ? '' : 's'}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Core suite</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <span className="text-sm font-medium text-slate-900 block">
                          ₹{effectiveMonthlyFee.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10.5px] text-slate-400 capitalize">
                          {inst.billing_cycle || 'monthly'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                            isPaid
                              ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/70'
                              : isOverdue
                              ? 'bg-rose-50/80 text-rose-700 border-rose-200/70'
                              : 'bg-amber-50/80 text-amber-700 border-amber-200/70'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isPaid
                                ? 'bg-emerald-500'
                                : isOverdue
                                ? 'bg-rose-500'
                                : 'bg-amber-500'
                            }`}
                          />
                          <span className="capitalize">{inst.payment_status || 'paid'}</span>
                        </span>
                        <span className="text-[10.5px] text-slate-400 block mt-0.5">
                          Due:{' '}
                          {inst.next_due_date
                            ? new Date(inst.next_due_date).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                              })
                            : 'Scheduled'}
                        </span>
                      </td>

                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedInstForBilling(inst)}
                          className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors border border-slate-200/90 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <IndianRupee className="w-3.5 h-3.5 text-slate-400" />
                          <span>Edit Contract</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Live Platform Subscription Plans from PostgreSQL */}
      {plans.length > 0 && (
        <div className="bg-white/95 rounded-2xl border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2563eb]" />
              <h4 className="text-[15px] font-medium text-slate-800 tracking-tight">
                Platform Subscription Plans
              </h4>
            </div>
            <span className="text-xs text-slate-400">{plans.length} active plans</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {plans.map((plan) => {
              const enrolledCount = institutions.filter(
                (i) => (i.plan_id || '').toLowerCase() === String(plan.id || '').toLowerCase()
              ).length;

              return (
                <div
                  key={plan.id}
                  className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{plan.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-white border border-slate-200 text-slate-600 tabular-nums">
                        {enrolledCount} school{enrolledCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {plan.description || 'Institutional management subscription tier'}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/60 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Base Monthly</span>
                      <span className="font-medium text-slate-800 tabular-nums">
                        ₹{Number(plan.monthly_price || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-slate-400" /> Caps
                      </span>
                      <span className="tabular-nums">
                        {Number(plan.student_limit || 0).toLocaleString('en-IN')} stu /{' '}
                        {Number(plan.staff_limit || 0)} staff
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Real Contract Editor Modal */}
      {selectedInstForBilling && (
        <SetBillingModal
          institution={selectedInstForBilling}
          isOpen={true}
          onClose={() => setSelectedInstForBilling(null)}
          onUpdated={() => {
            setSelectedInstForBilling(null);
            info('Contract updated and saved to PostgreSQL.');
          }}
        />
      )}
    </div>
  );
};
