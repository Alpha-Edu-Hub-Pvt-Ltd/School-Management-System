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
    name: 'Alpha AI Exam & Copilot Suite',
    price: 3499,
    description: 'Automated CBSE/ICSE question papers, AI rubric grading & report card remarks',
    icon: Bot,
    color: 'text-sky-500 bg-sky-50 border-sky-100',
  },
  {
    id: 'whitelabel',
    name: 'White-Label Apex Domain & Branding',
    price: 2499,
    description: 'Custom domain (portal.school.in), branded SSL certificate & custom SMTP sender',
    icon: Globe,
    color: 'text-indigo-500 bg-indigo-50 border-indigo-100',
  },
  {
    id: 'whatsapp_gateway',
    name: 'WhatsApp & SMS Broadcast Gateway',
    price: 1999,
    description: 'Instant attendance alerts, circulars, and Razorpay automated fee links via WhatsApp',
    icon: MessageSquare,
    color: 'text-emerald-500 bg-emerald-50 border-emerald-100',
  },
  {
    id: 'cloud_vault',
    name: 'Cloud Storage Vault (+500 GB CDN)',
    price: 999,
    description: 'Digitized student dossiers, assignment media, and high-speed lecture streaming',
    icon: HardDrive,
    color: 'text-amber-500 bg-amber-50 border-amber-100',
  },
  {
    id: 'priority_sla',
    name: '24/7 Priority SLA & Dedicated Account Manager',
    price: 4999,
    description: '1-hour guaranteed ticket turnaround, dedicated WhatsApp group for Principal',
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

  const [perStudentFee, setPerStudentFee] = useState<number>(20);
  const [baseFee, setBaseFee] = useState<number>(0);
  const [staffRate, setStaffRate] = useState<number>(45);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'overdue'>('paid');
  const [nextDueDate, setNextDueDate] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<string>('monthly');
  const [activeAddons, setActiveAddons] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (institution) {
      const existingFee = parseFloat(institution.per_student_fee?.toString() || '0');
      setPerStudentFee(existingFee > 0 ? existingFee : 20);
      setBaseFee(parseFloat(institution.base_fee?.toString() || '0'));
      setPaymentStatus((institution.payment_status as any) || 'paid');
      setBillingCycle(institution.billing_cycle || 'monthly');

      // Parse existing notes for add-ons and staff rate
      if (institution.notes) {
        try {
          const parsed = typeof institution.notes === 'string' ? JSON.parse(institution.notes) : institution.notes;
          if (Array.isArray(parsed.active_addons)) {
            setActiveAddons(parsed.active_addons);
          }
          if (parsed.staff_rate !== undefined) {
            setStaffRate(parseFloat(parsed.staff_rate) || 45);
          }
        } catch {}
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
        success(`Commercial contract updated for ${institution.name}`);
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
      <div className="bg-white rounded-3xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#3e83f7] flex items-center justify-center text-white shadow-xs">
              <IndianRupee className="w-5 h-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sky-100/70 text-[#3e83f7] text-[10px] font-bold uppercase tracking-wider mb-1">
                Commercial Contract &amp; Pricing Studio
              </div>
              <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                {institution.name}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {institution.domain || `${institution.slug}.alphaeduhub.in`} • Headcount &amp; Usage Licensing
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
        <form onSubmit={handleSave} className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto">
          {/* 1. Live Headcount Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-100 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-100 text-[#3e83f7] flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Enrolled Students</span>
                <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                  {studentCount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Faculty</span>
                <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                  {staffCount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-100 flex items-center gap-3 col-span-2 sm:col-span-1">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <Percent className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Staff Allowance</span>
                <span className="text-xs font-bold text-emerald-700 block mt-0.5">
                  {freeStaffSeats} Free (1:20 ratio)
                </span>
              </div>
            </div>
          </div>

          {/* 2. Per-Seat Unit Pricing Controls */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                1. Student Seat Licensing (₹ / active student / month)
              </label>
              <span className="font-mono text-xs font-bold text-[#3e83f7]">
                Subtotal: ₹{studentSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative flex-1">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={perStudentFee}
                  onChange={(e) => setPerStudentFee(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 20"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-slate-900 font-bold focus:outline-hidden focus:border-[#3e83f7]"
                  required
                />
              </div>

              {/* Rate Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { label: '₹15 (Discount)', val: 15 },
                  { label: '₹20 (Standard)', val: 20 },
                  { label: '₹25 (Growth)', val: 25 },
                  { label: '₹30 (Premium)', val: 30 },
                ].map((tier) => (
                  <button
                    key={tier.val}
                    type="button"
                    onClick={() => setPerStudentFee(tier.val)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      perStudentFee === tier.val
                        ? 'bg-[#3e83f7] text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-sky-300'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-500">
              Only active registered students are billed. Direct formula: ({studentCount} students × ₹{perStudentFee}).
            </p>
          </div>

          {/* 3. Faculty Licensing & Base Infrastructure Fee */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-800 uppercase">
                  Faculty Seats Rate
                </label>
                <span className="text-[10px] font-mono text-slate-500">
                  {chargeableStaff} billable staff
                </span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="5"
                  value={staffRate}
                  onChange={(e) => setStaffRate(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 45"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-slate-900 font-bold focus:outline-hidden focus:border-[#3e83f7]"
                />
              </div>
              <span className="text-[10px] text-slate-400 block">
                Subtotal: {chargeableStaff} extra staff × ₹{staffRate} = ₹{staffSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-800 uppercase">
                  Base Platform Fee
                </label>
                <span className="text-[10px] font-mono text-slate-500">Optional fixed fee</span>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-xs">₹</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={baseFee}
                  onChange={(e) => setBaseFee(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 0"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-slate-900 font-bold focus:outline-hidden focus:border-[#3e83f7]"
                />
              </div>
              <span className="text-[10px] text-slate-400 block">
                Dedicated infrastructure &amp; server maintenance base charge.
              </span>
            </div>
          </div>

          {/* 4. Value Add-On Modules (Pick & Mix) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                2. Enterprise Value Add-ons &amp; Multipliers
              </label>
              <span className="font-mono text-xs font-bold text-emerald-600">
                Add-ons: +₹{addonsSubtotal.toLocaleString('en-IN')}/mo
              </span>
            </div>

            <div className="space-y-2">
              {ADDON_MODULES.map((mod) => {
                const isSelected = activeAddons.includes(mod.id);
                const IconComponent = mod.icon;

                return (
                  <label
                    key={mod.id}
                    onClick={() => toggleAddon(mod.id)}
                    className={`flex items-start justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-sky-300 bg-sky-50/30 shadow-2xs'
                        : 'border-slate-200/70 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${mod.color}`}>
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{mod.name}</span>
                          {isSelected && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-100 text-[#3e83f7]">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 ml-3">
                      <span className="font-mono text-xs font-extrabold text-slate-900 block">
                        +₹{mod.price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10px] text-slate-400">/ month</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 5. Due Date, Cadence & Payment Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Billing Cycle
              </label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-[#3e83f7]"
              >
                <option value="monthly">Monthly Cycle</option>
                <option value="quarterly">Quarterly (3 Months)</option>
                <option value="annual">Annual (Save 15%)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-[#3e83f7]"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                Payment Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as any)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold focus:outline-hidden focus:border-[#3e83f7]"
              >
                <option value="paid">Paid • In Good Standing</option>
                <option value="pending">Pending • Reminder Active</option>
                <option value="overdue">Overdue • Urgent Notice</option>
              </select>
            </div>
          </div>

          {/* 6. Live Commercial Contract Summary */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 text-white space-y-3 shadow-md">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-sky-400 block">
                  Contract Payable Summary
                </span>
                <span className="text-xl font-black block mt-0.5">
                  ₹{calculatedTotal.toLocaleString('en-IN')}{' '}
                  <span className="text-xs font-normal text-slate-400">/ month</span>
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                  Annual Run-Rate (ARR)
                </span>
                <span className="font-mono text-sm font-bold text-emerald-400 block mt-0.5">
                  ₹{annualTotal.toLocaleString('en-IN')} / yr
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-300">
              <div>
                <span className="text-slate-500 block text-[10px]">Student Seats:</span>
                <span className="font-mono font-bold">₹{studentSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Staff Seats:</span>
                <span className="font-mono font-bold">₹{staffSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Add-ons:</span>
                <span className="font-mono font-bold">₹{addonsSubtotal.toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Discount:</span>
                <span className="font-mono font-bold text-emerald-400">
                  {isAnnual ? '15% Off' : 'Standard'}
                </span>
              </div>
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white font-bold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Contract...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Lock &amp; Save Contract</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
