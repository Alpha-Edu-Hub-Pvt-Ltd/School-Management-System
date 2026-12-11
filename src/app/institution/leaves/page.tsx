'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarDays, Plus, Check, X, Loader2, RefreshCw
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

export default function LeaveManagementModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'TEACHER' | 'STUDENT'>('TEACHER');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{ item: any; decision: 'APPROVED' | 'REJECTED' } | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    applicant_type: 'TEACHER' as 'TEACHER' | 'STUDENT',
    applicant_id: '',
    leave_type: 'Casual Leave',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddOpen(false);
        setReviewTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fetchLeaves = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/leaves');
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to load leaves', 'error');
        return;
      }
      setLeaves(data.leaves || []);
      setStaff(data.staff || []);
      setStudents(data.students || []);
      if ((data.staff || []).length > 0 && !form.applicant_id) {
        setForm((prev) => ({ ...prev, applicant_id: data.staff[0].id }));
      }
    } catch (err: any) {
      showToast(err?.message || 'Failed to load leaves', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchLeavesRef = React.useRef(fetchLeaves);
  fetchLeavesRef.current = fetchLeaves;

  useEffect(() => {
    fetchLeavesRef.current();
  }, [institution?.id]);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.applicant_id) {
      showToast('Please select an applicant', 'error');
      return;
    }
    try {
      setBusy(true);
      const res = await fetch('/api/institution/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to submit leave', 'error');
        return;
      }
      showToast(data.message || 'Leave submitted', 'success');
      setIsAddOpen(false);
      setForm((prev) => ({ ...prev, reason: '' }));
      fetchLeaves();
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit leave', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      setBusy(true);
      const res = await fetch('/api/institution/leaves', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: reviewTarget.item.id,
          status: reviewTarget.decision,
          remarks: reviewRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to update leave status', 'error');
        return;
      }
      showToast(data.message || 'Leave updated', 'success');
      setReviewTarget(null);
      setReviewRemarks('');
      fetchLeaves();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update leave status', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    return leaves.filter((l) => {
      if (typeFilter !== 'ALL' && String(l.applicant_type).toUpperCase() !== typeFilter) return false;
      if (statusFilter !== 'ALL' && String(l.status).toUpperCase() !== statusFilter) return false;
      return true;
    });
  }, [leaves, typeFilter, statusFilter]);

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-200/70">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs">
            {(['TEACHER', 'STUDENT', 'ALL'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={cn(
                  'px-3 py-1 rounded-lg font-medium cursor-pointer',
                  typeFilter === t ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
                )}
              >
                {t === 'TEACHER' ? 'Faculty' : t === 'STUDENT' ? 'Students' : 'All'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={cn(
                  'px-2.5 py-1 rounded-lg font-medium capitalize cursor-pointer',
                  statusFilter === s ? 'bg-[#185adb] text-white font-semibold' : 'text-slate-600 hover:bg-slate-50'
                )}
              >
                {s.toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchLeaves}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={() => setIsAddOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Leave</span>
          </button>
        </div>
      </div>

      {/* Leaves Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        {loading && leaves.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <CalendarDays className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-xs font-semibold text-slate-600">No Leave Requests</div>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => {
                const st = String(l.status || 'PENDING').toUpperCase();
                return (
                  <tr key={l.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{l.applicant_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{l.applicant_code}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {l.applicant_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{l.leave_type}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {String(l.start_date).slice(0, 10)} → {String(l.end_date).slice(0, 10)} ({l.days_count}d)
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{l.reason || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                          st === 'APPROVED' && 'bg-emerald-50 text-emerald-700',
                          st === 'REJECTED' && 'bg-rose-50 text-rose-700',
                          st === 'PENDING' && 'bg-amber-50 text-amber-700'
                        )}
                      >
                        {st}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {st !== 'APPROVED' && (
                          <button
                            onClick={() => {
                              setReviewRemarks(l.remarks || '');
                              setReviewTarget({ item: l, decision: 'APPROVED' });
                            }}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            title="Approve"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {st !== 'REJECTED' && (
                          <button
                            onClick={() => {
                              setReviewRemarks(l.remarks || '');
                              setReviewTarget({ item: l, decision: 'REJECTED' });
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            title="Reject"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add Leave Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Record Leave Application</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleApplyLeave} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Applicant Role *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['TEACHER', 'STUDENT'] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        const firstId =
                          role === 'TEACHER' ? staff[0]?.id || '' : students[0]?.id || '';
                        setForm((prev) => ({
                          ...prev,
                          applicant_type: role,
                          applicant_id: firstId,
                        }));
                      }}
                      className={cn(
                        'py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors',
                        form.applicant_type === role
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                      )}
                    >
                      {role === 'TEACHER' ? 'Faculty / Staff' : 'Student'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {form.applicant_type === 'TEACHER' ? 'Faculty *' : 'Student *'}
                </label>
                <select
                  required
                  value={form.applicant_id}
                  onChange={(e) => setForm({ ...form, applicant_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                >
                  {form.applicant_type === 'TEACHER' ? (
                    staff.length === 0 ? (
                      <option value="">No active faculty</option>
                    ) : (
                      staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} ({s.staff_code})
                        </option>
                      ))
                    )
                  ) : students.length === 0 ? (
                    <option value="">No active students</option>
                  ) : (
                    students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.full_name} ({st.student_code}{st.class_grade ? ` • ${st.class_grade}-${st.section || ''}` : ''})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={form.leave_type}
                    onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Casual Leave">Casual</option>
                    <option value="Medical Leave">Medical</option>
                    <option value="Earned Leave">Earned</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">From</label>
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To</label>
                  <input
                    type="date"
                    required
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason</label>
                <textarea
                  rows={2}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl resize-none"
                />
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsAddOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-[#185adb] text-white font-semibold cursor-pointer">
                  Submit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {reviewTarget.decision === 'APPROVED' ? 'Approve Leave' : 'Reject Leave'}
              </h3>
              <button onClick={() => setReviewTarget(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReview} className="p-5 space-y-3.5 text-xs">
              <div className="px-3 py-2 rounded-xl bg-slate-100 font-medium text-slate-700">
                {reviewTarget.item.applicant_name} • {reviewTarget.item.leave_type}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remark</label>
                <input
                  type="text"
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder="Optional remark"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={cn(
                    'px-5 py-2 rounded-xl text-white font-semibold cursor-pointer',
                    reviewTarget.decision === 'APPROVED' ? 'bg-emerald-600' : 'bg-rose-600'
                  )}
                >
                  Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
