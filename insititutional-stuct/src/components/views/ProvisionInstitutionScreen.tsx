'use client';

import React, { useState } from 'react';
import {
  Building2,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  Server,
  Lock,
  Mail,
  Phone,
  MapPin,
  Globe,
  Users,
  CheckCircle2,
  Loader2,
  KeyRound,
  RefreshCw,
  Layers,
  GraduationCap
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface ProvisionInstitutionScreenProps {
  onBack: () => void;
  onSuccess: () => void;
  plans?: any[];
  initialData?: {
    name?: string;
    contactEmail?: string;
    contactPhone?: string;
    city?: string;
    state?: string;
    studentCapacity?: number;
    notes?: string;
  };
}

const INDIAN_STATES = [
  'Punjab', 'Delhi', 'Maharashtra', 'Karnataka', 'Tamil Nadu', 
  'Uttar Pradesh', 'Haryana', 'Gujarat', 'Rajasthan', 'West Bengal',
  'Telangana', 'Kerala', 'Madhya Pradesh', 'Bihar', 'Odisha', 'Andhra Pradesh',
  'Assam', 'Uttarakhand', 'Himachal Pradesh', 'Jammu & Kashmir', 'Goa', 'Chandigarh'
];

export const ProvisionInstitutionScreen: React.FC<ProvisionInstitutionScreenProps> = ({
  onBack,
  onSuccess,
  plans = [],
  initialData,
}) => {
  const { success, error: toastError } = useToast();

  const [name, setName] = useState(initialData?.name || '');
  const [slug, setSlug] = useState(() =>
    initialData?.name
      ? initialData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
      : ''
  );
  const [state, setState] = useState(initialData?.state || 'Punjab');
  const [city, setCity] = useState(initialData?.city || 'Amritsar');
  const [institutionType, setInstitutionType] = useState('K-12 School');
  const [adminName, setAdminName] = useState('Dr. Administrator');
  const [contactEmail, setContactEmail] = useState(initialData?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(initialData?.contactPhone || '+91 98765 43210');
  const [website, setWebsite] = useState('');
  const [planId, setPlanId] = useState('professional');
  const [studentCapacity, setStudentCapacity] = useState(
    initialData?.studentCapacity ? String(initialData.studentCapacity) : '1200'
  );
  const [staffCapacity, setStaffCapacity] = useState('90');
  const [status, setStatus] = useState('active');

  // Generated temporary password for immediate provisioning
  const [generatedPassword, setGeneratedPassword] = useState(() => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
    return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  });

  const [loading, setLoading] = useState(false);

  const handleNameChange = (val: string) => {
    setName(val);
    const autoSlug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
    setSlug(autoSlug);
  };

  const handleRegeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
    const pwd = Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setGeneratedPassword(pwd);
  };

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toastError('Please provide an official institution name');
      return;
    }
    if (!contactEmail.trim()) {
      toastError('Please provide an administrator contact email');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/institutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim() || undefined,
          domain: `${slug.trim() || 'campus'}.alphaeduhub.in`,
          location: `${city || 'City'}, ${state}`,
          city: city || 'City',
          state,
          contact_email: contactEmail.toLowerCase().trim(),
          contact_phone: contactPhone.trim(),
          plan_id: planId,
          max_student_capacity: parseInt(studentCapacity, 10) || 1200,
          max_staff_capacity: parseInt(staffCapacity, 10) || 90,
          status,
          notes: JSON.stringify({
            admin_name: adminName,
            institution_type: institutionType,
            website,
            temporary_password: generatedPassword,
            provisioned_by: 'Super Admin Operations Console',
            provisioned_at: new Date().toISOString(),
          }),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to provision tenant');
      }

      const newInstId = data.institution?.id;
      if (newInstId && typeof document !== 'undefined') {
        document.cookie = `alpha_active_institution_id=${newInstId}; path=/; max-age=2592000; SameSite=Lax`;
      }
      success(`Tenant workspace "${name}" successfully provisioned and isolated!`);
      if (newInstId) {
        window.location.href = `/institution?institutionId=${newInstId}`;
      } else {
        onSuccess();
      }
    } catch (err: any) {
      console.error(err);
      toastError(err.message || 'Error provisioning institution');
    } finally {
      setLoading(false);
    }
  };

  const reservedDomain = `${slug || 'campus'}.alphaeduhub.in`;

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* ── TOP HEADER / BREADCRUMB ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-indigo-600 transition-colors mb-2 cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to Onboarding Queue</span>
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shadow-2xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Provision New Institutional Tenant
              </h1>
              <p className="text-xs text-slate-500">
                Full-screen provisioning studio: establish cryptographic tenant boundary, domain routing &amp; initial quotas
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleProvisionSubmit}
            disabled={loading}
            className="px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Provisioning Tenant...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Provision Institution Now</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── 2-COLUMN PROVISIONING STUDIO WORKSPACE ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ── LEFT COLUMN: MAIN CONFIGURATION (7 COLS) ── */}
        <form onSubmit={handleProvisionSubmit} className="lg:col-span-8 space-y-6">
          {/* Card 1: Institution Identity */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  1. Institution Identity &amp; Classification
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">Step 1 of 3</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Official Institution Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Modern High School"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-900 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Educational Classification
                </label>
                <select
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium cursor-pointer"
                >
                  <option value="K-12 School">K-12 School (CBSE / ICSE / State)</option>
                  <option value="College / University">College / University / Higher Ed</option>
                  <option value="Academy / Institute">Academy / Coaching / Vocational</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Dedicated Subdomain Slug
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="apex-academy"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-l-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-900 font-mono font-semibold"
                  />
                  <span className="px-3 py-2.5 text-xs bg-slate-100 border border-l-0 border-slate-200 rounded-r-xl text-slate-500 font-mono select-none">
                    .alphaeduhub.in
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  State / Region <span className="text-rose-500">*</span>
                </label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium cursor-pointer"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  City / District <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Amritsar"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Official Website (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://apexacademy.edu.in"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Administrator Account Setup */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  2. Primary Administrator Account
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">Step 2 of 3</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Admin Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Ananya Sharma"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Administrator Work Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="admin@institution.edu.in"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Contact Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Initial Account Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium cursor-pointer"
                >
                  <option value="active">Active (Provision &amp; Launch Instantly)</option>
                  <option value="pending">Pending Onboarding Review</option>
                </select>
              </div>
            </div>
          </div>

          {/* Card 3: Capacity Quotas & Plan */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  3. Quota Limits &amp; Infrastructure Shard
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">Step 3 of 3</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Subscription Tier
                </label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium cursor-pointer"
                >
                  <option value="starter">Starter (₹4,999/mo)</option>
                  <option value="professional">Professional (₹14,999/mo)</option>
                  <option value="enterprise">Enterprise Multi-Campus (₹34,999/mo)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Max Student Limit
                </label>
                <input
                  type="number"
                  min="50"
                  max="50000"
                  value={studentCapacity}
                  onChange={(e) => setStudentCapacity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Max Faculty / Staff Limit
                </label>
                <input
                  type="number"
                  min="5"
                  max="5000"
                  value={staffCapacity}
                  onChange={(e) => setStaffCapacity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800 font-medium"
                />
              </div>
            </div>
          </div>
        </form>

        {/* ── RIGHT COLUMN: LIVE WORKSPACE PREVIEW & CREDENTIALS (4 COLS) ── */}
        <div className="lg:col-span-4 space-y-5">
          {/* Workspace Preview Card */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg space-y-4 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono tracking-wider uppercase text-indigo-300 bg-indigo-900/60 px-2.5 py-0.5 rounded-full border border-indigo-500/30">
                Tenant Preview
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ready to Provision
              </span>
            </div>

            <div>
              <h4 className="text-lg font-bold text-white tracking-tight line-clamp-1">
                {name || 'New Institution Workspace'}
              </h4>
              <p className="text-xs text-indigo-200/80 mt-0.5 font-mono">
                {reservedDomain}
              </p>
            </div>

            <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Classification:</span>
                <span className="font-semibold text-slate-200">{institutionType}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Region:</span>
                <span className="font-semibold text-slate-200">{city}, {state}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Student Capacity:</span>
                <span className="font-semibold text-emerald-300">~{studentCapacity} Students</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Staff Limit:</span>
                <span className="font-semibold text-indigo-300">{staffCapacity} Faculty</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Cryptographic Row-Level Security (RLS) Isolation Enforced</span>
            </div>
          </div>

          {/* Credentials Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-500" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Admin Credentials Preview
                </h4>
              </div>
              <button
                type="button"
                onClick={handleRegeneratePassword}
                title="Generate new password"
                className="p-1 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 space-y-2 font-mono text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block font-sans">Login Username</span>
                <span className="font-bold text-slate-800 break-all">
                  {contactEmail || 'admin@institution.edu.in'}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-sans">Temporary Password</span>
                <span className="font-bold text-indigo-600 tracking-wider">
                  {generatedPassword}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              When provisioned, these credentials and the institutional admin dashboard URL will be immediately recorded and sent to the campus leader.
            </p>
          </div>

          {/* Submit Action Block */}
          <div className="p-5 bg-indigo-50/70 rounded-2xl border border-indigo-100 space-y-3">
            <button
              type="button"
              onClick={handleProvisionSubmit}
              disabled={loading}
              className="w-full py-3 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Provisioning Workspace...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Execute Tenant Provisioning</span>
                </>
              )}
            </button>
            <p className="text-[11px] text-indigo-700/80 text-center">
              Provisions dedicated tenant workspace within &lt; 2 seconds
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
