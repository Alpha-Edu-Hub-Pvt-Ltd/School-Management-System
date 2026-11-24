'use client';

import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  CheckCircle2,
  Sparkles,
  CreditCard,
  Building2,
  Shield,
  Layers,
  IndianRupee,
  Users,
  Sliders,
  Bot,
  Globe,
  MessageSquare,
  HardDrive,
  ShieldCheck,
  Copy,
  Check,
  Calendar,
  Clock,
  ArrowRight,
  Calculator,
  Zap,
  Percent,
  Receipt,
  Download,
} from 'lucide-react';
import { SubscriptionPlan, Institution } from '@/types';
import { useToast } from '@/context/ToastContext';
import { SetBillingModal, ADDON_MODULES } from '../SetBillingModal';

interface SubscriptionsViewProps {
  plans: SubscriptionPlan[];
  institutions: Institution[];
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  plans,
  institutions,
}) => {
  const { success, info } = useToast();
  const [selectedInstForBilling, setSelectedInstForBilling] = useState<Institution | null>(null);

  // Simulator State
  const [simStudents, setSimStudents] = useState<number>(850);
  const [simStaff, setSimStaff] = useState<number>(55);
  const [simRate, setSimRate] = useState<number>(20);
  const [simBaseFee, setSimBaseFee] = useState<number>(0);
  const [simCycle, setSimCycle] = useState<'monthly' | 'annual'>('monthly');
  const [simAddons, setSimAddons] = useState<string[]>(['ai_copilot', 'whatsapp_gateway']);
  const [copiedProposal, setCopiedProposal] = useState(false);

  // Active revenue calculation
  const totalMonthlyMRR = useMemo(() => {
    return institutions
      .filter((i) => i.status === 'active')
      .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);
  }, [institutions]);

  const totalBilledSeats = useMemo(() => {
    return institutions
      .filter((i) => i.status === 'active')
      .reduce((sum, i) => sum + (i.max_student_capacity || i.student_count || 0), 0);
  }, [institutions]);

  const totalEnrolledStudents = useMemo(() => {
    return institutions
      .filter((i) => i.status === 'active')
      .reduce((sum, i) => sum + (i.student_count || 0), 0);
  }, [institutions]);

  const arps = totalEnrolledStudents > 0 ? (totalMonthlyMRR / totalEnrolledStudents).toFixed(2) : '20.00';

  // Simulator Calculations
  const simStudentSubtotal = simStudents * simRate;
  const simFreeStaff = Math.floor(simStudents / 20);
  const simChargeableStaff = Math.max(0, simStaff - simFreeStaff);
  const simStaffSubtotal = simChargeableStaff * 45;
  const simAddonsSubtotal = simAddons.reduce((sum, id) => {
    const mod = ADDON_MODULES.find((m) => m.id === id);
    return sum + (mod ? mod.price : 0);
  }, 0);

  const simGrossMonthly = simStudentSubtotal + simStaffSubtotal + simBaseFee + simAddonsSubtotal;
  const isAnnual = simCycle === 'annual';
  const simDiscount = isAnnual ? Math.round(simGrossMonthly * 0.15) : 0;
  const simNetMonthly = simGrossMonthly - simDiscount;
  const simAnnualTotal = simNetMonthly * 12;

  const toggleSimAddon = (id: string) => {
    setSimAddons((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyProposal = () => {
    const proposalText = `ALPHA EDU HUB — COMMERCIAL PROPOSAL
====================================
Campus Headcount:
- Enrolled Students: ${simStudents.toLocaleString('en-IN')}
- Faculty & Staff: ${simStaff} (${simFreeStaff} included free @ 1:20 ratio, ${simChargeableStaff} extra @ ₹45/mo)

Licensing Breakdown:
- Student Seat License: ₹${simRate}/student/mo = ₹${simStudentSubtotal.toLocaleString('en-IN')}/mo
- Staff License: ₹${simStaffSubtotal.toLocaleString('en-IN')}/mo
- Base Platform Fee: ₹${simBaseFee.toLocaleString('en-IN')}/mo
${simAddons.length > 0 ? `- Active Value Add-ons: ₹${simAddonsSubtotal.toLocaleString('en-IN')}/mo\n  ${simAddons.map((id) => `* ${ADDON_MODULES.find((m) => m.id === id)?.name}`).join('\n  ')}` : '- Add-ons: None'}

Billing Terms:
- Cadence: ${isAnnual ? 'Annual Billing (15% Pre-pay Discount)' : 'Monthly Billing'}
- Net Monthly Investment: ₹${simNetMonthly.toLocaleString('en-IN')} / month
- Total Contract Value (ARR): ₹${simAnnualTotal.toLocaleString('en-IN')} / year
====================================
All inclusive of automated cloud backups, SSL, role governance, and parent access.`;

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(proposalText);
      setCopiedProposal(true);
      success('Commercial proposal copied to clipboard!');
      setTimeout(() => setCopiedProposal(false), 2500);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── 1. MONETIZATION KPI METRICS STRIP ── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* KPI 1: Active MRR */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Monthly Run-Rate (MRR)
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              ₹{totalMonthlyMRR.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-emerald-600 font-bold mt-0.5 block">
              {institutions.filter((i) => i.status === 'active').length} Active Paying Campuses
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center border border-sky-100/80 shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 2: Contracted ARR */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Annual Run-Rate (ARR)
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              ₹{(totalMonthlyMRR * 12).toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              Contracted baseline
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 3: Billed Student Capacity */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Billed Student Seats
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              {totalBilledSeats.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-sky-600 font-medium mt-0.5 block">
              {totalEnrolledStudents.toLocaleString('en-IN')} enrolled live
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100/80 shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 4: ARPS */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              Avg. Per-Student Yield
            </span>
            <span className="text-2xl font-black text-slate-900 block mt-1">
              ₹{arps}
            </span>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
              Billed per student / mo
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100/80 shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ── 2. HERO: INTERACTIVE PRICING SIMULATOR & COMMERCIAL PROPOSAL ENGINE ── */}
      <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-100">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-100 text-[#3e83f7] text-[10.5px] font-mono font-bold uppercase tracking-wider mb-1.5 shadow-2xs">
              <Sparkles className="w-3 h-3 text-[#3e83f7]" />
              <span>Commercial Pricing Simulator &amp; Proposal Studio</span>
            </div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight">
              Interactive Usage-Based Contract Calculator
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulate head-count pricing, faculty ratios, and value add-ons to generate commercial school proposals.
            </p>
          </div>

          {/* Quick Copy Proposal Button */}
          <button
            type="button"
            onClick={handleCopyProposal}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-all flex items-center gap-2 self-start sm:self-auto cursor-pointer shadow-2xs"
          >
            {copiedProposal ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">Proposal Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy Commercial Proposal</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT 7 COLS: CONTROLS & SLIDERS */}
          <div className="lg:col-span-7 space-y-6">
            {/* Control A: Enrolled Students Slider */}
            <div className="space-y-3 bg-slate-50/70 p-4.5 rounded-2xl border border-slate-200/70">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-[#3e83f7]" />
                    <span>Enrolled Student Count</span>
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Active digital dossiers &amp; parent app licenses
                  </span>
                </div>
                <span className="font-mono text-lg font-black text-slate-900 bg-white px-3 py-1 rounded-xl border border-slate-200 shadow-2xs">
                  {simStudents.toLocaleString('en-IN')} <span className="text-[10px] text-slate-400 font-normal">Students</span>
                </span>
              </div>

              <input
                type="range"
                min="50"
                max="5000"
                step="25"
                value={simStudents}
                onChange={(e) => setSimStudents(parseInt(e.target.value, 10))}
                className="w-full accent-[#3e83f7] cursor-pointer"
              />

              {/* Quick Presets */}
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <span className="text-[10px] font-semibold text-slate-400">Presets:</span>
                {[
                  { label: '350 (Primary)', val: 350 },
                  { label: '750 (Middle)', val: 750 },
                  { label: '1,500 (K-12)', val: 1500 },
                  { label: '3,000 (Campus Group)', val: 3000 },
                ].map((chip) => (
                  <button
                    key={chip.val}
                    type="button"
                    onClick={() => setSimStudents(chip.val)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                      simStudents === chip.val
                        ? 'bg-[#3e83f7] text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:border-sky-300'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Control B: Rate Card Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wide block">
                Per-Student Unit Rate Tier
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    name: 'Standard K-12',
                    rate: 20,
                    desc: 'CBSE, ICSE & State Boards',
                    recommended: true,
                  },
                  {
                    name: 'Competitive Academy',
                    rate: 28,
                    desc: 'JEE, NEET & Foundation',
                    recommended: false,
                  },
                  {
                    name: 'Multi-Branch Chain',
                    rate: 16,
                    desc: 'Volume discount (1,500+)',
                    recommended: false,
                  },
                ].map((tier) => (
                  <button
                    key={tier.rate}
                    type="button"
                    onClick={() => setSimRate(tier.rate)}
                    className={`p-3.5 rounded-2xl border text-left transition-all relative cursor-pointer ${
                      simRate === tier.rate
                        ? 'border-[#3e83f7] bg-sky-50/40 shadow-xs ring-1 ring-[#3e83f7]'
                        : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    {tier.recommended && (
                      <span className="absolute -top-2 right-3 px-2 py-0.2 rounded-full bg-[#3e83f7] text-white text-[9px] font-black uppercase tracking-wider shadow-2xs">
                        Popular
                      </span>
                    )}
                    <h5 className="font-bold text-xs text-slate-900">{tier.name}</h5>
                    <div className="mt-1 font-mono text-base font-black text-[#3e83f7]">
                      ₹{tier.rate}
                      <span className="text-[10px] text-slate-400 font-normal"> / student / mo</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">{tier.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Control C: Faculty & Staff Headcount */}
            <div className="space-y-3 bg-slate-50/70 p-4.5 rounded-2xl border border-slate-200/70">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-600" />
                    <span>Faculty &amp; Teaching Staff</span>
                  </span>
                  <span className="text-[11px] text-emerald-700 font-bold block mt-0.5">
                    {simFreeStaff} staff seats included free (1:20 ratio)
                  </span>
                </div>
                <span className="font-mono text-lg font-black text-slate-900 bg-white px-3 py-1 rounded-xl border border-slate-200 shadow-2xs">
                  {simStaff} <span className="text-[10px] text-slate-400 font-normal">Staff</span>
                </span>
              </div>

              <input
                type="range"
                min="10"
                max="250"
                step="5"
                value={simStaff}
                onChange={(e) => setSimStaff(parseInt(e.target.value, 10))}
                className="w-full accent-indigo-600 cursor-pointer"
              />

              <div className="flex justify-between text-[10px] text-slate-500 font-medium pt-1">
                <span>Free Quota: {simFreeStaff} Staff</span>
                <span>
                  Billable Extra Staff: {simChargeableStaff} × ₹45/mo = ₹{simStaffSubtotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Control D: Modular Value Add-ons */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Modular High-Margin Add-on Multipliers
                </label>
                <span className="text-[11px] font-mono font-bold text-emerald-600">
                  Selected: +₹{simAddonsSubtotal.toLocaleString('en-IN')}/mo
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ADDON_MODULES.map((mod) => {
                  const isSelected = simAddons.includes(mod.id);
                  const IconComponent = mod.icon;

                  return (
                    <div
                      key={mod.id}
                      onClick={() => toggleSimAddon(mod.id)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-sky-300 bg-sky-50/40 shadow-2xs'
                          : 'border-slate-200/70 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border mt-0.5 ${mod.color}`}>
                        <IconComponent className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <h6 className="text-[11px] font-bold text-slate-900 truncate">{mod.name}</h6>
                          <span className="font-mono text-[11px] font-black text-slate-900 shrink-0 ml-1">
                            +₹{mod.price.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{mod.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT 5 COLS: LIVE CONTRACT PROPOSAL DECK */}
          <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white rounded-3xl p-6 shadow-xl space-y-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 text-[10px] font-mono font-bold uppercase tracking-wider mb-2">
                Live Quotation Deck
              </div>
              <h4 className="text-xl font-extrabold text-white">Commercial Contract Summary</h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Calculated on real-time headcount &amp; feature entitlements
              </p>
            </div>

            {/* Cadence Toggle */}
            <div className="bg-slate-800/80 p-1 rounded-xl flex items-center border border-slate-700/80">
              <button
                type="button"
                onClick={() => setSimCycle('monthly')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  simCycle === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setSimCycle('annual')}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  simCycle === 'annual'
                    ? 'bg-[#3e83f7] text-white shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <span>Annual Pre-pay</span>
                <span className="text-[9px] font-mono bg-emerald-500 text-white px-1.5 py-0.2 rounded-full font-bold">
                  Save 15%
                </span>
              </button>
            </div>

            {/* Itemized Calculation Ledger */}
            <div className="space-y-2.5 pt-3 border-t border-slate-800 text-xs">
              <div className="flex justify-between items-center text-slate-300">
                <span>Student Licenses ({simStudents} × ₹{simRate}):</span>
                <span className="font-mono font-bold text-white">₹{simStudentSubtotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between items-center text-slate-300">
                <span>Faculty Licenses ({simChargeableStaff} extra × ₹45):</span>
                <span className="font-mono font-bold text-white">₹{simStaffSubtotal.toLocaleString('en-IN')}</span>
              </div>

              {simBaseFee > 0 && (
                <div className="flex justify-between items-center text-slate-300">
                  <span>Base Platform Fee:</span>
                  <span className="font-mono font-bold text-white">₹{simBaseFee.toLocaleString('en-IN')}</span>
                </div>
              )}

              {simAddonsSubtotal > 0 && (
                <div className="flex justify-between items-center text-slate-300">
                  <span>Active Add-on Packs ({simAddons.length}):</span>
                  <span className="font-mono font-bold text-emerald-400">+₹{simAddonsSubtotal.toLocaleString('en-IN')}</span>
                </div>
              )}

              {isAnnual && (
                <div className="flex justify-between items-center text-emerald-400">
                  <span>Annual Pre-pay Savings (15%):</span>
                  <span className="font-mono font-bold">-₹{simDiscount.toLocaleString('en-IN')}</span>
                </div>
              )}
            </div>

            {/* Total Highlight */}
            <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 space-y-1">
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-semibold text-slate-400">Net Monthly Charge</span>
                <div className="text-right">
                  <span className="text-2xl font-black text-white font-mono">
                    ₹{simNetMonthly.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs text-slate-400 font-normal"> / month</span>
                </div>
              </div>
              <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-700/60">
                <span>Contracted ARR Yield:</span>
                <span className="font-mono font-bold text-emerald-400">₹{simAnnualTotal.toLocaleString('en-IN')} / year</span>
              </div>
            </div>

            {/* Proposal Actions */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleCopyProposal}
                className="w-full py-2.5 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedProposal ? (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    <span>Proposal Copied to Clipboard</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Commercial Proposal</span>
                  </>
                )}
              </button>

              {institutions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedInstForBilling(institutions[0])}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer border border-slate-700"
                >
                  <Receipt className="w-4 h-4 text-sky-400" />
                  <span>Apply to {institutions[0].name}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. LIVE CAMPUS COMMERCIAL CONTRACTS LEDGER ── */}
      <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-100 text-[#3e83f7] text-[10px] font-mono font-bold uppercase tracking-wider mb-1">
              Live Tenant Contracts
            </div>
            <h4 className="text-base font-extrabold text-slate-900 tracking-tight">
              Institutional Headcount &amp; Billing Matrix
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Live commercial contracts, unit rates, and upcoming invoice schedules across connected campuses.
            </p>
          </div>

          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200/70 self-start sm:self-auto">
            {institutions.length} Configured Campus Contract{institutions.length === 1 ? '' : 's'}
          </span>
        </div>

        {institutions.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Building2 className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-600">No institutions registered</p>
            <p className="text-xs text-slate-400 mt-1">Provision a campus to configure headcount commercial terms.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10.5px]">
                  <th className="py-3.5 px-6">Institution &amp; Domain</th>
                  <th className="py-3.5 px-4">Student Seats</th>
                  <th className="py-3.5 px-4">Faculty Quota</th>
                  <th className="py-3.5 px-4">Contracted Unit Rate</th>
                  <th className="py-3.5 px-4">Active Add-ons</th>
                  <th className="py-3.5 px-4">Monthly Run-Rate</th>
                  <th className="py-3.5 px-4">Status &amp; Due Date</th>
                  <th className="py-3.5 px-6 text-right">Contract Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {institutions.map((inst) => {
                  let parsedNotes: any = {};
                  try {
                    if (inst.notes) {
                      parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
                    }
                  } catch {}

                  const activeAddonsCount = Array.isArray(parsedNotes.active_addons)
                    ? parsedNotes.active_addons.length
                    : 0;
                  const unitRate = inst.per_student_fee || 20;
                  const isPaid = inst.payment_status === 'paid';

                  return (
                    <tr key={inst.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Name & Domain */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3e83f7] to-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                            {inst.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{inst.name}</span>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#3e83f7]" />
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 block mt-0.5">
                              {inst.domain || `${inst.slug}.alphaeduhub.in`}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Student Seats */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs">
                          <span className="font-bold text-slate-900">{inst.student_count || 0}</span>
                          <span className="text-slate-400"> / {(inst.max_student_capacity || 1000).toLocaleString()}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 block">Enrolled / Cap</span>
                      </td>

                      {/* Faculty Quota */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs">
                          <span className="font-bold text-slate-900">{inst.staff_count || 0}</span>
                          <span className="text-slate-400"> / {inst.max_staff_capacity || 60}</span>
                        </div>
                        <span className="text-[10px] text-emerald-600 font-medium block">
                          {Math.floor((inst.student_count || 0) / 20)} Free Seats
                        </span>
                      </td>

                      {/* Contracted Unit Rate */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-mono text-xs font-bold text-[#3e83f7]">
                          ₹{unitRate}
                          <span className="text-[10px] text-slate-500 font-normal"> / student</span>
                        </span>
                        {inst.base_fee ? (
                          <span className="text-[10px] text-slate-400 block">
                            +₹{inst.base_fee} base
                          </span>
                        ) : null}
                      </td>

                      {/* Active Add-ons */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {activeAddonsCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-50 text-[#3e83f7] border border-sky-100">
                            <Sparkles className="w-3 h-3" />
                            <span>{activeAddonsCount} Active Pack{activeAddonsCount === 1 ? '' : 's'}</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Standard Suite</span>
                        )}
                      </td>

                      {/* Monthly Run-Rate */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-mono text-sm font-black text-slate-900 block">
                          ₹{parseFloat(inst.monthly_fee?.toString() || '0').toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">
                          {inst.billing_cycle || 'monthly'}
                        </span>
                      </td>

                      {/* Status & Due Date */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span>Paid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>Pending</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          Due: {inst.next_due_date ? new Date(inst.next_due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Next Cycle'}
                        </span>
                      </td>

                      {/* Contract Action */}
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedInstForBilling(inst)}
                          className="px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#3e83f7] font-bold text-xs transition-all border border-sky-200/80 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <IndianRupee className="w-3.5 h-3.5" />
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

      {/* ── 4. CONTRACT STUDIO MODAL ── */}
      {selectedInstForBilling && (
        <SetBillingModal
          institution={selectedInstForBilling}
          isOpen={true}
          onClose={() => setSelectedInstForBilling(null)}
          onUpdated={() => {
            setSelectedInstForBilling(null);
            info('Contract updated and synchronized.');
          }}
        />
      )}
    </div>
  );
};
