'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  UserCheck,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Trash2,
  Send,
  Plus,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface StudioDutiesAndPublishProps {
  setStep: (s: 1 | 2 | 3 | 4 | 5) => void;
  currentExam: any;
  papers: any[];
  duties: any[];
  rooms: any[];
  faculty: any[];
  seatingCount: number;
  notify: (text: string, type?: 'success' | 'error') => void;
  onRefresh: () => Promise<void>;
}

export function StudioDutiesAndPublish({
  setStep,
  currentExam,
  papers,
  duties,
  rooms,
  faculty,
  seatingCount,
  notify,
  onRefresh,
}: StudioDutiesAndPublishProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [roleByPaper, setRoleByPaper] = useState<Record<string, string>>({});
  const [extraDuty, setExtraDuty] = useState({
    staff_id: faculty[0]?.id || '',
    room_number: rooms[0]?.room_number || '',
    exam_date: currentExam?.start_date ? String(currentExam.start_date).slice(0, 10) : '',
    start_time: '09:00 AM',
    end_time: '12:00 PM',
    role: 'Flying Squad',
  });
  const [showExtraDuty, setShowExtraDuty] = useState(false);

  const examDuties = duties.filter((d) => d.exam_id === currentExam?.id);
  const uncoveredPapers = papers.filter((p) => !p.invigilator_id);
  const papersWithoutRoom = papers.filter((p) => !p.room_number);
  const eligibleStudents = Number(currentExam?.eligible_students_count) || 0;

  const handleAssignPaperFaculty = async (paper: any, staffId: string) => {
    if (!staffId || !currentExam) return;
    const role = roleByPaper[paper.id] || 'Room Invigilator';
    const existingDuty = examDuties.find((d) => d.paper_id === paper.id);

    try {
      setBusy(paper.id);
      if (existingDuty) {
        const res = await fetch('/api/institution/examinations/duties', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: existingDuty.id, staff_id: staffId, role }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          return notify(json.error || 'Duty reassignment failed', 'error');
        }
        notify(json.message);
      } else {
        const res = await fetch('/api/institution/examinations/duties', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            exam_id: currentExam.id,
            paper_id: paper.id,
            staff_id: staffId,
            role,
            room_number: paper.room_number || rooms[0]?.room_number || 'TBD',
            exam_date: paper.exam_date ? String(paper.exam_date).slice(0, 10) : '',
            start_time: paper.start_time || '09:00 AM',
            end_time: paper.end_time || '12:00 PM',
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          return notify(json.error || 'Failed to assign invigilator', 'error');
        }
        notify(json.message);
      }
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  const handleAutoAssignAll = async () => {
    if (!currentExam) return;
    try {
      setBusy('auto_assign');
      const res = await fetch('/api/institution/examinations/duties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'auto_assign', exam_id: currentExam.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Auto-assignment failed', 'error');
      }
      notify(json.message);
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  const handleCreateExtraDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExam || !extraDuty.staff_id || !extraDuty.room_number || !extraDuty.exam_date) {
      return notify('Select faculty, room, and exam date.', 'error');
    }
    try {
      setBusy('extra_duty');
      const res = await fetch('/api/institution/examinations/duties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extraDuty, exam_id: currentExam.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Failed to add duty', 'error');
      }
      setShowExtraDuty(false);
      notify(json.message);
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteDuty = async (dutyId: string) => {
    const res = await fetch(`/api/institution/examinations/duties?id=${dutyId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify('Duty removed');
      await onRefresh();
    }
  };

  const handleSetExamStatus = async (status: string) => {
    if (!currentExam) return;
    try {
      setBusy(`status_${status}`);
      const res = await fetch('/api/institution/examinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentExam.id, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return notify(json.error || 'Status update failed', 'error');
      }
      notify(`Examination status set to ${status}.`);
      await onRefresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 5A: Faculty Invigilation Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Step 5A · Faculty Invigilation Duties ({papers.length - uncoveredPapers.length}/{papers.length} papers covered)
            </h2>
            <p className="text-xs text-slate-500">
              Assign invigilators directly to each scheduled paper &amp; hall. Time clashes are automatically blocked and teachers get push alerts.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowExtraDuty((v) => !v)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Reliever / Squad Duty</span>
            </button>
            <button
              type="button"
              onClick={handleAutoAssignAll}
              disabled={busy === 'auto_assign' || uncoveredPapers.length === 0 || faculty.length === 0}
              className="px-4 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{busy === 'auto_assign' ? 'Assigning...' : `Auto-Assign Uncovered (${uncoveredPapers.length})`}</span>
            </button>
          </div>
        </div>

        {showExtraDuty && (
          <form onSubmit={handleCreateExtraDuty} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-12 gap-2.5 text-xs items-end">
            <div className="col-span-12 sm:col-span-3">
              <label className="block font-medium text-slate-700 mb-1">Faculty *</label>
              <select
                value={extraDuty.staff_id}
                onChange={(e) => setExtraDuty({ ...extraDuty, staff_id: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
              >
                <option value="">Select faculty...</option>
                {faculty.map((f) => (
                  <option key={f.id} value={f.id}>{f.full_name} ({f.staff_code})</option>
                ))}
              </select>
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Role</label>
              <select
                value={extraDuty.role}
                onChange={(e) => setExtraDuty({ ...extraDuty, role: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
              >
                <option value="Flying Squad">Flying Squad</option>
                <option value="Chief Invigilator">Chief Invigilator</option>
                <option value="Reliever">Reliever</option>
                <option value="Room Invigilator">Room Invigilator</option>
              </select>
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Hall *</label>
              <select
                value={extraDuty.room_number}
                onChange={(e) => setExtraDuty({ ...extraDuty, room_number: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.room_number}>{r.room_number}</option>
                ))}
              </select>
            </div>
            <div className="col-span-6 sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={extraDuty.exam_date}
                onChange={(e) => setExtraDuty({ ...extraDuty, exam_date: e.target.value })}
                className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="col-span-6 sm:col-span-3 flex gap-1.5">
              <button
                type="submit"
                disabled={busy === 'extra_duty'}
                className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-medium cursor-pointer"
              >
                Assign
              </button>
              <button
                type="button"
                onClick={() => setShowExtraDuty(false)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Per-Paper Invigilation Table */}
        <div className="border border-slate-200 rounded-xl overflow-x-auto">
          {papers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No scheduled papers found. Go back to Step 3 to schedule papers first.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Class &amp; Paper</th>
                  <th className="px-4 py-2.5">Date &amp; Slot</th>
                  <th className="px-4 py-2.5">Exam Hall</th>
                  <th className="px-4 py-2.5">Duty Role</th>
                  <th className="px-4 py-2.5">Assigned Invigilator</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {papers.map((p) => {
                  const linkedDuty = examDuties.find((d) => d.paper_id === p.id);
                  const currentRole = roleByPaper[p.id] || linkedDuty?.role || 'Room Invigilator';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">
                          {p.class_grade}-{p.section} · {p.subject}
                        </div>
                        <div className="text-[10.5px] font-mono text-slate-400">{p.paper_code}</div>
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                        <div>{p.exam_date ? String(p.exam_date).slice(0, 10) : 'TBD'}</div>
                        <div className="text-[11px] text-slate-400">{p.start_time} – {p.end_time}</div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{p.room_number || 'TBD'}</td>
                      <td className="px-4 py-2.5">
                        <select
                          value={currentRole}
                          onChange={(e) => setRoleByPaper({ ...roleByPaper, [p.id]: e.target.value })}
                          className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <option value="Room Invigilator">Room Invigilator</option>
                          <option value="Chief Invigilator">Chief Invigilator</option>
                          <option value="Reliever">Reliever</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={p.invigilator_id || ''}
                          disabled={busy === p.id}
                          onChange={(e) => handleAssignPaperFaculty(p, e.target.value)}
                          className={cn(
                            'px-2.5 py-1 border rounded-lg text-xs min-w-[190px]',
                            p.invigilator_id ? 'bg-slate-50 border-slate-200 text-slate-900' : 'bg-amber-50 border-amber-300 text-amber-900'
                          )}
                        >
                          <option value="">Select faculty member...</option>
                          {faculty.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.full_name} ({f.staff_code})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {busy === p.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin inline text-[#185adb]" />
                        ) : p.invigilator_id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-50 text-emerald-700">
                              Assigned
                            </span>
                            {linkedDuty && (
                              <button
                                type="button"
                                onClick={() => handleDeleteDuty(linkedDuty.id)}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                title="Clear duty"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700">
                            Unassigned
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 5B: Readiness Audit & Launch Schedule */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Step 5B · Readiness Audit &amp; Publish Datesheet
          </h2>
          <p className="text-xs text-slate-500">
            Verify all checklists before making this schedule live on the Student &amp; Teacher mobile apps.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-slate-500 block">Papers Scheduled</span>
            <span className="text-lg font-semibold text-slate-900 tabular-nums">{papers.length}</span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-slate-500 block">Halls Unassigned</span>
            <span className={cn('text-lg font-semibold tabular-nums', papersWithoutRoom.length > 0 ? 'text-amber-600' : 'text-emerald-600')}>
              {papersWithoutRoom.length}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-slate-500 block">Invigilators Missing</span>
            <span className={cn('text-lg font-semibold tabular-nums', uncoveredPapers.length > 0 ? 'text-amber-600' : 'text-emerald-600')}>
              {uncoveredPapers.length}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <span className="text-slate-500 block">Seated Students</span>
            <span className={cn('text-lg font-semibold tabular-nums', seatingCount < eligibleStudents ? 'text-amber-600' : 'text-emerald-600')}>
              {seatingCount} / {eligibleStudents}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setStep(4)}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back: Halls &amp; Seating</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/institution/examinations"
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
            >
              Finish &amp; Return to Hub
            </Link>
            {currentExam?.status !== 'Scheduled' && (
              <button
                type="button"
                onClick={() => handleSetExamStatus('Scheduled')}
                disabled={busy === 'status_Scheduled'}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Scheduled &amp; Live</span>
              </button>
            )}
            <Link
              href="/institution/results?tab=marks_entry"
              className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Open Marks &amp; Results Console</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
