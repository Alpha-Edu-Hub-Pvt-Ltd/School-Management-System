'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  IndianRupee,
  Calendar,
  Save,
  Loader2,
  Users,
  GraduationCap,
  Clock,
  CheckCircle2,
  Sparkles,
  Bot,
  Globe,
  MessageSquare,
  HardDrive,
  ShieldCheck,
  Percent,
} from 'lucide-react';
import { Institution } from '@/types';
import { useToast } from '@/context/ToastContext';

interface SetBillingModalProps {
  institution: Institution | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export const ADDON_MODULES = [
  {
    id: 'ai_copilot',
    name: 'Alpha AI Exam Suite',
    price: 3499,
    description: 'AI Exam Grading',
    icon: Bot,
    color: 'text-sky-500 bg-sky-50 border-sky-100',
  },
  {
    id: 'whitelabel',
    name: 'White-Label Branding',
    price: 2499,
    description: 'Custom Domain & SSL',
    icon: Globe,
    color: 'text-indigo-500 bg-indigo-50 border-indigo-100',
  },
  {
    id: 'whatsapp_gateway',
    name: 'WhatsApp Gateway',
    price: 1999,
    description: 'Instant Alerts',
    icon: MessageSquare,
    color: 'text-emerald-500 bg-emerald-50 border-emerald-100',
  },
  {
    id: 'cloud_vault',
    name: 'Cloud Vault Storage',
    price: 999,
    description: '500 GB Storage',
    icon: HardDrive,
    color: 'text-amber-500 bg-amber-50 border-amber-100',
  },
  {
    id: 'priority_sla',
    name: 'Priority SLA',
    price: 4999,
    description: '24/7 Support',
    icon: ShieldCheck,
    color: 'text-purple-500 bg-purple-50 border-purple-100',
  },
];

export const SetBillingModal: React.FC<SetBillingModalProps> = ({
  institution,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const { success, error: toastError } = useToast();

  const [perStudentFee, setPerStudentFee] = useState<number>(0);
  const [baseFee, setBaseFee] = useState<number>(0);
  const [staffRate, setStaffRate] = useState<number>(0);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'overdue'>('paid');
  const [nextDueDate, setNextDueDate] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<string>('monthly');
  const [activeAddons, setActiveAddons] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (institution) {
      const existingFee = parseFloat(institution.per_student_fee?.toString() || '0');
      setPerStudentFee(existingFee);
      setBaseFee(parseFloat(institution.base_fee?.toString() || '0'));
      setPaymentStatus((institution.payment_status as any) || 'paid');
      setBillingCycle(institution.billing_cycle || 'monthly');

      // Parse existing notes for add-ons and staff rate
      if (institution.notes) {
        try {
          const parsed = typeof institution.notes === 'string' ? JSON.parse(institution.notes) : institution.notes;
          if (Array.isArray(parsed.active_addons)) {
            setActiveAddons(parsed.active_addons);
          } else {
            setActiveAddons([]);
          }
          if (parsed.staff_rate !== undefined) {
            setStaffRate(parseFloat(parsed.staff_rate) || 0);
          } else {
            setStaffRate(0);
          }
        } catch {
          setActiveAddons([]);
          setStaffRate(0);
        }
      } else {
        setActiveAddons([]);
        setStaffRate(0);
      }

      if (institution.next_due_date) {
        const d = new Date(institution.next_due_date);
        setNextDueDate(d.toISOString().split('T')[0]);
      } else {
        const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        setNextDueDate(d.toISOString().split('T')[0]);
      }
    }
  }, [institution]);

  if (!isOpen || !institution) return null;

  const studentCount = institution.student_count || 0;
  const staffCount = institution.staff_count || 0;

  // Unit calculations
  const studentSubtotal = studentCount * perStudentFee;
  const freeStaffSeats = Math.floor(studentCount / 20);
  const chargeableStaff = Math.max(0, staffCount - freeStaffSeats);
  const staffSubtotal = chargeableStaff * staffRate;

