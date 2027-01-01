'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Search,
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  Mail,
  Phone,
  MapPin,
  Key,
  RefreshCw,
  PauseCircle,
  PlayCircle,
  Layers,
  Users,
  GraduationCap,
  HardDrive,
  CreditCard,
  Download,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  ChevronRight,
  Bell,
  Sparkles,
  Globe,
  Eye,
  X,
  Loader2,
  Share2,
  Sliders,
  Shield,
  FileCheck2,
} from 'lucide-react';
import { Institution } from '@/types';
import { TaxInvoiceModal, TaxInvoiceData } from '@/components/TaxInvoiceModal';
import { splitInclusiveGst } from '@/lib/billing-math';
import { cn, getInstitutionCredentialEmail } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

interface InstitutionProfileViewProps {
  institutionId: string;
  initialData?: Institution | null;
  onBack: () => void;
  onRefreshDirectory?: () => void;
}

export const InstitutionProfileView: React.FC<InstitutionProfileViewProps> = ({
  institutionId,
  initialData,
  onBack,
  onRefreshDirectory,
}) => {
  const { success, error: toastError, info } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'staff' | 'billing' | 'audit'>('overview');

  const [selectedInvoice, setSelectedInvoice] = useState<TaxInvoiceData | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isRotating, setIsRotating] = useState(false);
  const [isTogglingMaintenance, setIsTogglingMaintenance] = useState(false);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // White-Label & Feature Controls state
  const [brandDisplayName, setBrandDisplayName] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandPrimaryColor, setBrandPrimaryColor] = useState('#0066FF');
  const [brandTeacherColor, setBrandTeacherColor] = useState('#059669');
  const [brandFeatures, setBrandFeatures] = useState<Record<string, boolean>>({
    white_label: false,
    online_fees: true,
    ai_mcq: true,
    study_materials: true,
    leave_management: true,
    biometric_lock: true,
  });
  const [isSavingBrand, setIsSavingBrand] = useState(false);

  // Password rotation modal
  const [rotatedPasswordModal, setRotatedPasswordModal] = useState<{
    newPassword: string;
    targetEmail: string;
    emailSent: boolean;
  } | null>(null);

  // Fetch complete 360-degree profile
  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/institutions/${institutionId}/profile`);
      const json = await res.json();
      if (json.success && json.data) {
        setProfileData(json.data);
        const inst = json.data.institution || {};
        setBrandDisplayName(inst.app_display_name || '');
        setBrandTagline(inst.tagline || '');
        setBrandLogoUrl(inst.logo_url || '');
        setBrandPrimaryColor(inst.primary_color || '#0066FF');
        setBrandTeacherColor(inst.teacher_primary_color || '#059669');
        setBrandFeatures({
          white_label: Boolean(inst.features?.white_label),
          online_fees: inst.features?.online_fees !== false,
          ai_mcq: inst.features?.ai_mcq !== false,
          study_materials: inst.features?.study_materials !== false,
          leave_management: inst.features?.leave_management !== false,
          biometric_lock: inst.features?.biometric_lock !== false,
        });
      } else {
        toastError(json.error || 'Failed to load institution dossier.');
      }
    } catch (err: any) {
      console.error('Error fetching profile:', err);
      toastError('Network error retrieving institution details.');
    } finally {
      setLoading(false);
    }
  };

  const fetchProfileRef = React.useRef(fetchProfile);
  fetchProfileRef.current = fetchProfile;

  useEffect(() => {
    if (institutionId) {
      fetchProfileRef.current();
    }
  }, [institutionId]);

  const copyToClipboard = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
    info('Copied to clipboard');
  };

  const handleSaveBrandAndFeatures = async () => {
    if (isSavingBrand) return;
    setIsSavingBrand(true);
    try {
      const res = await fetch(`/api/institutions/${institutionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_display_name: brandDisplayName.trim() || null,
          tagline: brandTagline.trim() || null,
          logo_url: brandLogoUrl.trim() || null,
          primary_color: brandPrimaryColor.trim() || null,
          teacher_primary_color: brandTeacherColor.trim() || null,
          features: brandFeatures,
        }),
      });
      const json = await res.json();
      if (json.success) {
        success('White-label branding & feature toggles saved.');
        await fetchProfile();
      } else {
        toastError(json.error || 'Failed to save branding & features.');
      }
    } catch {
      toastError('Network error saving branding & features.');
    } finally {
      setIsSavingBrand(false);
    }
  };

  // 1. Impersonate / Login As handler
  const handleImpersonate = async () => {
    if (isImpersonating) return;
    setIsImpersonating(true);
    try {
      const res = await fetch('/api/institution/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institutionId }),
      });
      const data = await res.json();
      if (data.success) {
        success(`Active campus switched to ${data.institution?.name || 'institution'}. Opening portal...`);
        // Open Institutional Admin dashboard in new tab or current window
        setTimeout(() => {
          window.open('/institution', '_blank');
          setIsImpersonating(false);
        }, 500);
      } else {
        toastError(data.error || 'Failed to switch to institutional workspace.');
        setIsImpersonating(false);
      }
    } catch (err: any) {
      toastError(err.message || 'Error executing impersonation.');
      setIsImpersonating(false);
    }
  };

  // 2. Rotate & Resend Admin Password handler
  const handleRotateCredentials = async () => {
    if (isRotating) return;
    const confirmAction = window.confirm(
      'Are you sure you want to rotate this campus administrator password? A new temporary password will be generated and instantly emailed via direct SMTP to the administrator.'
    );
    if (!confirmAction) return;

    setIsRotating(true);
    try {
      const res = await fetch(`/api/institutions/${institutionId}/rotate-credentials`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        setRotatedPasswordModal({
          newPassword: data.newPassword,
          targetEmail: data.targetEmail,
          emailSent: data.emailSent,
        });
        success('Password rotated successfully and email dispatched.');
        fetchProfile();
        if (onRefreshDirectory) onRefreshDirectory();
      } else {
        toastError(data.error || 'Failed to rotate credentials.');
      }
    } catch (err: any) {
      toastError(err.message || 'Error rotating administrator credentials.');
    } finally {
      setIsRotating(false);
    }
  };

  // 3. Maintenance Mode Toggle handler
  const handleToggleMaintenance = async () => {
    if (isTogglingMaintenance || !profileData) return;
    const currentStatus = profileData.institution.status;
    const targetStatus = currentStatus === 'maintenance' ? 'active' : 'maintenance';

    setIsTogglingMaintenance(true);
    try {
      const res = await fetch(`/api/institutions/${institutionId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = await res.json();
      if (data.success) {
        success(
          targetStatus === 'maintenance'
            ? 'Campus placed in Maintenance Mode.'
            : 'Campus restored to Active state.'
        );
        fetchProfile();
        if (onRefreshDirectory) onRefreshDirectory();
      } else {
        toastError(data.error || 'Failed to update campus status.');
      }
    } catch (err: any) {
      toastError(err.message || 'Error updating campus maintenance status.');
    } finally {
      setIsTogglingMaintenance(false);
    }
  };

  // Note: Gateway credentials & payment secret vault are managed exclusively in Root Authority.

  const inst = profileData?.institution || initialData;
  const admin = profileData?.primaryAdmin;
  const campus = profileData?.campusDetails;
  const metrics = profileData?.metrics;
  const subscription = profileData?.subscription;
  const payments = profileData?.payments || [];
  const auditTrail = profileData?.auditTrail || [];
  const staffList = profileData?.staffList || [];

  const isMaintenance = inst?.status === 'maintenance';

  const formatCreationDate = (dateString?: string) => {
    if (!dateString) return 'Not Available';
    try {
      return new Date(dateString).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Not Available';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-16">
      {/* Back to Directory Action */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-[#3e83f7] bg-white hover:bg-slate-50 border border-slate-200/90 px-3.5 py-2 rounded-xl transition-all cursor-pointer shadow-2xs group"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-400 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to Directory</span>
        </button>
      </div>

      {loading && !profileData ? (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center shadow-xs">
          <Loader2 className="w-8 h-8 animate-spin text-[#3e83f7] mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800">Retrieving 360° Institutional Dossier...</p>
          <p className="text-xs text-slate-400 mt-1">Aggregating capacity ledger, active credentials, and audit trail</p>
        </div>
      ) : (
        <>
          {/* 3. Campus Header Showcase Banner */}
          <div className="relative overflow-hidden bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 shadow-xs">
            {/* Background subtle ambient gradient & architecture watermark */}
            <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-sky-50/70 via-blue-50/20 to-transparent pointer-events-none" />
            
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-4">
                {/* Shield / Crest Badge */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#3e83f7] to-[#1d4ed8] text-white flex items-center justify-center font-bold text-xl shadow-md shadow-blue-500/20 border-2 border-white ring-1 ring-blue-500/20 shrink-0">
                  <ShieldCheck className="w-7 h-7 text-white" />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                      {inst?.name || 'Institution Campus'}
                    </h1>

                    {/* Status Pill */}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider',
                        isMaintenance
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : inst?.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      )}
                    >
                      <span
                        className={cn(
                          'w-1.5 h-1.5 rounded-full',
                          isMaintenance ? 'bg-amber-500' : inst?.status === 'active' ? 'bg-emerald-500' : 'bg-rose-500'
                        )}
                      />
                      {isMaintenance ? 'Maintenance' : inst?.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </div>

                  {/* Secondary Details Row */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs text-slate-500 mt-2">
                    {/* Registration / Credential Email + Copy */}
                    <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60">
                      <span>{getInstitutionCredentialEmail(inst)}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(getInstitutionCredentialEmail(inst), 'domain')}
                        className="hover:text-[#3e83f7] cursor-pointer transition-colors"
                        title="Copy registration & credential email"
                      >
                        {copiedField === 'domain' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    </div>

                    <span className="text-slate-300">|</span>

                    {/* Plan Badge */}
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500 font-medium">Plan:</span>
                      <span className="px-2.5 py-0.5 bg-sky-50 border border-sky-200/80 text-[#3e83f7] rounded-md font-semibold text-[11px]">
                        {subscription?.plan || inst?.plan_id || 'Standard'}
                      </span>
                    </div>

                    <span className="text-slate-300">|</span>

                    {/* Onboarding Date */}
                    <span className="text-slate-500">
                      Since: <strong className="font-semibold text-slate-700">{formatCreationDate(inst?.created_at)}</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* Campus Classification Graphic */}
              <div className="hidden lg:flex items-center gap-3 pr-2 opacity-85">
                <div className="px-4 py-2 bg-slate-50/80 backdrop-blur-xs border border-slate-200/60 rounded-xl flex items-center gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#3e83f7]">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Campus Tier</span>
                    <span className="text-xs font-bold text-slate-800">
                      {campus?.affiliation && campus?.affiliation !== 'Not Provided'
                        ? `${campus.affiliation} Campus`
                        : 'Institutional Workspace'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Top 3 Cards Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1: Campus Details */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900">Campus Details</h3>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between">
                    <span className="text-slate-400 font-medium flex items-center gap-1.5">
                      <GraduationCap className="w-3.5 h-3.5" /> Affiliation
                    </span>
                    <span className="font-semibold text-slate-800 text-right">
                      {campus?.affiliation || 'Not Provided'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between">
                    <span className="text-slate-400 font-medium flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Location
                    </span>
                    <span className="font-semibold text-slate-800 text-right max-w-[160px] truncate" title={campus?.location}>
                      {campus?.location || 'Not Provided'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between">
                    <span className="text-slate-400 font-medium flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Student Capacity
                    </span>
                    <span className="font-semibold text-slate-800 font-mono">
                      {campus?.studentCapacity?.toLocaleString() || '1,000'}
                    </span>
                  </div>

                  <div className="flex items-start justify-between">
                    <span className="text-slate-400 font-medium flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" /> Staff Capacity
                    </span>
                    <span className="font-semibold text-slate-800 font-mono">
                      {campus?.staffCapacity?.toLocaleString() || '75'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Primary Admin */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900">Primary Admin</h3>
                  </div>

                  <span className="text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-[#3e83f7] px-2.5 py-0.5 rounded-full border border-sky-200/80">
                    Institution Admin
                  </span>
                </div>

                <div className="mt-4 flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#3e83f7] to-[#1d4ed8] text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm shadow-blue-500/20">
                    {admin?.avatarInitials || 'AD'}
                  </div>

                  <div className="space-y-1.5 text-xs min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-900 truncate">
                        {admin?.name || 'Administrator'}
                      </span>
                      <a
                        href={`mailto:${admin?.email}`}
                        className="text-slate-400 hover:text-[#3e83f7] transition-colors"
                        title="Send direct email"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px] truncate">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{admin?.email || 'Not Provided'}</span>
                      {admin?.email && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(admin.email, 'adminEmail')}
                          className="hover:text-[#3e83f7] transition-colors cursor-pointer shrink-0"
                          title="Copy email"
                        >
                          {copiedField === 'adminEmail' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px]">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{admin?.phone || 'Not Provided'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Quick Actions */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900">Quick Actions</h3>
                </div>

                <div className="mt-3.5 space-y-2">
                  {/* Action 1: Impersonate / Login As (Premium Sky Blue) */}
                  <button
                    type="button"
                    onClick={handleImpersonate}
                    disabled={isImpersonating}
                    className="w-full px-3.5 py-2.5 bg-gradient-to-r from-[#3e83f7] via-[#2b73eb] to-[#1d4ed8] hover:from-[#2e74e6] hover:to-[#1741ba] text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 hover:shadow-lg hover:shadow-blue-500/30 transition-all flex items-center justify-between cursor-pointer group"
                  >
                    <span className="flex items-center gap-2">
                      <Key className="w-3.5 h-3.5 text-blue-100" />
                      <span>{isImpersonating ? 'Switching Session...' : 'Impersonate / Login As'}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-blue-100 group-hover:translate-x-0.5 transition-transform" />
                  </button>

                  {/* Action 2: Rotate & Resend Admin Password */}
                  <button
                    type="button"
                    onClick={handleRotateCredentials}
                    disabled={isRotating}
                    className="w-full px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/90 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
                  >
                    {isRotating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3e83f7]" />
                    ) : (
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span>{isRotating ? 'Rotating Credentials...' : 'Rotate & Resend Admin Password'}</span>
                  </button>

                  {/* Action 3: Put in Maintenance Mode */}
                  <button
                    type="button"
                    onClick={handleToggleMaintenance}
                    disabled={isTogglingMaintenance}
                    className={cn(
                      'w-full px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-between border cursor-pointer',
                      isMaintenance
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/90'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {isMaintenance ? (
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>
                        {isTogglingMaintenance
                          ? 'Updating Status...'
                          : isMaintenance
                          ? 'Resume Live Operations'
                          : 'Put in Maintenance Mode'}
                      </span>
                    </span>
                    <AlertCircle className="w-3 h-3 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Navigation Tabs Bar */}
          <div className="flex items-center gap-2 border-b border-slate-200/80 pt-2 overflow-x-auto">
            {[
              { id: 'overview', label: 'Overview', icon: Layers },
              { id: 'staff', label: 'Admins & Staff', icon: Users },
              { id: 'billing', label: 'Billing & Invoices', icon: CreditCard },
              { id: 'audit', label: 'Audit Logs', icon: ShieldCheck },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    'px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 border-b-2 -mb-px cursor-pointer',
                    isActive
                      ? 'bg-white text-[#3e83f7] border-[#3e83f7] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 border-transparent hover:bg-slate-50'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 6. TAB CONTENT */}
          {activeTab === 'overview' && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Row 1: Live Health & Capacity Ledger + Subscription & Plan */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Card: Live Health & Capacity Ledger (8 of 12) */}
                <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-6">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                        <HardDrive className="w-4 h-4" />
                      </div>
                      <h3 className="font-extrabold text-base text-slate-900">
                        Live Health &amp; Capacity Ledger
                      </h3>
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      All Systems Operational
                    </span>
                  </div>

                  {/* 2 Enrolled Students & Staff Members Metric Bars */}
                  {(() => {
                    const enrolled = metrics?.enrolledStudents ?? inst?.student_count ?? 0;
                    const studentCap = metrics?.studentCapacity || campus?.studentCapacity || inst?.max_student_capacity || 1000;
                    const studentPct = studentCap > 0 ? Math.min(100, Math.round((enrolled / studentCap) * 100)) : 0;

                    const staffCount = metrics?.staffMembers ?? (staffList.length > 0 ? staffList.length : (inst?.staff_count ?? 0));
                    const staffCap = metrics?.staffCapacity || campus?.staffCapacity || inst?.max_staff_capacity || 75;
                    const staffPct = staffCap > 0 ? Math.min(100, Math.round((staffCount / staffCap) * 100)) : 0;

                    const storageTotal = metrics?.storage?.totalAllocatedGb || 100;
                    const storageUsed = metrics?.storage?.totalUsedGb || 0;
                    const storagePct = metrics?.storage?.usedPercentage ?? (storageTotal > 0 ? Math.round((storageUsed / storageTotal) * 100) : 0);
                    const hwGb = metrics?.storage?.breakdown?.homework || 0;
                    const photoGb = metrics?.storage?.breakdown?.photos || 0;
                    const circGb = metrics?.storage?.breakdown?.circulars || 0;
                    const otherGb = metrics?.storage?.breakdown?.other || 0;

                    return (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* Metric 1: Enrolled Students */}
                          <div className="p-4 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                                  <GraduationCap className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-slate-700">Enrolled Students</span>
                              </div>
                              <span className="font-mono text-xs font-extrabold text-slate-900">
                                {enrolled.toLocaleString()} / {studentCap.toLocaleString()}
                              </span>
                            </div>

                            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-sky-400 to-[#3e83f7] h-2 rounded-full transition-all duration-500"
                                style={{ width: `${studentPct}%` }}
                              />
                            </div>

                            <div className="flex justify-between items-center text-[10px] text-slate-400 font-semibold">
                              <span>Utilization</span>
                              <span className="text-slate-700 font-bold">{studentPct}%</span>
                            </div>
                          </div>

                          {/* Metric 2: Staff Members */}
                          <div className="p-4 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-sky-100/70 text-sky-700 flex items-center justify-center">
                                  <Users className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-slate-700">Staff Members</span>
                              </div>
                              <span className="font-mono text-xs font-extrabold text-slate-900">
                                {staffCount.toLocaleString()} / {staffCap.toLocaleString()}
                              </span>
                            </div>

                            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-sky-500 to-[#3e83f7] h-2 rounded-full transition-all duration-500"
                                style={{ width: `${staffPct}%` }}
                              />
                            </div>

                            <div className="flex justify-between items-center text-[10px] text-slate-400 font-semibold">
                              <span>Staff Ratio</span>
                              <span className="text-slate-700 font-bold">{staffPct}%</span>
                            </div>
                          </div>
                        </div>

                        {/* Cloud Storage Usage Section */}
                        <div className="p-4 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                              <HardDrive className="w-4 h-4 text-[#3e83f7]" />
                              <span>Cloud Storage Usage</span>
                            </div>
                            <span className="text-xs font-bold text-slate-700 font-mono">
                              Total Used: {storageUsed} GB / {storageTotal} GB ({storagePct}%)
                            </span>
                          </div>

                          {/* Multi-segment Progress Bar */}
                          <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden flex">
                            {hwGb > 0 && (
                              <div
                                className="bg-[#3e83f7] h-full"
                                style={{ width: `${(hwGb / storageTotal) * 100}%` }}
                                title={`Homework: ${hwGb} GB`}
                              />
                            )}
                            {photoGb > 0 && (
                              <div
                                className="bg-sky-400 h-full"
                                style={{ width: `${(photoGb / storageTotal) * 100}%` }}
                                title={`Student Photos: ${photoGb} GB`}
                              />
                            )}
                            {circGb > 0 && (
                              <div
                                className="bg-emerald-500 h-full"
                                style={{ width: `${(circGb / storageTotal) * 100}%` }}
                                title={`Circulars & Notices: ${circGb} GB`}
                              />
                            )}
                            {otherGb > 0 && (
                              <div
                                className="bg-slate-400 h-full"
                                style={{ width: `${(otherGb / storageTotal) * 100}%` }}
                                title={`Other: ${otherGb} GB`}
                              />
                            )}
                          </div>

                          {/* Segment Legend */}
                          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1 font-medium">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#3e83f7]"></span>
                              <span>Homework <strong className="font-semibold text-slate-800">{hwGb} GB</strong></span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-sky-400"></span>
                              <span>Student Photos <strong className="font-semibold text-slate-800">{photoGb} GB</strong></span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              <span>Circulars &amp; Notices <strong className="font-semibold text-slate-800">{circGb} GB</strong></span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                              <span>Other <strong className="font-semibold text-slate-800">{otherGb} GB</strong></span>
                            </div>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Right Card: Subscription & Plan (4 of 12) */}
                <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between">
                  <div className="space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                          <Layers className="w-4 h-4" />
                        </div>
                        <h3 className="font-extrabold text-base text-slate-900">Subscription &amp; Plan</h3>
                      </div>
                      <span className="text-[11px] font-bold uppercase tracking-wider bg-sky-50 text-[#3e83f7] px-2.5 py-0.5 rounded-full border border-sky-200/80">
                        {subscription?.plan || inst?.plan_id || 'Standard'}
                      </span>
                    </div>

                    <div className="space-y-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Billing Cycle</span>
                        <span className="font-bold text-slate-800">{subscription?.billingCycle || 'Annual'}</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Plan Status</span>
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Active
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Next Renewal</span>
                        <span className="font-bold text-slate-800 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {subscription?.nextRenewal || 'Not Scheduled'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Amount</span>
                        <span className="font-extrabold text-slate-900 font-mono text-sm">
                          {subscription?.amountFormatted || '₹0'} <span className="text-[10px] text-slate-400 font-normal">+ GST</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-100 mt-6">
                    <button
                      type="button"
                      onClick={() => setActiveTab('billing')}
                      className="w-full py-2.5 px-4 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200/90 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[#3e83f7]" />
                      <span>View Billing &amp; Invoices &rarr;</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Recent Payments (Razorpay) + Institution Audit Trail */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Table: Recent Payments (Razorpay) (7 of 12) */}
                <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">Recent Payments (Razorpay)</h3>
                    </div>

                    <button
                      onClick={() => setActiveTab('billing')}
                      className="text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All Invoices</span>
                      <span>&rarr;</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          <th className="pb-2.5">Date</th>
                          <th className="pb-2.5">Transaction ID</th>
                          <th className="pb-2.5">Amount</th>
                          <th className="pb-2.5">Type</th>
                          <th className="pb-2.5 text-right">Invoice</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-400">
                              <CreditCard className="w-6 h-6 mx-auto mb-1.5 text-slate-300" />
                              <p className="font-semibold text-slate-600 text-xs">No payment transactions recorded yet</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">Billing invoices and Razorpay transaction receipts will appear here.</p>
                            </td>
                          </tr>
                        ) : (
                          payments.slice(0, 3).map((pay: any) => (
                            <tr key={pay.id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="py-3 font-medium text-slate-700">{pay.date}</td>
                              <td className="py-3 font-mono text-[11px] text-slate-800">
                                <span className="flex items-center gap-1.5">
                                  {pay.transactionId}
                                  <button
                                    onClick={() => copyToClipboard(pay.transactionId, pay.id)}
                                    className="text-slate-400 hover:text-slate-600"
                                    title="Copy Transaction ID"
                                  >
                                    {copiedField === pay.id ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3 text-slate-400" />
                                    )}
                                  </button>
                                </span>
                              </td>
                              <td className="py-3 font-bold text-slate-900 font-mono">{pay.amount}</td>
                              <td className="py-3">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {pay.type}
                                </span>
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  onClick={() => setSelectedInvoice(pay.invoice)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3e83f7] hover:text-[#2563eb] cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Invoice (PDF)</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right Timeline: Institution Audit Trail (5 of 12) */}
                <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">Institution Audit Trail</h3>
                    </div>

                    <button
                      onClick={() => setActiveTab('audit')}
                      className="text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] flex items-center gap-1 cursor-pointer"
                    >
                      <span>View Full Log</span>
                      <span>&rarr;</span>
                    </button>
                  </div>

                  {auditTrail.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">
                      <ShieldCheck className="w-6 h-6 mx-auto mb-1.5 text-slate-300" />
                      <p className="font-semibold text-slate-600 text-xs">No audit events recorded yet</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Campus security and administrative actions will be logged here.</p>
                    </div>
                  ) : (
                    <div className="relative pl-6 space-y-4">
                      {/* Vertical connecting line */}
                      <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-slate-200" />

                      {auditTrail.slice(0, 4).map((audit: any, index: number) => (
                        <div key={audit.id || index} className="relative text-xs flex items-start gap-3">
                          {/* Connected Node Badge */}
                          <div className="w-5 h-5 rounded-full bg-white border-2 border-[#3e83f7] text-[#3e83f7] flex items-center justify-center absolute -left-[27px] top-0.5 shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#3e83f7]"></span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-800 leading-snug">{audit.title}</p>
                            <span className="text-[10.5px] text-slate-400 block mt-0.5">{audit.date}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Row 3: White-Label Branding & Feature Toggles */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#3e83f7]" />
                      White-Label Branding &amp; Feature Toggles
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Customize mobile app theme colors, logo, display name, and enabled modules for this institute.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveBrandAndFeatures}
                    disabled={isSavingBrand}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-all"
                  >
                    {isSavingBrand ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{isSavingBrand ? 'Saving...' : 'Save Branding & Features'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">App Display Name</label>
                    <input
                      type="text"
                      value={brandDisplayName}
                      onChange={(e) => setBrandDisplayName(e.target.value)}
                      placeholder="e.g. DPS Campus App"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 font-medium focus:outline-none focus:border-[#3e83f7]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tagline</label>
                    <input
                      type="text"
                      value={brandTagline}
                      onChange={(e) => setBrandTagline(e.target.value)}
                      placeholder="e.g. Institutional Academic Gateway"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 font-medium focus:outline-none focus:border-[#3e83f7]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Logo URL (HTTPS PNG/SVG)</label>
                    <input
                      type="url"
                      value={brandLogoUrl}
                      onChange={(e) => setBrandLogoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 font-medium focus:outline-none focus:border-[#3e83f7]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Student Primary Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(brandPrimaryColor) ? brandPrimaryColor : '#0066FF'}
                        onChange={(e) => setBrandPrimaryColor(e.target.value)}
                        className="w-10 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={brandPrimaryColor}
                        onChange={(e) => setBrandPrimaryColor(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-mono text-slate-900 focus:outline-none focus:border-[#3e83f7]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Teacher Primary Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(brandTeacherColor) ? brandTeacherColor : '#059669'}
                        onChange={(e) => setBrandTeacherColor(e.target.value)}
                        className="w-10 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={brandTeacherColor}
                        onChange={(e) => setBrandTeacherColor(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 font-mono text-slate-900 focus:outline-none focus:border-[#3e83f7]"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-700 mb-2.5">Module &amp; White-Label Feature Toggles</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[
                      { key: 'white_label', label: 'White-Label Branding' },
                      { key: 'online_fees', label: 'Online Fee Payment' },
                      { key: 'ai_mcq', label: 'AI MCQ Quiz Generator' },
                      { key: 'study_materials', label: 'Study Materials Library' },
                      { key: 'leave_management', label: 'Leave Applications' },
                      { key: 'biometric_lock', label: 'Biometric App Lock' },
                    ].map((item) => {
                      const enabled = Boolean(brandFeatures[item.key]);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setBrandFeatures((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                          }
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            enabled
                              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          <span>{item.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              enabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                            }`}
                          >
                            {enabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Admins & Staff */}
          {activeTab === 'staff' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Campus Administrators &amp; Faculty</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Assigned staff members, leadership, and operational personnel.</p>
                </div>
                <span className="text-xs font-bold font-mono px-2.5 py-1 bg-slate-100 rounded-lg text-slate-700">
                  {staffList.length} Active Records
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3">Name &amp; Role</th>
                      <th className="pb-3">Official Email</th>
                      <th className="pb-3">Permissions</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-400">
                          <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                          <p className="font-semibold text-slate-700 text-xs">No faculty or staff members enrolled yet</p>
                          <p className="text-[11px] text-slate-400 mt-1">Staff accounts will appear here once teachers and administrators are registered.</p>
                        </td>
                      </tr>
                    ) : (
                      staffList.map((st: any) => (
                        <tr key={st.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-sky-100 text-[#3e83f7] font-bold text-xs flex items-center justify-center">
                                {st.name?.charAt(0) || 'U'}
                              </div>
                              <div>
                                <span className="font-bold text-slate-900 block">{st.name}</span>
                                <span className="text-[11px] text-slate-400">{st.role}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 font-mono text-slate-600">{st.email}</td>
                          <td className="py-3.5">
                            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#3e83f7] font-semibold text-[10.5px] border border-sky-200/80">
                              {st.role?.includes('Admin') ? 'Full Campus Access' : 'Teacher Portal'}
                            </span>
                          </td>
                          <td className="py-3.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Active
                            </span>
                          </td>
                          <td className="py-3.5 text-right">
                            <button
                              onClick={() => info(`Administrative actions for ${st.name}`)}
                              className="text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] cursor-pointer"
                            >
                              Manage Permissions
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Billing & Invoices */}
          {activeTab === 'billing' && !selectedInvoice && payments.length > 0 && (
            <div className="print-area hidden print:block text-xs text-black">
              <h1 className="text-lg font-bold">Payment Statement: {payments[0].invoice.institutionName}</h1>
              <p className="mb-4">Latest {payments.length} billing records. Amounts include 18% GST.</p>
              <table className="w-full text-left">
                <thead>
                  <tr><th>Date</th><th>Invoice</th><th>Status</th><th>Taxable</th><th>GST</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {payments.map((pay: any) => {
                    const total = pay.invoice.totalAmount;
                    const { taxableAmount: taxable, totalGst } = splitInclusiveGst(total);
                    return (
                      <tr key={pay.id}>
                        <td>{pay.date}</td><td>{pay.invoice.invoiceNumber}</td><td>{pay.invoice.status}</td>
                        <td>₹{taxable.toFixed(2)}</td><td>₹{totalGst.toFixed(2)}</td><td>₹{total.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-4 font-bold">
                Total paid: ₹{payments.reduce((sum: number, pay: any) => sum + (pay.invoice.status === 'paid' ? pay.invoice.totalAmount : 0), 0).toFixed(2)}
              </p>
            </div>
          )}

          {selectedInvoice && (
            <TaxInvoiceModal invoice={selectedInvoice} isOpen onClose={() => setSelectedInvoice(null)} />
          )}

          {activeTab === 'billing' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Institutional Billing &amp; Tax Invoices</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Razorpay transaction statements, GST compliant invoices, and subscription terms.</p>
                </div>
                <button
                  onClick={() => window.print()}
                  disabled={payments.length === 0}
                  title={payments.length === 0 ? 'No payments to include in a statement yet' : undefined}
                  className="px-3.5 py-2 bg-[#3e83f7] hover:bg-[#2563eb] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs self-start sm:self-auto cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Annual Tax Statement</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3">Billing Date</th>
                      <th className="pb-3">Razorpay Reference</th>
                      <th className="pb-3">Subscription Period</th>
                      <th className="pb-3">Gross Amount</th>
                      <th className="pb-3">Tax Status</th>
                      <th className="pb-3 text-right">PDF Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <CreditCard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                          <p className="font-semibold text-slate-700 text-xs">No invoice records found</p>
                          <p className="text-[11px] text-slate-400 mt-1">SaaS subscription billing statements and tax invoices will be generated here.</p>
                        </td>
                      </tr>
                    ) : (
                      payments.map((pay: any) => (
                        <tr key={pay.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 font-medium text-slate-700">{pay.date}</td>
                          <td className="py-3.5 font-mono text-[11px] text-slate-800">{pay.transactionId}</td>
                          <td className="py-3.5 font-semibold text-slate-700">1 Year (Annual SaaS)</td>
                          <td className="py-3.5 font-extrabold text-slate-900 font-mono">{pay.amount}</td>
                          <td className="py-3.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              18% GST Paid
                            </span>
                          </td>
                          <td className="py-3.5 text-right">
                            <button
                              onClick={() => setSelectedInvoice(pay.invoice)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#3e83f7] hover:text-[#2563eb] cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download PDF</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: Audit Logs */}
          {activeTab === 'audit' && (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Campus Security &amp; Audit Trail</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Immutable record of governance changes, plan transitions, and credential dispatches.</p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                  {auditTrail.length} Logged Events
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3">Timestamp</th>
                      <th className="pb-3">Action</th>
                      <th className="pb-3">Event Details</th>
                      <th className="pb-3">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditTrail.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-400">
                          <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                          <p className="font-semibold text-slate-700 text-xs">No security audit events recorded yet</p>
                          <p className="text-[11px] text-slate-400 mt-1">Campus security and administrative actions will be logged here.</p>
                        </td>
                      </tr>
                    ) : (
                      auditTrail.map((log: any) => (
                        <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{log.date}</td>
                          <td className="py-3 font-bold text-slate-900">{log.title}</td>
                          <td className="py-3 text-slate-600 max-w-md">{log.description}</td>
                          <td className="py-3">
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider',
                                log.severity === 'warning'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : log.severity === 'success'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              )}
                            >
                              {log.severity || 'info'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Rotated Password Modal */}
      {rotatedPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-sky-50 text-[#3e83f7] flex items-center justify-center">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">Admin Password Rotated</h4>
                  <p className="text-[11px] text-slate-500">New credentials generated &amp; dispatched</p>
                </div>
              </div>
              <button
                onClick={() => setRotatedPasswordModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3.5 text-xs">
              <div className="p-3 bg-sky-50/70 border border-sky-200/80 rounded-2xl space-y-2">
                <div>
                  <span className="text-[10px] font-bold text-[#3e83f7] uppercase tracking-wider block">Recipient Administrator</span>
                  <span className="font-mono font-semibold text-slate-800">{rotatedPasswordModal.targetEmail}</span>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-[#3e83f7] uppercase tracking-wider block">New Temporary Password</span>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="font-mono font-bold text-base text-slate-900 tracking-wider">
                      {rotatedPasswordModal.newPassword}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(rotatedPasswordModal.newPassword, 'modalPassword')}
                      className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-sky-200 text-[#3e83f7] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copiedField === 'modalPassword' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Credentials emailed via direct SMTP to <strong>{rotatedPasswordModal.targetEmail}</strong>.</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setRotatedPasswordModal(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-2xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
