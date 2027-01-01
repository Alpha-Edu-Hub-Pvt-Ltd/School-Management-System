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
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { normalizeCampusTag, resolveCampusNickname } from '@/lib/campus-login-id';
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
    nickname: '',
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

  const [auditFilter, setAuditFilter] = useState<'all' | 'rfid'>('all');
  const [rfidLogs, setRfidLogs] = useState<{ punches: any[]; auditEvents: any[] }>({ punches: [], auditEvents: [] });
  const [rfidLogsLoading, setRfidLogsLoading] = useState(false);

  const loadRfidLogs = async () => {
    try {
      setRfidLogsLoading(true);
      const res = await fetch('/api/institution/rfid/logs');
      const json = await res.json();
      if (json.success) {
        setRfidLogs({
          punches: json.punches || [],
          auditEvents: json.auditEvents || [],
        });
      }
    } catch {
      // keep existing
    } finally {
      setRfidLogsLoading(false);
    }
  };

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [storageUsage, setStorageUsage] = useState<{
    usedFormatted: string;
    quotaGb: number;
    utilizationPct: number;
    fileCount: number;
  } | null>(null);

  const fetchStorageUsage = async () => {
    try {
      const res = await fetch('/api/institution/storage');
      const json = await res.json();
      if (json.success && json.storage) {
        setStorageUsage(json.storage);
      }
    } catch {
      // keep existing
    }
  };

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
      nickname: targetInst.nickname || '',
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
      void fetchStorageUsage();
      return;
    }

    fetch('/api/institution/data')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.institution) {
          populateFromInstitution(data.institution);
          fetchAuditLogs(data.institution.id);
          void fetchStorageUsage();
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
          nickname: formData.nickname,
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
    <div className="space-y-5 animate-in fade-in duration-200">
      <FloatingActionDock>
        <button
          type="button"
          onClick={() => handleSaveProfile()}
          disabled={saving}
          className="px-3.5 py-1.5 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {saving ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : saved ? (
            <Check className="w-3.5 h-3.5" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>{saving ? 'Saving...' : saved ? 'Saved' : 'Save Changes'}</span>
        </button>
      </FloatingActionDock>

      {/* 1. Compact Header Showcase */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#185adb] text-white font-bold text-base flex items-center justify-center shrink-0">
              {formData.name
                ? formData.name
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
                : 'ED'}
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  {formData.name || 'Educational Institution'}
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Active
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/70">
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

                <span className="text-slate-300">·</span>
                <span className="px-2 py-0.5 bg-sky-50 border border-sky-200/70 text-[#185adb] rounded-md font-semibold">
                  {inst?.plan_id ? (inst.plan_id.charAt(0).toUpperCase() + inst.plan_id.slice(1)) : 'Standard'}
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  Joined <strong className="font-semibold text-slate-700">{formatCreationDate(inst?.created_at)}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Top 3 Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
            <div className="w-6 h-6 rounded-md bg-sky-50 text-[#185adb] flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-semibold text-xs text-slate-900">Campus Identity</h3>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                <GraduationCap className="w-3.5 h-3.5" /> Board
              </span>
              <span className="font-semibold text-slate-800 truncate">
                {formData.affiliation || '—'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                <MapPin className="w-3.5 h-3.5" /> City
              </span>
              <span className="font-semibold text-slate-800 truncate">
                {formData.city ? `${formData.city}${formData.state ? `, ${formData.state}` : ''}` : formData.location || '—'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                <Globe className="w-3.5 h-3.5" /> Website
              </span>
              <span className="font-semibold text-[#185adb] truncate">
                {formData.website || (inst?.domain ? `https://${inst.domain}` : '—')}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-semibold text-xs text-slate-900">Primary Administrator</h3>
            </div>
            <span className="text-[10px] font-semibold bg-sky-50 text-[#185adb] px-2 py-0.5 rounded-full whitespace-nowrap">
              Admin
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#185adb] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {formData.admin_name
                ? formData.admin_name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
                : 'AD'}
            </div>
            <div className="space-y-1 text-xs min-w-0 flex-1">
              <div className="font-semibold text-slate-900 truncate">
                {formData.admin_name || 'Campus Administrator'}
              </div>
              <div className="text-[11px] text-slate-500 truncate flex items-center gap-1.5">
                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{formData.admin_email || formData.contact_email || '—'}</span>
              </div>
              <div className="text-[11px] text-slate-500 truncate flex items-center gap-1.5">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{formData.admin_phone || formData.contact_phone || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <HardDrive className="w-3.5 h-3.5" />
              </div>
              <h3 className="font-semibold text-xs text-slate-900">Capacity Ledger</h3>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
              Operational
            </span>
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            <div>
              <div className="flex justify-between items-center text-[11px] mb-1">
                <span className="text-slate-500">Students</span>
                <span className="font-mono font-semibold text-slate-800">{studentCount} / {maxStudents} ({studentPct}%)</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-[#185adb] h-1.5 rounded-full" style={{ width: `${studentPct}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center text-[11px] mb-1">
                <span className="text-slate-500">Faculty &amp; Staff</span>
                <span className="font-mono font-semibold text-slate-800">{staffCount} / {maxStaff} ({staffPct}%)</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div className="bg-sky-500 h-1.5 rounded-full" style={{ width: `${staffPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="border-b border-slate-200/80">
        <nav className="flex flex-wrap gap-2">
          {[
            { id: 'profile', label: 'Campus Profile', icon: School },
            { id: 'capacity', label: 'Capacity & Storage', icon: HardDrive },
            { id: 'security', label: 'Security', icon: KeyRound },
            { id: 'audit', label: 'Audit Trail', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  'pb-2.5 pt-1 px-3 text-xs font-semibold transition-all relative cursor-pointer flex items-center gap-1.5',
                  isActive ? 'text-[#185adb]' : 'text-slate-500 hover:text-slate-800'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#185adb] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: Campus Profile */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="space-y-5 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Institutional Identity */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <School className="w-4 h-4 text-[#185adb]" />
                <h3 className="font-semibold text-sm text-slate-900">Institutional Identity</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                    {logoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logoPreview} alt="Campus logo" className="w-full h-full object-cover" />
                    ) : (
                      <School className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div>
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
                      className="h-8 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      {logoUploading ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{logoUploading ? `Uploading ${logoProgress}%` : 'Upload Logo'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Institution Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Institution name"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    School Login Nickname
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={formData.nickname}
                      onChange={(e) => setFormData({ ...formData, nickname: normalizeCampusTag(e.target.value) })}
                      placeholder={resolveCampusNickname({ name: formData.name })}
                      className="flex-1 h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-xs placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                    <span className="px-2.5 h-9 inline-flex items-center rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-600 shrink-0">
                      26101@{resolveCampusNickname({ nickname: formData.nickname, name: formData.name })}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mobile App Display Name
                  </label>
                  <input
                    type="text"
                    value={formData.app_display_name}
                    onChange={(e) => setFormData({ ...formData, app_display_name: e.target.value })}
                    placeholder="App display name"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Board / Affiliation
                    </label>
                    <input
                      type="text"
                      value={formData.affiliation}
                      onChange={(e) => setFormData({ ...formData, affiliation: e.target.value })}
                      placeholder="Board / Affiliation"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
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
                      placeholder="https://school.edu.in"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Portal Subdomain
                  </label>
                  <input
                    type="text"
                    disabled
                    value={inst?.domain || `${inst?.slug || 'campus'}.alphaeduhub.in`}
                    className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 font-mono cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            {/* Campus Location */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <MapPin className="w-4 h-4 text-sky-600" />
                <h3 className="font-semibold text-sm text-slate-900">Campus Location</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Street address"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="City"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">State / Province</label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      placeholder="State"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Landmark
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="Area or landmark"
                    className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Administrator Contact */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <User className="w-4 h-4 text-[#185adb]" />
                <h3 className="font-semibold text-sm text-slate-900">Administrator Contact</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.admin_name}
                      onChange={(e) => setFormData({ ...formData, admin_name: e.target.value })}
                      placeholder="Full name"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                    <input
                      type="text"
                      value={formData.admin_designation}
                      onChange={(e) => setFormData({ ...formData, admin_designation: e.target.value })}
                      placeholder="Designation"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Official Email <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.admin_email}
                      onChange={(e) => setFormData({ ...formData, admin_email: e.target.value, contact_email: e.target.value })}
                      placeholder="Email address"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Mobile Phone</label>
                    <input
                      type="tel"
                      value={formData.admin_phone}
                      onChange={(e) => setFormData({ ...formData, admin_phone: e.target.value, contact_phone: e.target.value })}
                      placeholder="Phone number"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb] focus:ring-2 focus:ring-[#185adb]/15 transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Academic Scope */}
            <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-semibold text-sm text-slate-900">Academic Scope</h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-4 text-xs">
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
                          'h-10 px-3 rounded-lg border text-left font-semibold text-xs transition-all flex items-center justify-between cursor-pointer',
                          isSelected
                            ? 'bg-sky-50 border-sky-200 text-[#185adb]'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        )}
                      >
                        <span>{level}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#185adb]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : saved ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Saving...' : saved ? 'Saved' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: Capacity & Storage */}
      {activeTab === 'capacity' && (
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-semibold text-sm text-slate-900">Capacity &amp; Resource Allocation</h3>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              Operational
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-100 text-[#185adb] flex items-center justify-center">
                    <GraduationCap className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-800">Enrolled Students</span>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {studentCount.toLocaleString()} / {maxStudents.toLocaleString()}
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div className="bg-[#185adb] h-2 rounded-full transition-all" style={{ width: `${studentPct}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Utilization</span>
                <span className="font-semibold text-slate-800">{studentPct}%</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-800">Faculty &amp; Staff</span>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {staffCount.toLocaleString()} / {maxStaff.toLocaleString()}
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div className="bg-sky-500 h-2 rounded-full transition-all" style={{ width: `${staffPct}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Utilization</span>
                <span className="font-semibold text-slate-800">{staffPct}%</span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <HardDrive className="w-4 h-4 text-[#185adb]" />
                <span>Cloud Storage</span>
              </div>
              <span className="text-xs font-semibold text-slate-700 font-mono">
                {storageUsage ? storageUsage.usedFormatted : '0 MB'} /{' '}
                {storageUsage?.quotaGb ??
                  (Number(inst?.metadata?.max_storage_gb) > 0
                    ? Math.round(Number(inst.metadata.max_storage_gb))
                    : 100)}{' '}
                GB
              </span>
            </div>
            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-[#185adb] h-2 rounded-full transition-all"
                style={{ width: `${storageUsage?.utilizationPct ?? 0}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>{storageUsage ? `${storageUsage.fileCount.toLocaleString()} stored file(s)` : 'Calculating storage...'}</span>
              <span className="font-semibold text-slate-800">{storageUsage?.utilizationPct ?? 0}%</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Security & Credentials */}
      {activeTab === 'security' && (
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4 max-w-xl animate-in fade-in duration-150">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
            <KeyRound className="w-4 h-4 text-[#185adb]" />
            <h3 className="font-semibold text-sm text-slate-900">Change Password</h3>
          </div>

          {passwordError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Current Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full h-9 px-3 pr-9 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrentPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full h-9 px-3 pr-9 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full h-9 px-3 pr-9 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="h-9 px-4 bg-[#185adb] hover:bg-[#1344a8] text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isUpdatingPassword ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: Audit Trail */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4 animate-in fade-in duration-150">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <h3 className="font-semibold text-sm text-slate-900">Campus Activity Log</h3>
              <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setAuditFilter('all')}
                  className={cn(
                    'px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors',
                    auditFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  All Logs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuditFilter('rfid');
                    loadRfidLogs();
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors',
                    auditFilter === 'rfid' ? 'bg-white text-[#185adb] shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  RFID / NFC Logs
                </button>
              </div>
            </div>
            <span className="text-[11px] font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
              {auditFilter === 'rfid'
                ? `${rfidLogs.punches.length + rfidLogs.auditEvents.length} RFID Events`
                : `${auditLogs.length} Events`}
            </span>
          </div>

          {auditFilter === 'rfid' ? (
            rfidLogsLoading ? (
              <div className="py-10 text-center text-slate-400 text-xs">Loading RFID / NFC logs...</div>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                        <th className="pb-2.5">Timestamp</th>
                        <th className="pb-2.5">Card UID</th>
                        <th className="pb-2.5">Holder</th>
                        <th className="pb-2.5">Source</th>
                        <th className="pb-2.5">Location</th>
                        <th className="pb-2.5">Direction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rfidLogs.punches.length === 0 && rfidLogs.auditEvents.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                            No RFID / NFC logs recorded yet.
                          </td>
                        </tr>
                      ) : (
                        <>
                          {rfidLogs.punches.map((p: any) => (
                            <tr key={p.id} className="hover:bg-slate-50/60">
                              <td className="py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {new Date(p.punched_at).toLocaleDateString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-2 font-mono font-semibold text-slate-800">{p.card_uid}</td>
                              <td className="py-2 text-slate-900 font-medium">
                                {p.holder_name || '—'}{' '}
                                <span className="text-[11px] font-mono text-slate-400">({p.holder_code || p.holder_type})</span>
                              </td>
                              <td className="py-2">
                                <span className="px-2 py-0.5 rounded bg-sky-50 text-[#185adb] text-[10px] font-semibold">
                                  {p.source}
                                </span>
                              </td>
                              <td className="py-2 text-slate-600">{p.location || '—'}</td>
                              <td className="py-2">
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                  {p.direction}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {rfidLogs.auditEvents.map((ev: any) => (
                            <tr key={ev.id} className="hover:bg-slate-50/60">
                              <td className="py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {new Date(ev.created_at).toLocaleDateString('en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-2 font-mono text-[11px] text-slate-500">AUDIT</td>
                              <td className="py-2 font-medium text-slate-900">{(ev.action || '').replace(/_/g, ' ')}</td>
                              <td className="py-2 text-slate-600" colSpan={3}>{ev.details}</td>
                            </tr>
                          ))}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                  <th className="pb-2.5">Timestamp</th>
                  <th className="pb-2.5">Action</th>
                  <th className="pb-2.5">Details</th>
                  <th className="pb-2.5">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400 text-xs">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 font-semibold text-slate-900">{(log.action || '').replace(/_/g, ' ')}</td>
                      <td className="py-2.5 text-slate-600 max-w-md">{log.details}</td>
                      <td className="py-2.5">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase',
                            log.severity === 'warning'
                              ? 'bg-amber-50 text-amber-700'
                              : log.severity === 'success'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-700'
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
          )}
        </div>
      )}
    </div>
  );
}
