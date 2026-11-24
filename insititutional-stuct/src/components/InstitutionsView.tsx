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
import { cn } from '@/lib/utils';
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
    'from-indigo-600 to-indigo-700 text-white',
    'from-violet-600 to-purple-700 text-white',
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
      const matchesSearch =
        q === '' ||
        inst.name.toLowerCase().includes(q) ||
        inst.location.toLowerCase().includes(q) ||
        (inst.city && inst.city.toLowerCase().includes(q)) ||
        (inst.state && inst.state.toLowerCase().includes(q)) ||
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
      {/* 1. TOP HEADER & PRIMARY ACTIONS                            */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-100/80 text-indigo-700 text-[10.5px] font-mono font-semibold tracking-wider uppercase mb-1.5 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse" />
            Tenant Registry • Multi-Tenant Engine
          </div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Institutional Tenants
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
              {institutions.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage provisioned schools, tenant isolation, capacity thresholds &amp; lifecycle operations
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportList}
            className="px-3.5 py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
            <span>Export Registry</span>
          </button>

          <button
            type="button"
            onClick={onAddInstitution}
            className="px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-2 cursor-pointer"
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
        <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs relative overflow-hidden group hover:border-indigo-200 transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Total Campuses
              </span>
              <span className="text-2xl font-black text-slate-900 block mt-1">
                {metrics.total}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100/60 flex items-center justify-center text-indigo-600 shadow-2xs">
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
      {/* 4. SEARCH & FILTER TOOLBAR                                  */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by school name, city, domain, or official email..."
              className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl placeholder:text-slate-400 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl text-xs font-semibold text-slate-600 overflow-x-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer',
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'hover:text-slate-900'
              )}
            >
              <span>All</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-700">
                {metrics.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer',
                statusFilter === 'active'
                  ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                  : 'hover:text-slate-900'
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Active</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                {metrics.active}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer',
                statusFilter === 'pending'
                  ? 'bg-white text-amber-700 shadow-2xs font-bold'
                  : 'hover:text-slate-900'
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Pending</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800">
                {metrics.pending}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('inactive')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer',
                statusFilter === 'inactive'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'hover:text-slate-900'
              )}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              <span>Inactive</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-700">
                {metrics.inactive}
              </span>
            </button>
          </div>

          {/* Plan Filter & Sort Controls */}
          <div className="flex items-center gap-2">
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="all">All Subscription Tiers</option>
              <option value="starter">Starter Plan</option>
              <option value="growth">Growth Plan</option>
              <option value="professional">Professional Plan</option>
              <option value="enterprise">Enterprise Plan</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="name">Sort: Name (A-Z)</option>
              <option value="students">Sort: Highest Enrolled</option>
              <option value="mrr">Sort: Highest Fee</option>
            </select>
          </div>
        </div>

        {/* Filter Summary Strip */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          <span>
            Showing <strong className="text-slate-800">{filtered.length}</strong> of{' '}
            <strong className="text-slate-800">{institutions.length}</strong> institutions
          </span>

          {(search || statusFilter !== 'all' || planFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setPlanFilter('all');
              }}
              className="text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 5. ENTERPRISE TENANT DATA TABLE                            */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10.5px]">
                <th className="py-3.5 px-5">Institution &amp; Domain</th>
                <th className="py-3.5 px-4">Campus Location</th>
                <th className="py-3.5 px-4">Students (Seat Load)</th>
                <th className="py-3.5 px-4">Staff Quota</th>
                <th className="py-3.5 px-3">Subscription</th>
                <th className="py-3.5 px-4">Per-Student &amp; Billing</th>
                <th className="py-3.5 px-4">Payment &amp; Due</th>
                <th className="py-3.5 px-4">Lifecycle Status</th>
                <th className="py-3.5 px-5 text-right">Operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-400">
                    <Building2 className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-600">No institutions match the active filter</p>
                    <p className="text-xs text-slate-400 mt-1">Try clearing search terms or status selections</p>
                  </td>
                </tr>
              ) : (
                filtered.map((inst) => {
                  const avatar = getInstitutionAvatar(inst.name);
                  const studentLoad = inst.max_student_capacity > 0
                    ? Math.round(((inst.student_count || 0) / inst.max_student_capacity) * 100)
                    : 0;
                  const staffLoad = inst.max_staff_capacity > 0
                    ? Math.round(((inst.staff_count || 0) / inst.max_staff_capacity) * 100)
                    : 0;

                  return (
                    <tr
                      key={inst.id}
                      className="hover:bg-slate-50/60 transition-colors group"
                    >
                      {/* 1. Institution Name & Subdomain */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3.5">
                          <div
                            className={cn(
                              'w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center font-black text-sm shrink-0 shadow-2xs border border-white/20',
                              avatar.gradient
                            )}
                          >
                            {avatar.char}
                          </div>
                          <div className="min-w-0 max-w-[280px]">
                            <div className="flex items-center gap-1.5">
                              <h4
                                onClick={() => setSelectedInstForProfile(inst)}
                                className="font-bold text-slate-900 text-sm hover:text-indigo-600 transition-colors cursor-pointer truncate"
                                title={inst.name}
                              >
                                {inst.name}
                              </h4>
                              {inst.status === 'active' && (
                                <span title="Verified Enterprise Tenant">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                </span>
                              )}
                            </div>

                            {/* Subdomain Pill with Copy Button */}
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="font-mono text-[10.5px] text-slate-500 bg-slate-100/90 px-2 py-0.5 rounded-md border border-slate-200/70 truncate max-w-[220px]">
                                {inst.domain || `${inst.slug}.alphaeduhub.in`}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(inst.domain || `${inst.slug}.alphaeduhub.in`, 'domain')
                                }
                                title="Copy Subdomain URL"
                                className="text-slate-400 hover:text-slate-700 p-0.5 rounded transition-colors cursor-pointer"
                              >
                                {copiedDomain === (inst.domain || `${inst.slug}.alphaeduhub.in`) ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Campus Location */}
                      <td className="py-4 px-4 text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-xs font-semibold text-slate-700">{inst.location || 'India'}</span>
                        </div>
                      </td>

                      {/* 3. Students / Load */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-bold text-slate-900">
                              {(inst.student_count || 0).toLocaleString()}
                            </span>
                            <span className="text-slate-400">/</span>
                            <span className="text-slate-500 font-semibold">
                              {(inst.max_student_capacity || 1200).toLocaleString()}
                            </span>
                          </div>
                          <div className="w-28 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={cn(
                                'h-1.5 rounded-full transition-all duration-300',
                                studentLoad > 90
                                  ? 'bg-rose-500'
                                  : studentLoad > 70
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              )}
                              style={{ width: `${Math.min(studentLoad, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 4. Staff Quota */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-bold text-slate-900">
                              {(inst.staff_count || 0).toLocaleString()}
                            </span>
                            <span className="text-slate-400">/</span>
                            <span className="text-slate-500 font-semibold">
                              {(inst.max_staff_capacity || 90).toLocaleString()}
                            </span>
                          </div>
                          <div className="w-24 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-indigo-500 h-1.5 rounded-full transition-all duration-300"
                              style={{ width: `${Math.min(staffLoad, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 5. Subscription Tier */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        {inst.plan_id === 'enterprise' ? (
                          <span className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-gradient-to-r from-purple-50 to-indigo-50 text-purple-700 border border-purple-200/80 inline-flex items-center gap-1 shadow-2xs">
                            <Sparkles className="w-3 h-3 text-purple-600" />
                            <span>Enterprise</span>
                          </span>
                        ) : inst.plan_id === 'professional' ? (
                          <span className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/80 inline-flex items-center gap-1">
                            <span>Professional</span>
                          </span>
                        ) : inst.plan_id === 'growth' ? (
                          <span className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-sky-50 text-sky-700 border border-sky-200/80 inline-flex items-center gap-1">
                            <span>Growth</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80 inline-flex items-center gap-1">
                            <span>Starter</span>
                          </span>
                        )}
                      </td>

                      {/* 6. Per-Student Billing & Total */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="text-xs">
                          <div className="flex items-center gap-1 font-black text-slate-900">
                            <IndianRupee className="w-3 h-3 text-indigo-600" />
                            <span>₹{parseFloat(inst.per_student_fee?.toString() || '0').toLocaleString('en-IN')}</span>
                            <span className="text-[10px] text-slate-400 font-normal">/student</span>
                          </div>
                          <span className="text-[10px] text-indigo-700 block font-semibold mt-0.5">
                            Total: ₹{(
                              (inst.student_count || 0) * parseFloat(inst.per_student_fee?.toString() || '0') +
                              parseFloat(inst.base_fee?.toString() || '0') > 0
                                ? (inst.student_count || 0) * parseFloat(inst.per_student_fee?.toString() || '0') + parseFloat(inst.base_fee?.toString() || '0')
                                : parseFloat(inst.monthly_fee?.toString() || '0')
                            ).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </td>

                      {/* 7. Payment Status & Due Date */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold capitalize',
                              inst.payment_status === 'paid' || (!inst.payment_status && parseFloat(inst.monthly_fee?.toString() || '0') === 0)
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : inst.payment_status === 'overdue'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            )}
                          >
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                inst.payment_status === 'paid' || (!inst.payment_status && parseFloat(inst.monthly_fee?.toString() || '0') === 0)
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500 animate-pulse'
                              )}
                            />
                            <span>{inst.payment_status || 'Paid'}</span>
                          </span>
                          {inst.next_due_date && (
                            <span className="text-[10px] text-slate-400 block font-mono">
                              Due: {new Date(inst.next_due_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 8. Status */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        {inst.status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>Active • Live</span>
                          </span>
                        ) : inst.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200/90">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Pending Review</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Inactive</span>
                          </span>
                        )}
                      </td>

                      {/* 9. Operations */}
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Configure Per-Student Charges & Due Date */}
                          <button
                            type="button"
                            onClick={() => setSelectedInstForBilling(inst)}
                            title="Configure Per-Student Charges & Payment Due Date"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors cursor-pointer"
                          >
                            <IndianRupee className="w-3.5 h-3.5 text-indigo-600" />
                          </button>

                          {/* Launch Campus Console */}
                          {inst.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => handleLaunchInstitution(inst.id)}
                              title="Launch Campus Management Console"
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold text-xs hover:bg-indigo-100 hover:text-indigo-800 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <span>Launch</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}

                          {/* 360° Profile & Dossier View */}
                          <button
                            type="button"
                            onClick={() => setSelectedInstForProfile(inst)}
                            title="Inspect 360° Tenant Dossier & Profile"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Capacity Config */}
                          <button
                            type="button"
                            onClick={() => onSetCapacity(inst)}
                            title="Configure Student/Staff Capacity Quotas"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                          </button>

                          {/* Status Actions */}
                          {inst.status === 'pending' ? (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(inst, 'active')}
                              title="Approve & Provision Workspace"
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                          ) : inst.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(inst, 'inactive')}
                              title="Deactivate / Suspend Institution"
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(inst, 'active')}
                              title="Reactivate Institution"
                              className="p-1.5 rounded-lg border border-emerald-200 text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Permanent Delete Institution */}
                          <button
                            type="button"
                            onClick={() => setDeletingInst(inst)}
                            title="Permanently Delete Institution & All Related Data"
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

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
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Dedicated Domain</span>
                  <p className="font-mono text-slate-800 font-semibold mt-0.5 truncate">
                    {selectedInstForDetails.domain || `${selectedInstForDetails.slug}.alphaeduhub.in`}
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

              <div className="p-3.5 bg-indigo-50/70 rounded-2xl border border-indigo-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider block">
                    Per-Student Active Headcount Pricing
                  </span>
                  <p className="text-sm font-extrabold text-indigo-950 mt-0.5">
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
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer flex items-center gap-1"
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
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>360° Profile</span>
                </button>
                {selectedInstForDetails.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleLaunchInstitution(selectedInstForDetails.id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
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
