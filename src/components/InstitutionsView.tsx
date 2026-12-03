'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Building2,
  Search,
  Filter,
  Plus,
  Sliders,
  Power,
  CheckCircle,
  MoreHorizontal,
  ExternalLink,
  MapPin,
  Users,
  GraduationCap,
  Copy,
  Check,
  Clock,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  Eye,
  X,
  ArrowUpRight,
  RefreshCw,
  FileSpreadsheet,
  IndianRupee,
  ChevronDown,
  CheckCircle2,
  CreditCard,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Institution, SubscriptionPlan } from '@/types';
import { cn, getInstitutionCredentialEmail } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { SetBillingModal } from './SetBillingModal';
import { InstitutionProfileView } from './views/InstitutionProfileView';

interface InstitutionsViewProps {
  institutions: Institution[];
  onAddInstitution: () => void;
  onSetCapacity: (inst: Institution) => void;
  onToggleStatus: (inst: Institution, newStatus: string) => void;
  onNavigateToOnboarding?: () => void;
}

// Generate deterministic vibrant gradient per institution initial
function getInstitutionAvatar(name: string) {
  const char = (name || 'S').trim().charAt(0).toUpperCase();
  const gradients = [
    'from-sky-500 to-blue-600 text-white',
    'from-[#3e83f7] to-[#1d4ed8] text-white',
    'from-blue-600 to-cyan-600 text-white',
    'from-emerald-600 to-teal-700 text-white',
    'from-amber-600 to-orange-600 text-white',
    'from-rose-600 to-pink-700 text-white',
  ];
  const index = char.charCodeAt(0) % gradients.length;
  return { char, gradient: gradients[index] };
}

