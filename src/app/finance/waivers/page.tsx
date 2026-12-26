'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { BadgePercent, Loader2, RotateCcw, Search } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

const formatINR = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export default function FinanceWaiversPage() {
  const { showToast } = useToast();
  const [waivers, setWaivers] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [studentQuery, setStudentQuery] = useState('');

  const [form, setForm] = useState({
    student_id: '',
    waiver_type: 'MERIT',
    title: '',
    amount: '',
    reason: '',
  });

  const loadWaivers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/finance/waivers', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setWaivers(data.waivers || []);
        setStudents(data.students || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWaivers();
  }, [loadWaivers]);

  const selectedStudent = students.find((s) => s.id === form.student_id) || null;
  const filteredStudents = students.filter((s) => {
    if (!studentQuery.trim()) return true;
    const q = studentQuery.toLowerCase();
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.student_code.toLowerCase().includes(q) ||
      (s.class_grade || '').toLowerCase().includes(q)
    );
  });

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.student_id || !form.title.trim() || Number(form.amount) <= 0) {
      showToast('Select a student, concession title, and valid amount.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch('/api/institution/finance/waivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to apply concession');
      showToast('Concession applied and student balance updated.', 'success');
      setForm({ student_id: '', waiver_type: 'MERIT', title: '', amount: '', reason: '' });
      loadWaivers();
    } catch (err: any) {
      showToast(err.message || 'Unable to apply fee waiver', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const res = await fetch('/api/institution/finance/waivers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      showToast('Waiver revoked and fee due restored.', 'info');
      loadWaivers();
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Issue Concession Strip */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Apply Scholarship / Fee Concession</h2>
          {selectedStudent && (
            <span className="text-xs font-semibold text-[#0f766e] bg-teal-50 px-2.5 py-1 rounded-lg">
              Current Due: {formatINR(selectedStudent.fee_amount_due)}
            </span>
          )}
        </div>

        <form onSubmit={handleGrant} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
          <div className="lg:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Student *</label>
            <div className="relative mb-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter student name or code..."
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
              />
            </div>
            <select
              required
              value={form.student_id}
              onChange={(e) => setForm({ ...form, student_id: e.target.value })}
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            >
              <option value="">Choose student...</option>
              {filteredStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} ({s.student_code}) · Due {formatINR(s.fee_amount_due)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Type</label>
            <select
              value={form.waiver_type}
              onChange={(e) => setForm({ ...form, waiver_type: e.target.value })}
              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            >
              <option value="MERIT">Merit Scholarship</option>
              <option value="SIBLING">Sibling Discount</option>
              <option value="FINANCIAL_AID">Financial Aid</option>
              <option value="STAFF_WARD">Staff Ward</option>
              <option value="SPORTS">Sports Quota</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Concession Title *</label>
            <input
              type="text"
              required
              placeholder="Academic Excellence"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Amount (INR) *</label>
            <input
              type="number"
              required
              min={1}
              step="any"
              placeholder="2500"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f766e]"
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 rounded-lg bg-[#0f766e] hover:bg-[#115e59] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BadgePercent className="w-3.5 h-3.5" />}
              <span>Apply Waiver</span>
            </button>
          </div>
        </form>
      </div>

      {/* Waivers Ledger */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Issued Waivers &amp; Concessions</h2>
          <span className="text-xs font-mono text-slate-500">{waivers.length} records</span>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#0f766e]" />
            <span>Loading concessions...</span>
          </div>
        ) : waivers.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No fee waivers issued yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">Concession</th>
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {waivers.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{w.student_name}</div>
                      <div className="text-[11px] text-slate-400">
                        {w.student_code} {w.class_grade ? `· ${w.class_grade}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{w.title}</td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0f766e] text-[11px] font-semibold">
                        {w.waiver_type}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          w.status === 'APPLIED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatINR(w.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {w.status === 'APPLIED' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(w.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-rose-200 hover:text-rose-600 text-[11px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
