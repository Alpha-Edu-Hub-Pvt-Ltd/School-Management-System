'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Lock, Unlock, Loader2, Save } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

export default function ExamControllerModerationPage() {
  const { showToast } = useToast();
  const [exams, setExams] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [graceEdits, setGraceEdits] = useState<Record<string, string>>({});

  const loadExamData = useCallback(async (examId?: string) => {
    try {
      setLoading(true);
      const url = examId
        ? `/api/institution/exam-controller?examId=${encodeURIComponent(examId)}`
        : '/api/institution/exam-controller';
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) {
        setExams(json.exams || []);
        const effectiveId = examId || json.exams?.[0]?.id || '';
        if (!examId && effectiveId) {
          setSelectedExamId(effectiveId);
          const subRes = await fetch(
            `/api/institution/exam-controller?examId=${encodeURIComponent(effectiveId)}`,
            { cache: 'no-store' }
          );
          const subJson = await subRes.json();
          if (subRes.ok && subJson.success) {
            setMarks(subJson.moderationMarks || []);
          }
        } else {
          setMarks(json.moderationMarks || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExamData();
  }, [loadExamData]);

  const handleExamSelect = (id: string) => {
    setSelectedExamId(id);
    setSubjectFilter('ALL');
    loadExamData(id);
  };

  const handleApplyGrace = async (markId: string) => {
    const val = Number(graceEdits[markId] ?? 0);
    if (!Number.isFinite(val) || val < 0 || val > 25) {
      showToast('Grace marks must be between 0 and 25.', 'error');
      return;
    }
    try {
      setBusyId(markId);
      const res = await fetch('/api/institution/exam-controller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'grace_marks',
          mark_id: markId,
          grace_marks: val,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update marks');
      showToast('Moderation saved and grade recalculated.', 'success');
      loadExamData(selectedExamId);
    } catch (err: any) {
      showToast(err.message || 'Moderation failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePublish = async (publish: boolean) => {
    if (!selectedExamId) return;
    try {
      setBusyId('publish');
      const res = await fetch('/api/institution/exam-controller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish_toggle',
          exam_id: selectedExamId,
          publish,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update publish state');
      showToast(publish ? 'Results published and locked.' : 'Results reverted to draft.', 'success');
      loadExamData(selectedExamId);
    } catch (err: any) {
      showToast(err.message || 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const activeExam = exams.find((e) => e.id === selectedExamId) || null;
  const isPublished = Boolean(activeExam?.is_locked || activeExam?.status === 'RESULTS_PUBLISHED');
  const subjects = Array.from(new Set(marks.map((m) => m.subject).filter(Boolean))).sort();
  const filteredMarks = marks.filter(
    (m) => subjectFilter === 'ALL' || m.subject === subjectFilter
  );

  return (
    <div className="space-y-4">
      {/* Control Header */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedExamId}
            onChange={(e) => handleExamSelect(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#b45309]"
          >
            {exams.length === 0 ? (
              <option value="">No Examinations</option>
            ) : (
              exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))
            )}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#b45309]"
          >
            <option value="ALL">All Subjects ({marks.length})</option>
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        {activeExam && (
          <button
            type="button"
            disabled={busyId === 'publish'}
            onClick={() => handleTogglePublish(!isPublished)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              isPublished
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                : 'bg-[#b45309] hover:bg-[#92400e] text-white'
            }`}
          >
            {busyId === 'publish' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPublished ? (
              <Unlock className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span>{isPublished ? 'Unlock & Revert to Draft' : 'Publish & Lock Results'}</span>
          </button>
        )}
      </div>

      {/* Moderation Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#b45309]" />
            <span>Loading mark sheet...</span>
          </div>
        ) : filteredMarks.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">
            No marks entered for this examination yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Student</th>
                  <th className="py-2.5 px-4 font-semibold">Subject</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Raw</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Grace (0–25)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Max</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Grade</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Outcome</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMarks.map((m) => {
                  const currentGrace = graceEdits[m.id] ?? String(m.grace_marks ?? 0);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{m.student_name}</div>
                        <div className="text-[11px] text-slate-400">
                          {m.class_grade} - {m.section} · {m.student_code}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{m.subject}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                        {m.is_absent ? 'AB' : m.marks_obtained ?? '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          max={25}
                          disabled={m.is_absent || isPublished}
                          value={currentGrace}
                          onChange={(e) => setGraceEdits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                          className="w-16 px-2 py-1 text-right bg-slate-50 border border-slate-200 rounded-md font-mono disabled:opacity-50"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500 tabular-nums">
                        {m.max_marks}
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold text-slate-800">
                        {m.grade || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            m.is_pass
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {m.is_absent ? 'Absent' : m.is_pass ? 'Pass' : 'Fail'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyId === m.id || m.is_absent || isPublished}
                          onClick={() => handleApplyGrace(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-[#b45309] font-semibold cursor-pointer disabled:opacity-40"
                        >
                          {busyId === m.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          <span>Apply</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
