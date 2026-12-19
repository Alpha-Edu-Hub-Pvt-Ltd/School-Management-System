'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  School,
  Save,
  Check,
  RefreshCw,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  MapPin,
  Mail,
  Phone,
  Globe,
  Users,
  GraduationCap,
  HardDrive,
  Copy,
  Layers,
  Sparkles,
  ExternalLink,
  Clock,
  ChevronRight,
  Shield,
  FileText,
  User,
  Sliders,
  Upload,
  
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';
import { cn } from '@/lib/utils';
import { uploadToR2, getDownloadUrl, StorageError } from '@/lib/storage/client';
import { isR2Key } from '@/lib/storage/keys';
export default function InstitutionSettingsModule() {
  const { institution: contextInst } = useInstitution();
  const { success, error: toastError } = useToast();

  const [inst, setInst] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'capacity' | 'security' | 'audit'>('profile');

  // Profile Form State
  const [formData, setFormData] = useState({
    name: '',
    app_display_name: '',
    affiliation: 'CBSE',
    website: '',
    location: '',
    city: '',
    state: '',
    address: '',
    contact_email: '',
    contact_phone: '',
    admin_name: '',
    admin_email: '',
    admin_phone: '',
    admin_designation: 'Principal & Institutional Admin',
    academic_levels: ['Primary (K-5)', 'Middle School (6-8)', 'Secondary (9-10)', 'Senior Secondary (11-12)'],
  });

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Campus logo state
  const [logoKey, setLogoKey] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoProgress, setLogoProgress] = useState(0);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const populateFromInstitution = (targetInst: any) => {
    setInst(targetInst);

    let parsedNotes: any = {};
    try {
      parsedNotes = typeof targetInst.notes === 'string'
        ? JSON.parse(targetInst.notes)
        : (targetInst.notes || {});
    } catch {}
    setLogoKey(String(targetInst.metadata?.logo_key || parsedNotes.logo_key || ''));
    setFormData({
      name: targetInst.name || '',
      app_display_name: targetInst.app_display_name || '',
      affiliation: parsedNotes.affiliation || targetInst.affiliation || 'CBSE',
      website: parsedNotes.website || (targetInst.domain ? `https://${targetInst.domain}` : ''),
      location: targetInst.location || '',
      city: targetInst.city || '',
      state: targetInst.state || '',
      address: parsedNotes.address || '',
      contact_email: targetInst.contact_email || '',
      contact_phone: targetInst.contact_phone || '',
      admin_name: parsedNotes.admin_name || targetInst.contact_person || '',
      admin_email: parsedNotes.admin_email || targetInst.contact_email || '',
      admin_phone: parsedNotes.admin_phone || targetInst.contact_phone || '',
      admin_designation: parsedNotes.admin_designation || 'Principal & Institutional Admin',
      academic_levels: Array.isArray(parsedNotes.academic_levels) && parsedNotes.academic_levels.length > 0
        ? parsedNotes.academic_levels
        : ['Primary (K-5)', 'Middle School (6-8)', 'Secondary (9-10)', 'Senior Secondary (11-12)'],
    });
  };

  useEffect(() => {
    if (contextInst) {
      populateFromInstitution(contextInst);
      setLoading(false);
      fetchAuditLogs(contextInst.id);
      return;
    }

    fetch('/api/institution/data')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.institution) {
          populateFromInstitution(data.institution);
          fetchAuditLogs(data.institution.id);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [contextInst]);

  const fetchAuditLogs = async (institutionId: string) => {
    try {
      const res = await fetch(`/api/audit-logs?institutionId=${institutionId}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        setAuditLogs(data.logs);
      }
    } catch {}
  };
  useEffect(() => {
    let cancelled = false;
    if (!isR2Key(logoKey)) {
      setLogoPreview(null);
      return;
    }
    getDownloadUrl(logoKey)
      .then((url) => { if (!cancelled) setLogoPreview(url); })
      .catch(() => { if (!cancelled) setLogoPreview(null); });
    return () => { cancelled = true; };
  }, [logoKey]);

  const handleLogoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toastError('Please choose a PNG, JPG or WebP image.');
      return;
    }
    setLogoUploading(true);
    setLogoProgress(0);
    try {
      const result = await uploadToR2(file, 'logos', setLogoProgress);
      setLogoKey(result.key);
      success('Logo uploaded. Click Save Changes to apply it.');
    } catch (err) {
      if (err instanceof StorageError && err.code === 'NOT_CONFIGURED') {
        toastError('File storage is not set up in this environment yet.');
      } else {
        toastError(err instanceof Error ? err.message : 'Logo upload failed.');
      }
    } finally {
      setLogoUploading(false);
    }
  };
  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inst?.id) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/institutions/${inst.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          app_display_name: formData.app_display_name,
          location: formData.location,
          city: formData.city,
          state: formData.state,
          contact_email: formData.contact_email,
          contact_phone: formData.contact_phone,
          affiliation: formData.affiliation,
          website: formData.website,
          address: formData.address,
          admin_name: formData.admin_name,
          admin_email: formData.admin_email,
          admin_phone: formData.admin_phone,
          admin_designation: formData.admin_designation,
          academic_levels: formData.academic_levels,
          ...(logoKey ? { logo_key: logoKey } : {}),
        }),
      });

      const data = await res.json();
      if (data.success) {
        invalidateClientNavCache('dashboard_');
        setSaved(true);
        success('Campus profile and administrator dossier updated successfully!');
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        if (data.institution) {
          populateFromInstitution(data.institution);
        }
        fetchAuditLogs(inst.id);
        setTimeout(() => setSaved(false), 2500);
      } else {
        toastError(data.error || 'Failed to update campus profile.');
      }
    } catch (err: any) {
      toastError(err.message || 'Error communicating with institutional service.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('All password fields are required.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPasswordSuccess('Administrator credentials updated securely. Temporary credentials cleared.');
        success('Password updated successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        fetchAuditLogs(inst?.id);
        setTimeout(() => setPasswordSuccess(null), 4000);
      } else {
        setPasswordError(data.error || 'Failed to update password.');
      }
    } catch (err: any) {
      setPasswordError(err.message || 'Error communicating with security service.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const studentCount = inst?.student_count ?? 0;
  const maxStudents = inst?.max_student_capacity ?? 1000;
  const staffCount = inst?.staff_count ?? 0;
  const maxStaff = inst?.max_staff_capacity ?? 60;

  const studentPct = maxStudents > 0 ? Math.min(Math.round((studentCount / maxStudents) * 100), 100) : 0;
  const staffPct = maxStaff > 0 ? Math.min(Math.round((staffCount / maxStaff) * 100), 100) : 0;

  const formatCreationDate = (dateString?: string) => {
    if (!dateString) return 'Active';
    try {
      return new Date(dateString).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Active';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-16">
      {/* 1. Header Showcase Banner */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            {/* Campus Avatar / Seal */}
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-white font-semibold text-xl sm:text-2xl flex items-center justify-center shrink-0 shadow-md ring-4 ring-sky-50">
              {formData.name
                ? formData.name
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
                : 'ED'}
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight truncate">
                  {formData.name || 'Educational Institution'}
                </h1>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Campus
                </span>
              </div>

              {/* Secondary Details Row */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                {/* Domain + Copy */}
                <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60">
                  <span>{inst?.domain || `${inst?.slug || 'campus'}.alphaeduhub.in`}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(inst?.domain || `${inst?.slug || 'campus'}.alphaeduhub.in`, 'domain')}
                    className="hover:text-[#185adb] cursor-pointer transition-colors"
                    title="Copy domain"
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
                  <span className="px-2 py-0.5 bg-sky-50 border border-sky-200/80 text-[#185adb] rounded-md font-semibold text-[11px]">
                    {inst?.plan_id ? (inst.plan_id.charAt(0).toUpperCase() + inst.plan_id.slice(1)) : 'Standard'}
                  </span>
                </div>

                <span className="text-slate-300">|</span>

                {/* Onboarded Date */}
                <span className="text-slate-500">
                  Established: <strong className="font-semibold text-slate-700">{formatCreationDate(inst?.created_at)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Header Action Button */}
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              onClick={() => handleSaveProfile()}
              disabled={saving}
              className="px-4 py-2.5 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : saved ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : saved ? 'Saved Successfully' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top 3 Dossier Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Campus Identity */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900">Campus Identity</h3>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5" /> Affiliation
                </span>
                <span className="font-semibold text-slate-800 text-right">
                  {formData.affiliation || 'CBSE'}
                </span>
              </div>

              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> Location
                </span>
                <span className="font-semibold text-slate-800 text-right max-w-[160px] truncate" title={formData.location}>
                  {formData.location || (formData.city ? `${formData.city}, ${formData.state || ''}` : 'Not Provided')}
                </span>
              </div>

              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" /> Website
                </span>
                <span className="font-semibold text-[#185adb] text-right max-w-[160px] truncate">
                  {formData.website || (inst?.domain ? `https://${inst.domain}` : 'Not Provided')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Primary Administrator */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900">Primary Administrator</h3>
              </div>

              <span className="text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-[#185adb] px-2 py-0.5 rounded-full border border-sky-200/60">
                Institutional Admin
              </span>
            </div>

            <div className="mt-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                {formData.admin_name
                  ? formData.admin_name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
                  : 'AD'}
              </div>

              <div className="space-y-1.5 text-xs min-w-0 flex-1">
                <div className="font-bold text-slate-900 truncate">
                  {formData.admin_name || 'Campus Administrator'}
                </div>
                <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                  <Mail className="w-3 h-3 text-slate-400" />
                  <span>{formData.admin_email || formData.contact_email || 'admin@school.in'}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                  <Phone className="w-3 h-3 text-slate-400" />
                  <span>{formData.admin_phone || formData.contact_phone || 'Not Provided'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Live Capacity Ledger */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <HardDrive className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900">Capacity Ledger</h3>
              </div>

              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Operational
              </span>
            </div>

            <div className="mt-3.5 space-y-3 text-xs">
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-slate-500 font-medium">Students Enrolled</span>
                  <span className="font-mono font-bold text-slate-800">{studentCount} / {maxStudents} ({studentPct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#185adb] h-1.5 rounded-full" style={{ width: `${studentPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-slate-500 font-medium">Faculty &amp; Staff</span>
                  <span className="font-mono font-bold text-slate-800">{staffCount} / {maxStaff} ({staffPct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-sky-500 h-1.5 rounded-full" style={{ width: `${staffPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="border-b border-slate-200/90">
        <nav className="flex space-x-2 sm:space-x-4">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              activeTab === 'profile'
                ? 'text-[#185adb]'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <School className="w-3.5 h-3.5" />
            <span>Campus Profile &amp; Information</span>
            {activeTab === 'profile' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#185adb] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('capacity')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              activeTab === 'capacity'
                ? 'text-[#185adb]'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Capacity &amp; Storage</span>
            {activeTab === 'capacity' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#185adb] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              activeTab === 'security'
                ? 'text-[#185adb]'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Security &amp; Credentials</span>
            {activeTab === 'security' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#185adb] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              activeTab === 'audit'
                ? 'text-[#185adb]'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Campus Audit Trail</span>
            {activeTab === 'audit' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#185adb] rounded-full" />
            )}
          </button>
        </nav>
      </div>

      {/* TAB 1: Campus Profile & Information (Full Live Edit Mode) */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-6 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 1: Institutional Legal Information */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <School className="w-4 h-4 text-[#185adb]" />
                <h3 className="font-bold text-sm text-slate-900">Institutional Identity</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Campus Logo</label>
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                      {logoPreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={logoPreview} alt="Campus logo" className="w-full h-full object-cover" />
                      ) : (
                        <School className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleLogoSelect}
                      />
                      <button
                        type="button"
                        disabled={logoUploading}
                        onClick={() => logoInputRef.current?.click()}
                        className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-semibold transition-all flex items-center gap-2 cursor-pointer"
                      >
                        {logoUploading ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{logoUploading ? `Uploading ${logoProgress}%` : 'Upload Logo'}</span>
                      </button>
                      <p className="text-[11px] text-slate-400">PNG, JPG or WebP, up to 10 MB. Click Save to apply.</p>
                    </div>
                  </div>
                </div>                  
                  <label className="block font-semibold text-slate-700 mb-1">
                    Institution Legal Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Delhi Public School"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Student &amp; Teacher App Name
                  </label>
                  <input
                    type="text"
                    value={formData.app_display_name}
                    onChange={(e) => setFormData({ ...formData, app_display_name: e.target.value })}
                    placeholder={formData.name || 'e.g. Delhi Public Academy'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Displayed in the Student and Teacher apps (defaults to legal name if blank).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Affiliation / Board
                    </label>
                    <input
                      type="text"
                      value={formData.affiliation}
                      onChange={(e) => setFormData({ ...formData, affiliation: e.target.value })}
                      placeholder="e.g. CBSE, ICSE, IB"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Official Website
                    </label>
                    <input
                      type="url"
                      value={formData.website}
                      onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                      placeholder="https://myschool.edu.in"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tenant Subdomain (Managed)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={inst?.domain || `${inst?.slug || 'campus'}.alphaeduhub.in`}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200/90 rounded-xl text-slate-500 font-mono cursor-not-allowed"
                  />
                  <p className="text-[10.5px] text-slate-400 mt-1">Managed edge DNS routing for your school portal</p>
                </div>
              </div>
            </div>

            {/* Card 2: Campus Physical Location */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <MapPin className="w-4 h-4 text-sky-600" />
                <h3 className="font-bold text-sm text-slate-900">Campus Physical Location</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Campus Address / Street
                  </label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Plot 12, Institutional Area, Knowledge Park"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      City
                    </label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="e.g. Gurugram"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      State / Province
                    </label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      placeholder="e.g. Haryana"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Location Description / Landmark
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="e.g. Sector 45 Campus, Near Metro Station"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Card 3: Primary Institutional Administrator */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <User className="w-4 h-4 text-[#185adb]" />
                <h3 className="font-bold text-sm text-slate-900">Administrator Contact Dossier</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Administrator Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.admin_name}
                      onChange={(e) => setFormData({ ...formData, admin_name: e.target.value })}
                      placeholder="e.g. Rajesh Gupta"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Administrative Designation
                    </label>
                    <input
                      type="text"
                      value={formData.admin_designation}
                      onChange={(e) => setFormData({ ...formData, admin_designation: e.target.value })}
                      placeholder="e.g. Principal / Director"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Administrator Official Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.admin_email}
                      onChange={(e) => setFormData({ ...formData, admin_email: e.target.value, contact_email: e.target.value })}
                      placeholder="admin@school.in"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Administrator Direct Mobile Phone
                    </label>
                    <input
                      type="tel"
                      value={formData.admin_phone}
                      onChange={(e) => setFormData({ ...formData, admin_phone: e.target.value, contact_phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Academic Offerings & Scope */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-bold text-sm text-slate-900">Academic Scope &amp; Levels</h3>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <p className="text-slate-500 text-[11.5px]">
                    Select the educational wings operating under this institutional license:
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {[
                      'Primary (K-5)',
                      'Middle School (6-8)',
                      'Secondary (9-10)',
                      'Senior Secondary (11-12)',
                    ].map((level) => {
                      const isSelected = formData.academic_levels.includes(level);
                      return (
                        <button
                          type="button"
                          key={level}
                          onClick={() => {
                            const next = isSelected
                              ? formData.academic_levels.filter((l) => l !== level)
                              : [...formData.academic_levels, level];
                            setFormData({ ...formData, academic_levels: next });
                          }}
                          className={cn(
                            'p-3 rounded-xl border text-left font-semibold text-xs transition-all flex items-center justify-between cursor-pointer',
                            isSelected
                              ? 'bg-sky-50/70 border-sky-200 text-[#185adb] shadow-2xs'
                              : 'bg-slate-50/70 border-slate-200/80 text-slate-600 hover:bg-slate-100/70'
                          )}
                        >
                          <span>{level}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#185adb]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {saving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : saved ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Saving...' : saved ? 'Saved Successfully' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: Capacity & Cloud Storage */}
      {activeTab === 'capacity' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-semibold text-base text-slate-900">Campus Capacity &amp; Resource Allocation</h3>
              <p className="text-xs text-slate-500 mt-0.5">Real-time enrollment versus paid capacity and cloud asset usage.</p>
            </div>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              Operational
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Metric 1: Students */}
            <div className="p-5 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-sky-100 text-[#185adb] flex items-center justify-center">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">Enrolled Students</span>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {studentCount.toLocaleString()} / {maxStudents.toLocaleString()}
                </span>
              </div>

              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-sky-500 to-[#185adb] h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${studentPct}%` }}
                />
              </div>

              <div className="flex justify-between items-center text-[11px] text-slate-400 font-semibold">
                <span>Utilization Rate</span>
                <span className="text-slate-700 font-bold">{studentPct}%</span>
              </div>
            </div>

            {/* Metric 2: Staff */}
            <div className="p-5 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">Faculty &amp; Staff Members</span>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {staffCount.toLocaleString()} / {maxStaff.toLocaleString()}
                </span>
              </div>

              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-sky-500 to-blue-600 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${staffPct}%` }}
                />
              </div>

              <div className="flex justify-between items-center text-[11px] text-slate-400 font-semibold">
                <span>Staff Ratio</span>
                <span className="text-slate-700 font-bold">{staffPct}%</span>
              </div>
            </div>
          </div>

          {/* Cloud Storage Allocation */}
          <div className="p-5 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <HardDrive className="w-4 h-4 text-[#185adb]" />
                <span>Cloud Storage Usage</span>
              </div>
              <span className="text-xs font-bold text-slate-700 font-mono">
                Total Used: 0 GB / {inst?.plan_id === 'enterprise' ? '500' : '100'} GB (0%)
              </span>
            </div>

            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden flex" />

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 pt-1 font-medium">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#185adb]"></span>
                <span>Homework <strong className="font-semibold text-slate-800">0 GB</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                <span>Student Photos <strong className="font-semibold text-slate-800">0 GB</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>Circulars &amp; Notices <strong className="font-semibold text-slate-800">0 GB</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                <span>Other <strong className="font-semibold text-slate-800">0 GB</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Security & Credentials */}
      {activeTab === 'security' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 max-w-2xl animate-in fade-in duration-200">
          <div className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-base text-slate-900">Administrator Credentials &amp; Security</h3>
                <p className="text-xs text-slate-500">Update the primary institutional administrator password</p>
              </div>
            </div>
          </div>

          {passwordError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start gap-2.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Current Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password or temporary onboarding key"
                  className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confirm New Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-5 py-2.5 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
              >
                {isUpdatingPassword ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating Security Credentials...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Save New Password</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: Campus Audit Trail */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-semibold text-base text-slate-900">Campus Security &amp; Activity Log</h3>
              <p className="text-xs text-slate-500 mt-0.5">Immutable governance trail of administrative updates and security events.</p>
            </div>
            <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
              {auditLogs.length} Events Logged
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
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-slate-400">
                      <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold text-slate-700 text-xs">No audit events recorded yet</p>
                      <p className="text-[11px] text-slate-400 mt-1">Actions performed by campus leadership will be tracked here.</p>
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 font-bold text-slate-900">{(log.action || '').replace(/_/g, ' ')}</td>
                      <td className="py-3 text-slate-600 max-w-md">{log.details}</td>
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
    </div>
  );
}
