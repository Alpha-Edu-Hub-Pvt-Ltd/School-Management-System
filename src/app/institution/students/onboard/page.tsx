'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Plus, Trash2, Copy, Check, CheckCircle2,
  Download, RefreshCw, Key, Lock
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

interface ClassOption {
  id: string;
  class_grade: string;
  section: string;
  class_label?: string | null;
  room_number?: string | null;
}

interface StudentRow {
  id: string;
  full_name: string;
  student_email: string;
  dob: string;
  gender: string;
  class_id: string;
  roll_number: string;
  parent_name: string;
  parent_phone: string;
  student_code: string;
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
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>([]);

  useEffect(() => {
    fetch('/api/institution/classes')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.classes)) {
          setAvailableClasses(data.classes);
        }
      })
      .catch(() => {});
  }, []);

  const [rows, setRows] = useState<StudentRow[]>([
    {
      id: 'r-1',
      full_name: '',
      student_email: '',
      dob: '',
      gender: '',
      class_id: '',
      roll_number: '',
      parent_name: '',
      parent_phone: '',
      student_code: '',
    },
  ]);

  const [single, setSingle] = useState({
    full_name: '',
    student_email: '',
    dob: '',
    gender: '',
    blood_group: '',
    class_id: '',
    roll_number: '',
    student_code: '',
    parent_name: '',
    parent_phone: '',
    parent_email: '',
    emergency_contact: '',
    address: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<ProvisionedStudent[] | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `r-${Date.now()}`,
        full_name: '',
        student_email: '',
        dob: '',
        gender: '',
        class_id: '',
        roll_number: '',
        parent_name: '',
        parent_phone: '',
        student_code: '',
      },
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
    const valid = rows.filter((r) => r.full_name.trim() && r.student_email.trim());
    if (valid.length === 0) {
      showToast('Enter details for at least 1 student.', 'error');
      return;
    }

    for (const r of valid) {
      if (!r.dob || !r.gender || !r.parent_name.trim() || !r.parent_phone.trim()) {
        showToast(`DOB, Gender, Guardian Name, and Guardian Phone are required for "${r.full_name}".`, 'error');
        return;
      }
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
            dob: r.dob,
            gender: r.gender,
            class_id: r.class_id || null,
            roll_number: r.roll_number.trim() || null,
            parent_name: r.parent_name.trim(),
            parent_phone: r.parent_phone.trim(),
            student_code: r.student_code.trim() || undefined,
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
    if (
      !single.full_name.trim() ||
      !single.student_email.trim() ||
      !single.dob ||
      !single.gender ||
      !single.parent_name.trim() ||
      !single.parent_phone.trim()
    ) {
      showToast('Name, Email, DOB, Gender, Guardian Name, and Guardian Phone are required.', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...single,
          class_id: single.class_id || null,
          roll_number: single.roll_number.trim() || null,
          dob: single.dob,
          gender: single.gender,
          blood_group: single.blood_group || null,
          parent_email: single.parent_email.trim() || null,
          emergency_contact: single.emergency_contact.trim() || single.parent_phone.trim(),
          address: single.address.trim() || null,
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
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
        <div className="flex items-center gap-3">
          <Link href="/institution/students" className="text-xs font-medium text-slate-600 hover:text-[#185adb] flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Students</span>
          </Link>
          <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-slate-200">
            <Lock className="w-3 h-3 text-slate-400" /> Permanent Identity
          </span>
        </div>

        <Link href="/institution/classes" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700">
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
                  setRows([
                    {
                      id: `r-${Date.now()}`,
                      full_name: '',
                      student_email: '',
                      dob: '',
                      gender: '',
                      class_id: '',
                      roll_number: '',
                      parent_name: '',
                      parent_phone: '',
                      student_code: '',
                    },
                  ]);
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
                <span className="text-xs font-medium text-slate-800">Students ({rows.length})</span>
                <button type="button" onClick={addRow} className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-medium flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {rows.map((r, idx) => (
                  <div key={r.id} className="p-3.5 hover:bg-slate-50/60 transition-colors space-y-2.5 text-xs">
                    {/* Line 1: Index, Full Name, Student Email, DOB, Gender, Remove */}
                    <div className="grid grid-cols-12 gap-2.5 items-center">
                      <div className="col-span-1 flex items-center justify-center">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-100 text-slate-600 font-medium text-[11px] tabular-nums">
                          {idx + 1}
                        </span>
                      </div>
                      <div className="col-span-11 sm:col-span-3">
                        <input
                          type="text"
                          required
                          value={r.full_name}
                          onChange={(e) => updateRow(r.id, 'full_name', e.target.value)}
                          placeholder="Full Legal Name *"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-12 sm:col-span-3">
                        <input
                          type="email"
                          required
                          value={r.student_email}
                          onChange={(e) => updateRow(r.id, 'student_email', e.target.value)}
                          placeholder="Student Gmail *"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-2">
                        <input
                          type="date"
                          required
                          title="Date of Birth *"
                          value={r.dob}
                          onChange={(e) => updateRow(r.id, 'dob', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <select
                          required
                          aria-label="Gender"
                          value={r.gender}
                          onChange={(e) => updateRow(r.id, 'gender', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        >
                          <option value="">Gender *</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-center">
                        <button
                          type="button"
                          onClick={() => removeRow(r.id)}
                          disabled={rows.length <= 1}
                          className="text-rose-500 p-1 hover:bg-rose-50 rounded disabled:opacity-20"
                          title="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Line 2: Class & Section, Guardian Name, Guardian Phone, Roll No, Student Code */}
                    <div className="grid grid-cols-12 gap-2.5 items-center">
                      <div className="hidden sm:block sm:col-span-1" />
                      <div className="col-span-12 sm:col-span-3">
                        <select
                          aria-label="Class and Section"
                          value={r.class_id}
                          onChange={(e) => updateRow(r.id, 'class_id', e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        >
                          <option value="">Unassigned Class</option>
                          {availableClasses.map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              {cls.class_label || `${cls.class_grade} — ${cls.section}`}
                              {cls.room_number ? ` (Rm ${cls.room_number})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <input
                          type="text"
                          required
                          value={r.parent_name}
                          onChange={(e) => updateRow(r.id, 'parent_name', e.target.value)}
                          placeholder="Guardian Name *"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-2">
                        <input
                          type="text"
                          required
                          value={r.parent_phone}
                          onChange={(e) => updateRow(r.id, 'parent_phone', e.target.value)}
                          placeholder="Guardian Phone *"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-1">
                        <input
                          type="text"
                          value={r.roll_number}
                          onChange={(e) => updateRow(r.id, 'roll_number', e.target.value)}
                          placeholder="Roll"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-2">
                        <input
                          type="text"
                          value={r.student_code}
                          onChange={(e) => updateRow(r.id, 'student_code', e.target.value)}
                          placeholder="Reg ID (Auto)"
                          className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#185adb]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Students ({rows.filter((r) => r.full_name.trim()).length})</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSingleSubmit} className="bg-white rounded-2xl p-6 border border-slate-200 space-y-6 text-xs">
              <div>
                <h3 className="text-base font-medium text-slate-900">Student Admission Dossier</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter student identity, class placement, and guardian contact details.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-[11px] font-medium uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                  1. Student Identity &amp; Academic Placement
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Full Legal Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Student Name"
                      value={single.full_name}
                      onChange={(e) => setSingle({ ...single, full_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Student Email *</label>
                    <input
                      type="email"
                      required
                      placeholder="student@gmail.com"
                      value={single.student_email}
                      onChange={(e) => setSingle({ ...single, student_email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Date of Birth *</label>
                    <input
                      type="date"
                      required
                      value={single.dob}
                      onChange={(e) => setSingle({ ...single, dob: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Gender *</label>
                    <select
                      required
                      value={single.gender}
                      onChange={(e) => setSingle({ ...single, gender: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    >
                      <option value="">Select gender</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Blood Group</label>
                    <select
                      value={single.blood_group}
                      onChange={(e) => setSingle({ ...single, blood_group: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    >
                      <option value="">Not specified</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Class &amp; Section</label>
                    <select
                      value={single.class_id}
                      onChange={(e) => setSingle({ ...single, class_id: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    >
                      <option value="">Unassigned</option>
                      {availableClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.class_label || `${cls.class_grade} — ${cls.section}`}
                          {cls.room_number ? ` (Room ${cls.room_number})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Roll Number (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 14"
                      value={single.roll_number}
                      onChange={(e) => setSingle({ ...single, roll_number: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Student Code (Optional)</label>
                    <input
                      type="text"
                      value={single.student_code}
                      onChange={(e) => setSingle({ ...single, student_code: e.target.value })}
                      placeholder="Auto-generated if blank"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-[11px] font-medium uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                  2. Guardian &amp; Emergency Contact
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Guardian Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Parent / Guardian"
                      value={single.parent_name}
                      onChange={(e) => setSingle({ ...single, parent_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Guardian Phone *</label>
                    <input
                      type="text"
                      required
                      placeholder="+91 98765 43210"
                      value={single.parent_phone}
                      onChange={(e) => setSingle({ ...single, parent_phone: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Guardian Email</label>
                    <input
                      type="email"
                      placeholder="parent@gmail.com"
                      value={single.parent_email}
                      onChange={(e) => setSingle({ ...single, parent_email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Emergency Contact</label>
                    <input
                      type="text"
                      placeholder="Defaults to guardian phone"
                      value={single.emergency_contact}
                      onChange={(e) => setSingle({ ...single, emergency_contact: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 mb-1">Residential Address</label>
                    <input
                      type="text"
                      placeholder="House No, Street, Locality, City, PIN"
                      value={single.address}
                      onChange={(e) => setSingle({ ...single, address: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-medium disabled:opacity-50"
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
