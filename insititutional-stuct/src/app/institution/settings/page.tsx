'use client';

import React, { useState, useEffect } from 'react';
import { Save, School, Shield, Check, RefreshCw } from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

export default function InstitutionSettingsModule() {
  const [inst, setInst] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    contact_email: '',
    contact_phone: '',
    location: '',
    city: '',
    address: '',
  });

  const { institution: contextInst } = useInstitution();
  const cacheKey = `dashboard_${contextInst?.id || 'default'}`;

  useEffect(() => {
    if (contextInst) {
      setInst(contextInst);
      setFormData({
        name: contextInst.name || '',
        contact_email: contextInst.contact_email || '',
        contact_phone: contextInst.contact_phone || '',
        location: contextInst.location || '',
        city: contextInst.city || '',
        address: (contextInst as any).address || '',
      });
      setLoading(false);
      return;
    }
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached?.institution) {
        setInst(cached.institution);
        setFormData({
          name: cached.institution.name || '',
          contact_email: cached.institution.contact_email || '',
          contact_phone: cached.institution.contact_phone || '',
          location: cached.institution.location || '',
          city: cached.institution.city || '',
          address: cached.institution.address || '',
        });
        setLoading(false);
        return;
      }
    }
    fetch('/api/institution/data')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.institution) {
          setInst(data.institution);
          setFormData({
            name: data.institution.name || '',
            contact_email: data.institution.contact_email || '',
            contact_phone: data.institution.contact_phone || '',
            location: data.institution.location || '',
            city: data.institution.city || '',
            address: data.institution.address || '',
          });
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [contextInst]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inst?.id) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/institutions/${inst.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          contact_email: formData.contact_email,
          contact_phone: formData.contact_phone,
          location: formData.location,
          city: formData.city,
        }),
      });
      const data = await res.json();
      if (data.success) {
        invalidateClientNavCache('dashboard_');
        setSaved(true);
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        setTimeout(() => setSaved(false), 2500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const studentCount = inst?.student_count ?? 1;
  const maxStudents = inst?.max_student_capacity ?? 1000;
  const staffCount = inst?.staff_count ?? 1;
  const maxStaff = inst?.max_staff_capacity ?? 80;

  const studentPct = Math.min(Math.round((studentCount / maxStudents) * 100), 100);
  const staffPct = Math.min(Math.round((staffCount / maxStaff) * 100), 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs text-slate-400 font-medium tracking-wide">
            {inst?.name || 'Institutional Portal'} • Configuration
          </span>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Institution Settings
          </h1>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Configure school profile, academic calendar, working hours, and notification preferences
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          {saving ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : saved ? (
            <Check className="w-4 h-4" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saving ? 'Saving...' : saved ? 'Saved Successfully' : 'Save Changes'}</span>
        </button>
      </div>

      {/* Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: General School Information */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <School className="w-5 h-5 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">Institutional Profile</h3>
          </div>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Institution Legal Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Affiliation / Board
                </label>
                <input
                  type="text"
                  defaultValue="CBSE / State Education Board"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Official Email Address
                </label>
                <input
                  type="email"
                  value={formData.contact_email}
                  onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Administrative Contact Phone
                </label>
                <input
                  type="text"
                  value={formData.contact_phone}
                  onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  State / Region
                </label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Campus Physical Address
              </label>
              <textarea
                rows={2}
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-slate-500">
              <span className="text-[11px]">Tenant Domain: <strong>{inst?.domain || (inst?.name ? `${inst.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.alphaeduhub.com` : 'portal.alphaeduhub.com')}</strong></span>
              <span className="text-[11px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
                Active Tenant Isolated
              </span>
            </div>
          </form>
        </div>

        {/* Right Column: Platform Quotas & Security */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <Shield className="w-5 h-5 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Platform Quotas & Plan</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 space-y-1">
                <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider block">
                  Subscription Tier
                </span>
                <p className="text-sm font-bold text-slate-900 capitalize">{inst?.plan_id || 'professional'} Plan</p>
                <p className="text-[11px] text-slate-500">₹{parseFloat(inst?.monthly_fee?.toString() || '14999').toLocaleString('en-IN')} / month • Next billing: 01 Dec 2026</p>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">Student Capacity Limit:</span>
                  <span className="font-bold text-slate-800">{studentCount} / {maxStudents.toLocaleString()}</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-indigo-600 h-full" style={{ width: `${studentPct}%` }} />
                </div>

                <div className="flex justify-between items-center text-[11px] pt-1">
                  <span className="text-slate-500">Staff Capacity Limit:</span>
                  <span className="font-bold text-slate-800">{staffCount} / {maxStaff.toLocaleString()}</span>
                </div>
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full" style={{ width: `${staffPct}%` }} />
                </div>
              </div>

              <p className="text-[10px] text-slate-400 pt-1">
                * Quota upgrades are managed through the Alpha Edu Hub Super Admin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