export const InstitutionsView: React.FC<InstitutionsViewProps> = ({
  institutions,
  onAddInstitution,
  onSetCapacity,
  onToggleStatus,
  onNavigateToOnboarding,
}) => {
  const { success, error: toastError } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'inactive'>('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'students' | 'mrr'>('newest');
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedInstForProfile, setSelectedInstForProfile] = useState<Institution | null>(null);
  const [selectedInstForDetails, setSelectedInstForDetails] = useState<Institution | null>(null);
  const [selectedInstForBilling, setSelectedInstForBilling] = useState<Institution | null>(null);
  const [deletingInst, setDeletingInst] = useState<Institution | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteInstitution = async () => {
    if (!deletingInst || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/institutions/${deletingInst.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        success(`Institution "${deletingInst.name}" and all related data deleted.`);
        setDeletingInst(null);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
      } else {
        toastError(data.error || 'Failed to delete institution');
      }
    } catch (err: any) {
      toastError(err.message || 'Error deleting institution');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleLaunchInstitution = async (instId: string) => {
    if (typeof document !== 'undefined') {
      document.cookie = `alpha_active_institution_id=${instId}; path=/; max-age=2592000; SameSite=Lax`;
    }
    try {
      await fetch('/api/institution/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institutionId: instId }),
      });
    } catch {}
    window.location.href = `/institution?institutionId=${instId}`;
  };

  // Copy helper
  const handleCopy = (text: string, type: 'domain' | 'id') => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'domain') {
        setCopiedDomain(text);
        setTimeout(() => setCopiedDomain(null), 2000);
      } else {
        setCopiedId(text);
        setTimeout(() => setCopiedId(null), 2000);
      }
      success(`Copied to clipboard: ${text}`);
    }
  };

  // KPI Calculations
  const metrics = useMemo(() => {
    const total = institutions.length;
    const active = institutions.filter((i) => i.status === 'active').length;
    const pending = institutions.filter((i) => i.status === 'pending').length;
    const inactive = institutions.filter((i) => i.status === 'inactive' || i.status === 'suspended').length;

    const totalStudents = institutions.reduce((sum, i) => sum + (i.student_count || 0), 0);
    const totalStudentCapacity = institutions.reduce((sum, i) => sum + (i.max_student_capacity || 0), 0);
    const totalStaff = institutions.reduce((sum, i) => sum + (i.staff_count || 0), 0);
    const totalStaffCapacity = institutions.reduce((sum, i) => sum + (i.max_staff_capacity || 0), 0);

    const totalMrr = institutions
      .filter((i) => i.status === 'active')
      .reduce((sum, i) => sum + parseFloat(i.monthly_fee?.toString() || '0'), 0);

    const studentLoadPercent = totalStudentCapacity > 0
      ? Math.round((totalStudents / totalStudentCapacity) * 100)
      : 0;

    return {
      total,
      active,
      pending,
      inactive,
      totalStudents,
      totalStudentCapacity,
      totalStaff,
      totalStaffCapacity,
      totalMrr,
      studentLoadPercent,
    };
  }, [institutions]);

  // Filter & Sort Logic
  const filtered = useMemo(() => {
    const list = institutions.filter((inst) => {
      const q = search.toLowerCase().trim();
      const credEmail = getInstitutionCredentialEmail(inst);
      const matchesSearch =
        q === '' ||
        inst.name.toLowerCase().includes(q) ||
        inst.location.toLowerCase().includes(q) ||
        (inst.city && inst.city.toLowerCase().includes(q)) ||
        (inst.state && inst.state.toLowerCase().includes(q)) ||
        credEmail.toLowerCase().includes(q) ||
        (inst.contact_email && inst.contact_email.toLowerCase().includes(q)) ||
        (inst.domain && inst.domain.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === 'all' || inst.status === statusFilter;

      const matchesPlan =
        planFilter === 'all' || inst.plan_id === planFilter;

      return matchesSearch && matchesStatus && matchesPlan;
    });

    return list.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'students') return (b.student_count || 0) - (a.student_count || 0);
      if (sortBy === 'mrr') {
        return parseFloat(b.monthly_fee.toString()) - parseFloat(a.monthly_fee.toString());
      }
      // default: newest first
      const dateA = new Date(a.created_at).getTime() || 0;
      const dateB = new Date(b.created_at).getTime() || 0;
      return dateB - dateA;
    });
  }, [institutions, search, statusFilter, planFilter, sortBy]);

  // Export JSON summary
  const handleExportList = () => {
    const exportData = institutions.map((inst) => ({
      name: inst.name,
      domain: inst.domain || `${inst.slug}.alphaeduhub.in`,
      location: inst.location,
      status: inst.status,
      plan: inst.plan_id,
      students: `${inst.student_count || 0}/${inst.max_student_capacity}`,
      staff: `${inst.staff_count || 0}/${inst.max_staff_capacity}`,
      monthlyFee: inst.monthly_fee,
      contactEmail: inst.contact_email,
      created_at: inst.created_at,
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alphaeduhub-tenants-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    success('Tenant registry report exported successfully');
  };

  if (selectedInstForProfile) {
    return (
      <InstitutionProfileView
        institutionId={selectedInstForProfile.id}
        initialData={selectedInstForProfile}
        onBack={() => setSelectedInstForProfile(null)}
        onRefreshDirectory={() => {
          window.dispatchEvent(new CustomEvent('platform-data-changed'));
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* ─────────────────────────────────────────────────────────── */}
      {/* 1. TOP ACTIONS & LIVE STATUS STRIP (Directory title removed from body per user request) */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-slate-900 tracking-wide">
            {metrics.total} Registered Institutional Campuses
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
            {metrics.active} Active &amp; Enforced
          </span>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportList}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
            <span>Export Registry</span>
          </button>

          <button
            type="button"
            onClick={onAddInstitution}
            className="px-4 py-2 text-xs font-bold text-white bg-[#3e83f7] hover:bg-[#2563eb] rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Provision Institution</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 2. HIGH-IMPACT METRICS STRIP (4 CARDS)                      */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Tenants */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs relative overflow-hidden group hover:border-sky-200 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Total Campuses
              </span>
              <span className="text-2xl font-black text-slate-900 block mt-1">
                {metrics.total}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100/60 flex items-center justify-center text-[#3e83f7] shadow-2xs">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
            <span className="text-emerald-600 font-bold">{metrics.active} Active</span>
            <span>•</span>
            <span className="text-amber-600 font-bold">{metrics.pending} Pending</span>
            <span>•</span>
            <span>{metrics.inactive} Inactive</span>
          </div>
        </div>

        {/* Card 2: Operational Isolation */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs relative overflow-hidden group hover:border-emerald-200 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Operational Campuses
              </span>
              <span className="text-2xl font-black text-slate-900 block mt-1">
                {metrics.active}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100/60 flex items-center justify-center text-emerald-600 shadow-2xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 pt-2 border-t border-slate-100">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>100% Tenant Isolation Enforced</span>
          </div>
        </div>

        {/* Card 3: Student Capacity Load */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs relative overflow-hidden group hover:border-sky-200 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Student Enrollment
              </span>
              <span className="text-2xl font-black text-slate-900 block mt-1">
                {metrics.totalStudents.toLocaleString()}
                <span className="text-xs font-semibold text-slate-400 ml-1">
                  / {metrics.totalStudentCapacity.toLocaleString()}
                </span>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100/60 flex items-center justify-center text-sky-600 shadow-2xs">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100">
            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-sky-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(metrics.studentLoadPercent, 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-medium mt-1">
              <span>Platform Load: {metrics.studentLoadPercent}%</span>
              <span>Available: {(metrics.totalStudentCapacity - metrics.totalStudents).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Platform Monthly Run-Rate (MRR) */}
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs relative overflow-hidden group hover:border-amber-200 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Active Monthly MRR
              </span>
              <span className="text-2xl font-black text-slate-900 block mt-1">
                ₹{metrics.totalMrr.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100/60 flex items-center justify-center text-amber-600 shadow-2xs">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 pt-2 border-t border-slate-100">
            <span>Direct Billing Across Active Tenants</span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 3. PENDING APPLICATIONS ALERT BANNER (IF ANY)               */}
      {/* ─────────────────────────────────────────────────────────── */}
      {metrics.pending > 0 && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-200/90 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-950">
                {metrics.pending} Institution Application{metrics.pending > 1 ? 's' : ''} Awaiting Super Admin Review
              </h4>
              <p className="text-[11px] text-amber-800/80 mt-0.5">
                New schools have submitted registration forms or booked consultation walkthroughs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs transition-colors cursor-pointer"
            >
              Filter Pending ({metrics.pending})
            </button>
            {onNavigateToOnboarding && (
              <button
                type="button"
                onClick={onNavigateToOnboarding}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-all flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <span>Onboarding Hub</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

            {/* ─────────────────────────────────────────────────────────── */}
      {/* 4. INSTITUTIONAL CAMPUS MATRIX (HIGH-LEVEL Bento / Matrix)  */}
      {/* ─────────────────────────────────────────────────────────── */}
      {institutions.length === 0 ? (
        <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-slate-200/80 p-12 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-sky-50 text-[#3e83f7] flex items-center justify-center mx-auto mb-4 border border-sky-100">
            <Building2 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Institutions Registered Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-5">
            Provision your first school campus to configure multi-tenant isolation, staff quotas, and digital student records.
          </p>
          <button
            type="button"
            onClick={onAddInstitution}
            className="px-4 py-2.5 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white text-xs font-bold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Provision First Institution</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {institutions.map((inst) => {
            const avatar = getInstitutionAvatar(inst.name);
            const studentLoad = inst.max_student_capacity > 0
              ? Math.min(Math.round(((inst.student_count || 0) / inst.max_student_capacity) * 100), 100)
              : 0;
            const staffLoad = inst.max_staff_capacity > 0
              ? Math.min(Math.round(((inst.staff_count || 0) / inst.max_staff_capacity) * 100), 100)
              : 0;
            const credentialEmail = getInstitutionCredentialEmail(inst);

            return (
              <div
                key={inst.id}
                className="bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-sky-300 transition-all p-5 flex flex-col justify-between group"
              >
                <div>
                  {/* Top Bar: Monogram Avatar, Name, Domain, Status Badge */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-start gap-3.5">
                      <div
                        className={cn(
                          'w-12 h-12 rounded-2xl bg-gradient-to-br flex items-center justify-center font-extrabold text-base text-white shadow-xs shrink-0',
                          avatar.gradient
                        )}
                      >
                        {avatar.char}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-slate-900 text-sm group-hover:text-[#3e83f7] transition-colors truncate max-w-[220px] sm:max-w-[280px]">
                            {inst.name}
                          </h3>
                          <span title="Verified Campus">
                            <CheckCircle2 className="w-4 h-4 text-[#3e83f7] shrink-0" />
                          </span>
                        </div>

                        {/* Registration / Credentials Email with quick copy */}
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(credentialEmail, 'domain')}
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/70 transition-colors cursor-pointer max-w-[230px] sm:max-w-[270px]"
                            title="Click to copy registration & credential email"
                          >
                            <span className="truncate">{credentialEmail}</span>
                            {copiedDomain === credentialEmail ? (
                              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Status Pill */}
                    <div className="shrink-0">
                      {inst.status === 'active' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span>Active</span>
                        </span>
                      ) : inst.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>Pending</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          <span>Inactive</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Campus Meta Strip */}
                  <div className="flex items-center gap-3 text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{inst.location || (inst.city ? `${inst.city}, ${inst.state || ''}` : 'Location Not Set')}</span>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md border border-sky-100 text-[11px] uppercase tracking-wide">
                      <Sparkles className="w-3 h-3 text-[#3e83f7]" />
                      <span>{inst.plan_id || 'Professional'}</span>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                      <span>Fee:</span>
                      <strong className="text-slate-900 font-mono">₹{inst.monthly_fee ? parseFloat(inst.monthly_fee.toString()).toLocaleString('en-IN') : '0'}/mo</strong>
                    </span>
                  </div>

                  {/* Dual Capacity & Load Gauges */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    {/* Student Load */}
                    <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="w-3.5 h-3.5 text-[#3e83f7]" />
                          <span>Students</span>
                        </span>
                        <span className="text-slate-900 font-bold font-mono">
                          {inst.student_count || 0} / {(inst.max_student_capacity || 1000).toLocaleString()}
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-[#3e83f7] to-blue-600 h-full rounded-full transition-all duration-500"
                          style={{ width: `${studentLoad}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 font-medium mt-1">
                        <span>Load: {studentLoad}%</span>
                        <span>Avail: {Math.max((inst.max_student_capacity || 1000) - (inst.student_count || 0), 0)}</span>
                      </div>
                    </div>

                    {/* Staff Quota */}
                    <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/60">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-sky-600" />
                          <span>Faculty &amp; Staff</span>
                        </span>
                        <span className="text-slate-900 font-bold font-mono">
                          {inst.staff_count || 0} / {inst.max_staff_capacity || 60}
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-sky-400 to-[#3e83f7] h-full rounded-full transition-all duration-500"
                          style={{ width: `${staffLoad}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 font-medium mt-1">
                        <span>Quota: {staffLoad}%</span>
                        <span>Avail: {Math.max((inst.max_staff_capacity || 60) - (inst.staff_count || 0), 0)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Action Matrix Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {/* Primary Action: 360° Profile */}
                    <button
                      type="button"
                      onClick={() => setSelectedInstForProfile(inst)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>360° Profile</span>
                    </button>

                    {/* Launch Campus Console (if active) */}
                    {inst.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleLaunchInstitution(inst.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                        title="Launch Campus Management Console"
                      >
                        <span>Launch</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Operation Quick Tools */}
                  <div className="flex items-center gap-1">
                    {/* Per-Student Billing & Due Date */}
                    <button
                      type="button"
                      onClick={() => setSelectedInstForBilling(inst)}
                      title="Configure Per-Student Charges & Due Date"
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-[#3e83f7] hover:border-sky-300 hover:bg-sky-50/50 transition-colors cursor-pointer"
                    >
                      <IndianRupee className="w-3.5 h-3.5 text-[#3e83f7]" />
                    </button>

                    {/* Capacity Slider Quotas */}
                    <button
                      type="button"
                      onClick={() => onSetCapacity(inst)}
                      title="Configure Student/Staff Capacity Quotas"
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-[#3e83f7] hover:border-sky-300 hover:bg-sky-50/50 transition-colors cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-slate-600" />
                    </button>

                    {/* Status Toggle / Approve */}
                    {inst.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onToggleStatus(inst, 'active')}
                        title="Approve & Provision Workspace"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    ) : inst.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => onToggleStatus(inst, 'inactive')}
                        title="Deactivate / Suspend Institution"
                        className="p-2 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleStatus(inst, 'active')}
                        title="Reactivate Institution"
                        className="p-2 rounded-lg border border-emerald-200 text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Permanent Delete */}
                    <button
                      type="button"
                      onClick={() => setDeletingInst(inst)}
                      title="Permanently Delete Institution"
                      className="p-2 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────── */}
      {/* 6. INTERACTIVE TENANT PROFILE MODAL                         */}
      {/* ─────────────────────────────────────────────────────────── */}
      {selectedInstForDetails && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center font-bold text-sm text-white shadow-2xs',
                    getInstitutionAvatar(selectedInstForDetails.name).gradient
                  )}
                >
                  {getInstitutionAvatar(selectedInstForDetails.name).char}
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                    {selectedInstForDetails.name}
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    ID: {selectedInstForDetails.id.slice(0, 18)}...
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedInstForDetails(null)}
                className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Credentials Email</span>
                  <p className="font-mono text-slate-800 font-semibold mt-0.5 truncate">
                    {getInstitutionCredentialEmail(selectedInstForDetails)}
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Campus Location</span>
                  <p className="font-semibold text-slate-800 mt-0.5 truncate">
                    {selectedInstForDetails.location}
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Official Email</span>
                  <p className="font-semibold text-slate-800 mt-0.5 truncate">
                    {selectedInstForDetails.contact_email || 'contact@campus.edu'}
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Contact Phone</span>
                  <p className="font-semibold text-slate-800 mt-0.5 truncate">
                    {selectedInstForDetails.contact_phone || '+91-Pending'}
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-sky-50/70 rounded-2xl border border-sky-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#3e83f7] uppercase tracking-wider block">
                    Per-Student Active Headcount Pricing
                  </span>
                  <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                    ₹{parseFloat(selectedInstForDetails.per_student_fee?.toString() || '0').toLocaleString('en-IN')}/student • Total: ₹
                    {(
                      (selectedInstForDetails.student_count || 0) * parseFloat(selectedInstForDetails.per_student_fee?.toString() || '0') +
                      parseFloat(selectedInstForDetails.base_fee?.toString() || '0') > 0
                        ? (selectedInstForDetails.student_count || 0) * parseFloat(selectedInstForDetails.per_student_fee?.toString() || '0') + parseFloat(selectedInstForDetails.base_fee?.toString() || '0')
                        : parseFloat(selectedInstForDetails.monthly_fee?.toString() || '0')
                    ).toLocaleString('en-IN')}/mo
                  </p>
                  <span className="text-[11px] text-slate-500 font-medium">
                    Status: <strong className="capitalize">{selectedInstForDetails.payment_status || 'Paid'}</strong> • Next Due:{' '}
                    {selectedInstForDetails.next_due_date ? new Date(selectedInstForDetails.next_due_date).toLocaleDateString('en-IN') : '30 Days'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const inst = selectedInstForDetails;
                    setSelectedInstForDetails(null);
                    setSelectedInstForBilling(inst);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#3e83f7] text-white hover:bg-[#2563eb] transition-colors shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <IndianRupee className="w-3 h-3" />
                  <span>Configure</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Student Quota</span>
                  <span className="text-base font-black text-slate-900 block mt-1">
                    {selectedInstForDetails.student_count || 0} / {selectedInstForDetails.max_student_capacity}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="text-slate-400 text-[10px] uppercase font-bold block">Staff Quota</span>
                  <span className="text-base font-black text-slate-900 block mt-1">
                    {selectedInstForDetails.staff_count || 0} / {selectedInstForDetails.max_staff_capacity}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedInstForDetails(null);
                  onSetCapacity(selectedInstForDetails);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 transition-colors flex items-center gap-1.5"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Adjust Quotas</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const inst = selectedInstForDetails;
                    setSelectedInstForDetails(null);
                    setSelectedInstForProfile(inst);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>360° Profile</span>
                </button>
                {selectedInstForDetails.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleLaunchInstitution(selectedInstForDetails.id)}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <span>Launch Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedInstForDetails(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. SET BILLING MODAL */}
      <SetBillingModal
        institution={selectedInstForBilling}
        isOpen={!!selectedInstForBilling}
        onClose={() => setSelectedInstForBilling(null)}
        onUpdated={() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('platform-data-changed'));
          }
        }}
      />

      {/* 8. CASCADE DELETION CONFIRMATION MODAL */}
      {deletingInst && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-rose-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Permanently Delete Institution?
              </h3>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                You are about to permanently delete <strong className="text-slate-900">{deletingInst.name}</strong> and all related records across the platform.
              </p>

              <div className="mt-4 p-3.5 bg-rose-50/60 rounded-2xl border border-rose-200/80 text-rose-800 text-xs space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-rose-900">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  Irreversible Cascade Deletion:
                </p>
                <p className="text-[11px] text-rose-700 leading-normal">
                  This will permanently delete all enrolled students, faculty profiles, timetable periods, exam papers, marks, notices, campus facilities, and billing history from Supabase.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeletingInst(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteInstitution}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Everything</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