  // Addons total
  const addonsSubtotal = activeAddons.reduce((sum, id) => {
    const mod = ADDON_MODULES.find((m) => m.id === id);
    return sum + (mod ? mod.price : 0);
  }, 0);

  const monthlyGross = studentSubtotal + staffSubtotal + baseFee + addonsSubtotal;
  const isAnnual = billingCycle === 'annual';
  const discountMultiplier = isAnnual ? 0.85 : 1; // 15% discount on annual
  const calculatedTotal = Math.round(monthlyGross * discountMultiplier);
  const annualTotal = calculatedTotal * 12;

  const toggleAddon = (id: string) => {
    setActiveAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      // Merge into notes
      let existingNotes: any = {};
      if (institution.notes) {
        try {
          existingNotes = typeof institution.notes === 'string' ? JSON.parse(institution.notes) : institution.notes;
        } catch {}
      }

      const updatedNotes = {
        ...existingNotes,
        active_addons: activeAddons,
        staff_rate: staffRate,
        annual_discount_applied: isAnnual,
      };

      const res = await fetch(`/api/institutions/${institution.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          per_student_fee: perStudentFee,
          base_fee: baseFee,
          monthly_fee: calculatedTotal,
          payment_status: paymentStatus,
          next_due_date: nextDueDate,
          billing_cycle: billingCycle,
          notes: updatedNotes,
        }),
      });

      const data = await res.json();
      if (data.success) {
        success(`Billing updated for ${institution.name}`);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('platform-data-changed'));
        }
        onUpdated();
        onClose();
      } else {
        toastError(data.error || 'Failed to update contract');
      }
    } catch (err: any) {
      toastError(err.message || 'Error updating contract settings');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200/80 shadow-xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/60 flex items-center justify-center text-[#2563eb]">
              <IndianRupee className="w-4 h-4 stroke-[1.75]" />
            </div>
            <div>
              <span className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400 block">
                Subscription Contract
              </span>
              <h3 className="font-medium text-base text-slate-900 leading-tight">
                {institution.name}
              </h3>
              <p className="text-xs text-slate-400 font-normal">
                {institution.domain || `${institution.slug}.alphaeduhub.in`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* 1. Live Headcount Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#2563eb] border border-sky-200/50 flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4 stroke-[1.75]" />
              </div>
              <div>
                <span className="text-[10.5px] font-medium text-slate-400 block">Enrolled Students</span>
                <span className="text-base font-medium text-slate-900 tabular-nums block mt-0.5">
                  {studentCount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/50 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 stroke-[1.75]" />
              </div>
              <div>
                <span className="text-[10.5px] font-medium text-slate-400 block">Active Faculty</span>
                <span className="text-base font-medium text-slate-900 tabular-nums block mt-0.5">
                  {staffCount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 flex items-center gap-3 col-span-2 sm:col-span-1">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/50 flex items-center justify-center shrink-0">
                <Percent className="w-4 h-4 stroke-[1.75]" />
              </div>
              <div>
                <span className="text-[10.5px] font-medium text-slate-400 block">Free Faculty Ratio</span>
                <span className="text-xs font-medium text-emerald-700 block mt-0.5">
                  {freeStaffSeats} included (1:20)
                </span>
              </div>
            </div>
          </div>

          {/* 2. Per-Seat Unit Pricing Controls */}
          <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-800">
                Student Seat Fee (₹ / student / month)
              </label>
              <span className="tabular-nums text-xs font-medium text-[#2563eb]">
                Subtotal: ₹{studentSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <span className="absolute left-3 top-2 text-slate-400 text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={perStudentFee}
                  onChange={(e) => setPerStudentFee(parseFloat(e.target.value) || 0)}
                  placeholder="20"
                  className="w-full h-8 text-xs bg-white border border-slate-200 rounded-lg pl-7 pr-3 text-slate-900 font-medium tabular-nums focus:outline-none focus:border-sky-400"
                  required
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {[15, 20, 25, 30].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPerStudentFee(val)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      perStudentFee === val
                        ? 'bg-[#2563eb] text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    ₹{val}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Faculty Licensing & Base Infrastructure Fee */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/70 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-800">Extra Faculty Rate</label>
                <span className="text-[11px] text-slate-400 tabular-nums">{chargeableStaff} billable</span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-400 text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="5"
                  value={staffRate}
                  onChange={(e) => setStaffRate(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-8 text-xs bg-white border border-slate-200 rounded-lg pl-7 pr-3 text-slate-900 font-medium tabular-nums focus:outline-none focus:border-sky-400"
                />
              </div>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                Subtotal: ₹{staffSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/60 border border-slate-200/70 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-800">Base Platform Fee</label>
                <span className="text-[11px] text-slate-400">Monthly fixed</span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-400 text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={baseFee}
                  onChange={(e) => setBaseFee(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-8 text-xs bg-white border border-slate-200 rounded-lg pl-7 pr-3 text-slate-900 font-medium tabular-nums focus:outline-none focus:border-sky-400"
                />
              </div>
              <span className="text-[11px] text-slate-400 block tabular-nums">
                Subtotal: ₹{baseFee.toLocaleString('en-IN')}/mo
              </span>
            </div>
          </div>

          {/* 4. Add-On Modules */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-800">Enabled Add-on Modules</span>
              <span className="tabular-nums text-xs font-medium text-emerald-600">
                +₹{addonsSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="space-y-2">
              {ADDON_MODULES.map((mod) => {
                const isSelected = activeAddons.includes(mod.id);
                const IconComponent = mod.icon;

                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => toggleAddon(mod.id)}
                    className={`w-full text-left flex items-center justify-between p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-sky-300 bg-sky-50/40'
                        : 'border-slate-200/70 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${mod.color}`}>
                        <IconComponent className="w-4 h-4 stroke-[1.75]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-900">{mod.name}</span>
                          {isSelected && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-sky-100 text-[#2563eb]">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{mod.description}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 ml-3 tabular-nums">
                      <span className="text-xs font-medium text-slate-900 block">
                        +₹{mod.price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10.5px] text-slate-400">/ month</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Due Date, Cadence & Payment Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="text-[11px] font-medium text-slate-500 block mb-1">
                Billing Cycle
              </label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value)}
                className="w-full h-9 text-xs bg-white border border-slate-200 rounded-lg px-3 text-slate-900 font-medium focus:outline-none focus:border-sky-400"
              >
                <option value="monthly">Monthly Cycle</option>
                <option value="quarterly">Quarterly (3 Months)</option>
                <option value="annual">Annual (15% Discount)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-500 block mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full h-9 text-xs bg-white border border-slate-200 rounded-lg px-3 text-slate-900 font-medium focus:outline-none focus:border-sky-400"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-slate-500 block mb-1">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full h-9 text-xs bg-white border border-slate-200 rounded-lg px-3 text-slate-900 font-medium focus:outline-none focus:border-sky-400"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
          </div>

          {/* 6. Real Contract Total Summary */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/70">
              <div>
                <span className="text-[10.5px] font-medium uppercase tracking-wider text-slate-400 block">
                  Contract Monthly Total
                </span>
                <span className="text-xl font-medium text-slate-900 tabular-nums block mt-0.5">
                  ₹{calculatedTotal.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-normal text-slate-400">/ month</span>
                </span>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-[10.5px] text-slate-400 uppercase tracking-wider block">
                  Annual Run-Rate
                </span>
                <span className="text-sm font-medium text-emerald-700 block mt-0.5">
                  ₹{annualTotal.toLocaleString('en-IN')} / yr
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 tabular-nums">
              <div>
                <span className="text-slate-400 block text-[10px]">Student Seats</span>
                <span className="font-medium text-slate-800">₹{studentSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Staff Seats</span>
                <span className="font-medium text-slate-800">₹{staffSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Add-ons</span>
                <span className="font-medium text-slate-800">₹{addonsSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Cadence Discount</span>
                <span className="font-medium text-emerald-700">
                  {isAnnual ? '15% Annual Off' : 'None'}
                </span>
              </div>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-9 px-4 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Contract</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
