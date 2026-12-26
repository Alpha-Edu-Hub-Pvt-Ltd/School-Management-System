'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Loader2, Trash2, Check, UserPlus, X } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

const STAGES = [
  'ENQUIRY',
  'COUNSELING',
  'DOCUMENT_VERIFICATION',
  'APPROVED',
  'ENROLLED',
  'WAITLISTED',
  'REJECTED',
];

const DOC_LABELS: Array<{ key: string; label: string }> = [
  { key: 'birth_certificate', label: 'Birth Cert' },
  { key: 'transfer_certificate', label: 'Transfer Cert' },
  { key: 'previous_marksheet', label: 'Marksheet' },
  { key: 'passport_photo', label: 'Photo' },
  { key: 'id_proof', label: 'ID Proof' },
];

export default function AdmissionsPipelinePage() {
  const { showToast } = useToast();
  const [leads, setLeads] = useState<any[]>([]);
  const [seatMatrix, setSeatMatrix] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [convertingLead, setConvertingLead] = useState<any | null>(null);
  const [convertClassId, setConvertClassId] = useState('');
  const [convertEmail, setConvertEmail] = useState('');

  const [form, setForm] = useState({
    applicant_name: '',
    dob: '',
    gender: 'Male',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    target_grade: '',
    preferred_section: '',
    source: 'Walk-In',
    priority: 'NORMAL',
    previous_school: '',
    follow_up_date: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/admissions', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setLeads(data.leads || []);
        setSeatMatrix(data.seatMatrix || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await fetch('/api/institution/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save enquiry');
      showToast(`Enquiry ${data.lead.enquiry_number} created.`, 'success');
      setShowModal(false);
      setForm({
        applicant_name: '',
        dob: '',
        gender: 'Male',
        parent_name: '',
        parent_phone: '',
        parent_email: '',
        target_grade: '',
        preferred_section: '',
        source: 'Walk-In',
        priority: 'NORMAL',
        previous_school: '',
        follow_up_date: '',
        notes: '',
      });
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to add enquiry', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateLead = async (id: string, patch: Record<string, any>) => {
    const res = await fetch('/api/institution/admissions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      loadData();
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingLead) return;
    try {
      setSaving(true);
      const res = await fetch('/api/institution/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'convert',
          lead_id: convertingLead.id,
          class_id: convertClassId || null,
          student_email: convertEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Enrollment failed');
      showToast(
        `Enrolled ${convertingLead.applicant_name} (ID: ${data.credentials.username})`,
        'success'
      );
      setConvertingLead(null);
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Failed to convert applicant', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/institution/admissions?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast('Enquiry deleted.', 'info');
      loadData();
    }
  };

  const filtered = leads.filter((l) => {
    if (stageFilter !== 'ALL' && l.stage !== stageFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.applicant_name.toLowerCase().includes(q) ||
      l.enquiry_number.toLowerCase().includes(q) ||
      l.parent_name.toLowerCase().includes(q) ||
      l.parent_phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', ...STAGES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                stageFilter === st
                  ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st === 'ALL' ? `All (${leads.length})` : st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search applicant or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5] w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 rounded-lg bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Enquiry</span>
          </button>
        </div>
      </div>

      {/* Pipeline Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#4f46e5]" />
            <span>Loading enquiries...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">No matching admission enquiries.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Enquiry</th>
                  <th className="py-2.5 px-4 font-semibold">Applicant &amp; Guardian</th>
                  <th className="py-2.5 px-4 font-semibold">Class</th>
                  <th className="py-2.5 px-4 font-semibold">Documents</th>
                  <th className="py-2.5 px-4 font-semibold">Stage</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((lead) => {
                  const docs = lead.documents || {};
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-700">
                        <div>{lead.enquiry_number}</div>
                        <div className="text-[10px] text-slate-400 font-sans">{lead.source}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{lead.applicant_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {lead.parent_name} · {lead.parent_phone}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{lead.target_grade}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {DOC_LABELS.map((d) => {
                            const checked = Boolean(docs[d.key]);
                            return (
                              <button
                                key={d.key}
                                type="button"
                                disabled={lead.stage === 'ENROLLED'}
                                onClick={() =>
                                  handleUpdateLead(lead.id, {
                                    documents: { ...docs, [d.key]: !checked },
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                                  checked
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-50 text-slate-400 border-slate-200'
                                }`}
                              >
                                {checked && <Check className="w-2.5 h-2.5" />}
                                <span>{d.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={lead.stage === 'ENROLLED'}
                          value={lead.stage}
                          onChange={(e) => handleUpdateLead(lead.id, { stage: e.target.value })}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 cursor-pointer disabled:bg-emerald-50 disabled:text-emerald-700"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {lead.stage !== 'ENROLLED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setConvertingLead(lead);
                              setConvertEmail(lead.parent_email || '');
                              const matchCls = seatMatrix.find(
                                (c) =>
                                  c.class_grade.toLowerCase() === String(lead.target_grade).toLowerCase()
                              );
                              setConvertClassId(matchCls?.id || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4f46e5] hover:bg-[#4338ca] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Enroll</span>
                          </button>
                        )}
                        {lead.stage !== 'ENROLLED' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(lead.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Enquiry Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">New Admission Enquiry</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Applicant Name *</label>
                  <input
                    required
                    type="text"
                    placeholder="Full name"
                    value={form.applicant_name}
                    onChange={(e) => setForm({ ...form, applicant_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Grade *</label>
                  <input
                    required
                    type="text"
                    placeholder="Class 9"
                    value={form.target_grade}
                    onChange={(e) => setForm({ ...form, target_grade: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent / Guardian *</label>
                  <input
                    required
                    type="text"
                    placeholder="Guardian name"
                    value={form.parent_name}
                    onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                  <input
                    required
                    type="tel"
                    placeholder="9876543210"
                    value={form.parent_phone}
                    onChange={(e) => setForm({ ...form, parent_phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="parent@gmail.com"
                    value={form.parent_email}
                    onChange={(e) => setForm({ ...form, parent_email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Source</label>
                  <select
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  >
                    <option value="Walk-In">Walk-In</option>
                    <option value="Website">Website</option>
                    <option value="Referral">Referral</option>
                    <option value="Campaign">Campaign</option>
                    <option value="Transfer">Transfer</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Follow-up Date</label>
                  <input
                    type="date"
                    value={form.follow_up_date}
                    onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#4f46e5] hover:bg-[#4338ca] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Create Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 1-Click Enroll Modal */}
      {convertingLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Enroll {convertingLead.applicant_name}
              </h3>
              <button
                type="button"
                onClick={() => setConvertingLead(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConvert} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assign Class &amp; Section</label>
                <select
                  value={convertClassId}
                  onChange={(e) => setConvertClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                >
                  <option value="">Assign later ({convertingLead.target_grade})</option>
                  {seatMatrix.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.class_label} — {c.available} seats free
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Student / Parent Gmail *</label>
                <input
                  required
                  type="email"
                  placeholder="student@gmail.com"
                  value={convertEmail}
                  onChange={(e) => setConvertEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#4f46e5]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertingLead(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#4f46e5] hover:bg-[#4338ca] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Enrolling...' : 'Confirm & Send Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
