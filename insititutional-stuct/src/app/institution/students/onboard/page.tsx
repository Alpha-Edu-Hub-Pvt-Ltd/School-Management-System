'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Plus, Trash2, Copy, Check, CheckCircle2,
  Download, RefreshCw, Key, Lock
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

interface StudentRow {
  id: string;
  full_name: string;
  student_email: string;
  parent_name: string;
  parent_phone: string;
  student_code: string;
  gender: string;
}

interface ProvisionedStudent {
  full_name: string;
  student_code: string;
  username: string;
  temporary_password: string;
  delivery_target: string;
  email_dispatched: boolean;
}

export default function UniversalStudentOnboardingPage() {
  const { institution, refresh } = useInstitution();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'batch' | 'single'>('batch');
  const [rows, setRows] = useState<StudentRow[]>([
    { id: 'r-1', full_name: '', student_email: '', parent_name: '', parent_phone: '', student_code: '', gender: '' },
  ]);

  const [single, setSingle] = useState({
    full_name: '',
    student_email: '',
    parent_name: '',
    parent_phone: '',
    student_code: '',
    gender: '',
    dob: '',
    blood_group: '',
    address: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<ProvisionedStudent[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: `r-${Date.now()}`, full_name: '', student_email: '', parent_name: '', parent_phone: '', student_code: '', gender: '' },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRow = (id: string, field: keyof StudentRow, val: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: val } : r)));
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = rows.filter((r) => r.full_name.trim() && r.student_email.trim() && r.parent_name.trim() && r.parent_phone.trim());
    if (valid.length === 0) {
      showToast('Enter Name, Email, Guardian Name, and Guardian Phone for at least 1 student.', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/students/bulk-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          students: valid.map((r) => ({
            full_name: r.full_name.trim(),
            student_email: r.student_email.trim(),
            parent_name: r.parent_name.trim(),
            parent_phone: r.parent_phone.trim(),
            student_code: r.student_code.trim() || undefined,
            gender: r.gender || null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to add students');
      setResults(json.results || []);
      if (refresh) await refresh();
      showToast(`Added ${json.results?.length || 0} students`, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!single.full_name.trim() || !single.student_email.trim() || !single.parent_name.trim() || !single.parent_phone.trim()) {
      showToast('Name, Email, Guardian Name, and Guardian Phone are required.', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...single,
          dob: single.dob || null,
          gender: single.gender || null,
          blood_group: single.blood_group || null,
          address: single.address || null,
          student_code: single.student_code.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to add student');
      setResults([
        {
          full_name: single.full_name.trim(),
          student_code: json.credentials?.registration_number || json.student?.student_code,
          username: json.credentials?.username || json.student?.student_code,
          temporary_password: json.credentials?.temporary_password || '••••••••',
          delivery_target: single.student_email.trim(),
          email_dispatched: Boolean(json.credentials?.email_dispatched),
        },
      ]);
      if (refresh) await refresh();
      showToast('Student added', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const downloadCSV = () => {
    if (!results) return;
    const headers = ['Name', 'Student Code', 'Username', 'Password', 'Email'];
    const lines = results.map((r) => [r.full_name, r.student_code, r.username, r.temporary_password, r.delivery_target].map((v) => `"${v}"`).join(','));
    const blob = new Blob([[headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-credentials.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
        <div className="flex items-center gap-3">
          <Link href="/institution/students" className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-lg font-black text-slate-900">Add Students</h1>
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <Lock className="w-3 h-3 text-slate-400" /> Permanent Identity • Assign classes later
            </span>
          </div>
        </div>

        <Link href="/institution/classes" className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700">
          Open Classes
        </Link>
      </div>

      {results ? (
        <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              <span>Added {results.length} Student(s)</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={downloadCSV} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                onClick={() => {
                  setResults(null);
                  setRows([{ id: `r-${Date.now()}`, full_name: '', student_email: '', parent_name: '', parent_phone: '', student_code: '', gender: '' }]);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#185adb] text-white text-xs font-bold"
              >
                Add More
              </button>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Password</th>
                  <th className="px-4 py-2.5">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{r.full_name}</td>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#185adb]">{r.student_code}</td>
                    <td className="px-4 py-2.5 font-mono">
                      <button onClick={() => copyText(r.temporary_password, `p-${i}`)} className="inline-flex items-center gap-1.5 hover:text-[#185adb]">
                        <span>{r.temporary_password}</span>
                        {copiedKey === `p-${i}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.delivery_target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-slate-200 w-fit">
            <button
              onClick={() => setTab('batch')}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold ${tab === 'batch' ? 'bg-[#185adb] text-white' : 'text-slate-600'}`}
            >
              Batch
            </button>
            <button
              onClick={() => setTab('single')}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold ${tab === 'single' ? 'bg-[#185adb] text-white' : 'text-slate-600'}`}
            >
              Single
            </button>
          </div>

          {tab === 'batch' ? (
            <form onSubmit={handleBatchSubmit} className="bg-white rounded-2xl p-5 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Students ({rows.length})</span>
                <button type="button" onClick={addRow} className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-bold flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Full Name *</th>
                      <th className="px-3 py-2">Email *</th>
                      <th className="px-3 py-2">Guardian *</th>
                      <th className="px-3 py-2">Guardian Phone *</th>
                      <th className="px-3 py-2">Code (Opt)</th>
                      <th className="px-3 py-2 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            value={r.full_name}
                            onChange={(e) => updateRow(r.id, 'full_name', e.target.value)}
                            placeholder="Student Name"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="email"
                            required
                            value={r.student_email}
                            onChange={(e) => updateRow(r.id, 'student_email', e.target.value)}
                            placeholder="Email"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            value={r.parent_name}
                            onChange={(e) => updateRow(r.id, 'parent_name', e.target.value)}
                            placeholder="Guardian Name"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            value={r.parent_phone}
                            onChange={(e) => updateRow(r.id, 'parent_phone', e.target.value)}
                            placeholder="Phone"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            value={r.student_code}
                            onChange={(e) => updateRow(r.id, 'student_code', e.target.value)}
                            placeholder="Auto"
                            className="w-24 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button type="button" onClick={() => removeRow(r.id)} className="text-red-500 p-1 hover:bg-red-50 rounded">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Students</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSingleSubmit} className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={single.full_name}
                    onChange={(e) => setSingle({ ...single, full_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Student Email *</label>
                  <input
                    type="email"
                    required
                    value={single.student_email}
                    onChange={(e) => setSingle({ ...single, student_email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Guardian Name *</label>
                  <input
                    type="text"
                    required
                    value={single.parent_name}
                    onChange={(e) => setSingle({ ...single, parent_name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Guardian Phone *</label>
                  <input
                    type="text"
                    required
                    value={single.parent_phone}
                    onChange={(e) => setSingle({ ...single, parent_phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Student Code (Optional)</label>
                  <input
                    type="text"
                    value={single.student_code}
                    onChange={(e) => setSingle({ ...single, student_code: e.target.value })}
                    placeholder="Auto"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">DOB (Optional)</label>
                  <input
                    type="date"
                    value={single.dob}
                    onChange={(e) => setSingle({ ...single, dob: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-bold disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Student'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
