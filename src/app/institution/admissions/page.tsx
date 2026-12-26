'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Plus, CheckCircle2, Loader2, Search, X } from 'lucide-react';
import { ModuleGate } from '@/components/shared/ModuleGate';

interface ApplicationRow {
  id: string;
  application_number: string;
  student_name: string;
  target_class_grade: string | null;
  parent_name: string;
  parent_phone: string;
  stage: string;
  source: string;
  followup_count: number;
  admission_number: string | null;
  finance_handoff_status: string;
  finance_fee_due: number | string;
  created_at: string;
}

const STAGES = ['all', 'enquiry', 'applied', 'under_review', 'docs_verified', 'approved', 'enrolled', 'rejected'] as const;

export default function AdmissionsPage() {
  const [apps, setApps] = useState<ApplicationRow[]>([]);
  const [stage, setStage] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    student_name: '',
    parent_name: '',
    parent_phone: '',
    target_class_grade: 'Grade 1',
    source: 'walk_in',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (stage !== 'all') qs.set('stage', stage);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/institution/admissions?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) setApps(data.applications || []);
      else setMessage(data.error || 'Could not load applications.');
    } finally {
      setLoading(false);
    }
  }, [stage, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/institution/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowNew(false);
        setForm({ student_name: '', parent_name: '', parent_phone: '', target_class_grade: 'Grade 1', source: 'walk_in' });
        setMessage(`Created application ${data.application.application_number}.`);
        await load();
      } else {
        setMessage(data.error || 'Failed to create application.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnroll = async (id: string) => {
    setEnrollingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/institution/admissions/${id}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage(`Enrolled as ${data.admissionNumber}. Finance handoff: ${data.financeHandoffStatus} (₹${data.financeFeeDue}).`);
        await load();
      } else {
        setMessage(data.error || 'Enrollment failed.');
      }
    } finally {
      setEnrollingId(null);
    }
  };

  return (
    <ModuleGate moduleKey="admissions">
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <UserPlus className="h-6 w-6 text-[#185adb]" />
              Admission Department
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage enquiries, applications, document verification, atomic enrollment, and Finance handoff.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#144bb8]"
          >
            <Plus className="h-4 w-4" />
            New Enquiry
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STAGES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStage(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition ${
                  stage === st ? 'bg-[#185adb] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or phone..."
              className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs focus:border-[#185adb] focus:outline-none"
            />
          </div>
        </div>

        {message && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-[#185adb]">
            {message}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Loading applications...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Application</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Parent</th>
                  <th className="px-4 py-3 font-semibold">Stage</th>
                  <th className="px-4 py-3 font-semibold">Finance Handoff</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{app.application_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{app.student_name}</div>
                      <div className="text-[11px] text-slate-500">{app.target_class_grade || 'Unassigned'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{app.parent_name}</div>
                      <div className="text-[11px] text-slate-500">{app.parent_phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-slate-700">
                        {app.stage.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {app.stage === 'enrolled'
                        ? `${app.finance_handoff_status} (₹${Number(app.finance_fee_due || 0)})`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {app.stage !== 'enrolled' && app.stage !== 'rejected' ? (
                        <button
                          type="button"
                          disabled={enrollingId === app.id}
                          onClick={() => handleEnroll(app.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {enrollingId === app.id ? 'Enrolling...' : 'Approve & Enroll'}
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-emerald-700">{app.admission_number || 'Closed'}</span>
                      )}
                    </td>
                  </tr>
                ))}
                {apps.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No admission applications found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {showNew && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form onSubmit={handleCreate} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-semibold text-slate-900">New Admission Enquiry</h3>
                <button type="button" onClick={() => setShowNew(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-xs">
                <input
                  required
                  placeholder="Student full name"
                  value={form.student_name}
                  onChange={(e) => setForm({ ...form, student_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  required
                  placeholder="Parent / Guardian name"
                  value={form.parent_name}
                  onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  required
                  placeholder="Parent phone number"
                  value={form.parent_phone}
                  onChange={(e) => setForm({ ...form, parent_phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  placeholder="Target class (e.g. Grade 5)"
                  value={form.target_class_grade}
                  onChange={(e) => setForm({ ...form, target_class_grade: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowNew(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="rounded-xl bg-[#185adb] px-4 py-2 text-xs font-semibold text-white">
                  {submitting ? 'Saving...' : 'Create Enquiry'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </ModuleGate>
  );
}
