'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CalendarCheck2,
  Check,
  CheckCircle2,
  FileText,
  Filter,
  Loader2,
  MailCheck,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ClassActivityAndExportsTabProps {
  currentClass: any;
  activeRosterStudents: any[];
  examinations: any[];
  studentExamMarks: any[];
  studentLeaves: any[];
  attendanceRecords: any[];
  auditLogs: any[];
  onRefresh: () => void | Promise<void>;
  notify: (text: string, type?: 'success' | 'error') => void;
}

function normGradeToken(raw?: string | null): string {
  return String(raw || '')
    .replace(/^Class\s*/i, '')
    .trim()
    .toLowerCase();
}

export function ClassActivityAndExportsTab({
  currentClass,
  activeRosterStudents,
  examinations,
  studentExamMarks,
  studentLeaves,
  attendanceRecords,
  auditLogs,
  onRefresh,
  notify,
}: ClassActivityAndExportsTabProps) {
  const [toggles, setToggles] = useState({
    attendance: true,
    leaves: true,
    assignments: true,
    results: true,
    timeline: true,
  });
  const [leaveFilter, setLeaveFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [leaveBusyId, setLeaveBusyId] = useState<string | null>(null);

  const classLabel =
    currentClass?.class_label || `${currentClass?.class_grade || 'Class'}-${currentClass?.section || 'A'}`;
  const classStudentIds = useMemo(
    () => new Set(activeRosterStudents.map((s) => String(s.id))),
    [activeRosterStudents]
  );

  const classExams = useMemo(() => {
    const cg = normGradeToken(currentClass?.class_grade);
    const cs = String(currentClass?.section || '').trim().toUpperCase();
    const matched = (examinations || []).filter((ex) => {
      const hasMarksHere = studentExamMarks.some(
        (m) => String(m.exam_id) === String(ex.id) && classStudentIds.has(String(m.student_id))
      );
      if (hasMarksHere) return true;
      const tGrades = Array.isArray(ex.target_grades) ? ex.target_grades : [];
      const tSecs = Array.isArray(ex.sections) ? ex.sections : [];
      const gradeHit =
        tGrades.length === 0 || tGrades.some((g: string) => normGradeToken(g) === cg);
      const secHit =
        tSecs.length === 0 || tSecs.some((s: string) => String(s).trim().toUpperCase() === cs);
      return gradeHit && secHit;
    });
    return matched.length > 0 ? matched : examinations || [];
  }, [examinations, currentClass, studentExamMarks, classStudentIds]);

  const classLeaves = useMemo(() => {
    return (studentLeaves || []).filter((lv) => classStudentIds.has(String(lv.student_id)));
  }, [studentLeaves, classStudentIds]);

  const filteredLeaves = useMemo(() => {
    if (leaveFilter === 'all') return classLeaves;
    return classLeaves.filter((lv) => String(lv.status || '').toLowerCase() === leaveFilter);
  }, [classLeaves, leaveFilter]);

  const pendingLeavesCount = classLeaves.filter((l) => l.status === 'pending').length;
  const approvedLeavesCount = classLeaves.filter((l) => l.status === 'approved').length;

  const classAttendanceStats = useMemo(() => {
    const withAtt = activeRosterStudents.filter(
      (s) => s.attendance_metrics?.percentage !== null && s.attendance_metrics?.percentage !== undefined
    );
    const avgPct =
      withAtt.length > 0
        ? Math.round(
            (withAtt.reduce((sum, s) => sum + Number(s.attendance_metrics.percentage || 0), 0) / withAtt.length) * 10
          ) / 10
        : null;
    const lowCount = withAtt.filter((s) => Number(s.attendance_metrics.percentage) < 75).length;

    const byDate = new Map<string, { date: string; present: number; absent: number; leave: number; total: number }>();
    (attendanceRecords || []).forEach((ar) => {
      if (!classStudentIds.has(String(ar.student_id))) return;
      const d = String(ar.date || '').slice(0, 10);
      if (!d) return;
      if (!byDate.has(d)) byDate.set(d, { date: d, present: 0, absent: 0, leave: 0, total: 0 });
      const b = byDate.get(d)!;
      b.total += 1;
      if (ar.status === 'PRESENT' || ar.status === 'LATE') b.present += 1;
      else if (ar.status === 'ABSENT') b.absent += 1;
      else if (ar.status === 'LEAVE') b.leave += 1;
    });

    const dailyLogs = Array.from(byDate.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    return { avgPct, lowCount, trackedCount: withAtt.length, dailyLogs };
  }, [activeRosterStudents, attendanceRecords, classStudentIds]);

  const classAssignments: any[] = useMemo(
    () => (Array.isArray(currentClass?.class_assignments) ? currentClass.class_assignments : []),
    [currentClass?.class_assignments]
  );

  const avgAssignmentSubmitPct = useMemo(() => {
    if (classAssignments.length === 0 || activeRosterStudents.length === 0) return null;
    const totalExpected = classAssignments.length * activeRosterStudents.length;
    const totalDone = classAssignments.reduce((acc, a) => acc + Number(a.submitted_count || 0), 0);
    return Math.min(100, Math.round((totalDone / totalExpected) * 100));
  }, [classAssignments, activeRosterStudents.length]);

  const examSummaries = useMemo(() => {
    return classExams.map((ex) => {
      const eid = String(ex.id);
      const marks = studentExamMarks.filter(
        (m) => String(m.exam_id) === eid && classStudentIds.has(String(m.student_id)) && !m.is_absent
      );
      const pctVals = marks
        .map((m) => Number(m.percentage))
        .filter((n) => !Number.isNaN(n));
      const avgPct =
        pctVals.length > 0
          ? Math.round((pctVals.reduce((a, b) => a + b, 0) / pctVals.length) * 10) / 10
          : null;
      const passCount = marks.filter((m) => m.is_pass).length;
      const passRate = marks.length > 0 ? Math.round((passCount / marks.length) * 100) : null;
      return {
        id: eid,
        title: ex.title,
        status: ex.status,
        gradedRows: marks.length,
        avgPct,
        passRate,
      };
    });
  }, [classExams, studentExamMarks, classStudentIds]);

  const overallExamAvg = useMemo(() => {
    const valid = examSummaries.filter((e) => e.avgPct !== null);
    if (valid.length === 0) return null;
    return Math.round((valid.reduce((acc, e) => acc + Number(e.avgPct), 0) / valid.length) * 10) / 10;
  }, [examSummaries]);

  const combinedTimeline = useMemo(() => {
    const items: Array<{ id: string; type: string; title: string; detail: string; date: string; badge: string }> = [];

    classLeaves.slice(0, 10).forEach((lv) => {
      items.push({
        id: `lv-${lv.id}`,
        type: 'Leave',
        title: `${lv.applicant_name || '—'} · ${lv.leave_type || 'Leave'}`,
        detail: `${lv.days_count ?? '—'}d${lv.reason ? ` · ${lv.reason}` : ''}`,
        date: lv.applied_at || lv.start_date || '',
        badge: lv.status ? String(lv.status).toUpperCase() : '—',
      });
    });

    classAssignments.slice(0, 10).forEach((a) => {
      items.push({
        id: `asg-${a.id}`,
        type: 'Assignment',
        title: `${a.subject || '—'}: ${a.title || '—'}`,
        detail: `${a.submitted_count || 0}/${activeRosterStudents.length} submitted · Due ${a.due_date ? String(a.due_date).slice(0, 10) : '—'}`,
        date: a.assigned_date || a.due_date || '',
        badge: a.status ? String(a.status).toUpperCase() : '—',
      });
    });

    classAttendanceStats.dailyLogs.slice(0, 5).forEach((att) => {
      const rate = att.total > 0 ? Math.round((att.present / att.total) * 100) : 0;
      items.push({
        id: `att-${att.date}`,
        type: 'Attendance',
        title: `Roll Call (${att.date})`,
        detail: `${att.present}P · ${att.absent}A${att.leave > 0 ? ` · ${att.leave}L` : ''}`,
        date: att.date,
        badge: `${rate}%`,
      });
    });

    (auditLogs || []).slice(0, 10).forEach((al) => {
      items.push({
        id: `aud-${al.id}`,
        type: 'Audit',
        title: al.action || '—',
        detail: al.details || '—',
        date: al.created_at || '',
        badge: al.actor_name || '—',
      });
    });

    return items
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 18);
  }, [classLeaves, classAssignments, activeRosterStudents.length, classAttendanceStats.dailyLogs, auditLogs]);

  const handleLeaveDecision = async (leaveId: string, nextStatus: 'APPROVED' | 'REJECTED') => {
    try {
      setLeaveBusyId(leaveId);
      const res = await fetch('/api/institution/leaves', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: leaveId,
          status: nextStatus,
          remarks: `Reviewed from ${classLabel}`,
        }),
      });
      const json = await res.json();
      if (json.success) {
        notify(`Leave ${nextStatus.toLowerCase()}`);
        await onRefresh();
      } else {
        notify(json.error || 'Failed to update leave', 'error');
      }
    } finally {
      setLeaveBusyId(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 4 Summary KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Attendance</span>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-lg font-semibold text-slate-900 tabular-nums">
              {classAttendanceStats.avgPct !== null ? `${classAttendanceStats.avgPct}%` : '—'}
            </span>
            <span className={cn('text-xs font-medium', classAttendanceStats.lowCount > 0 ? 'text-red-600' : 'text-slate-400')}>
              {classAttendanceStats.lowCount > 0 ? `${classAttendanceStats.lowCount} <75%` : `${classAttendanceStats.trackedCount} tracked`}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Leave Requests</span>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-lg font-semibold text-slate-900 tabular-nums">{classLeaves.length}</span>
            <span className={cn('text-xs font-medium', pendingLeavesCount > 0 ? 'text-amber-700' : 'text-slate-400')}>
              {pendingLeavesCount > 0 ? `${pendingLeavesCount} pending` : `${approvedLeavesCount} approved`}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Assignments</span>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-lg font-semibold text-slate-900 tabular-nums">{classAssignments.length}</span>
            <span className="text-xs text-slate-500 tabular-nums">
              {avgAssignmentSubmitPct !== null ? `${avgAssignmentSubmitPct}% avg` : '—'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-slate-500 block">Exam Average</span>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <span className="text-lg font-semibold text-slate-900 tabular-nums">
              {overallExamAvg !== null ? `${overallExamAvg}%` : '—'}
            </span>
            <span className="text-xs text-slate-400">{classExams.length} exam(s)</span>
          </div>
        </div>
      </div>

      {/* Section Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <Activity className="w-4 h-4 text-[#185adb]" />
          <span>Class Activity</span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          {[
            { key: 'attendance', label: 'Attendance' },
            { key: 'leaves', label: 'Leaves' },
            { key: 'assignments', label: 'Assignments' },
            { key: 'results', label: 'Results' },
            { key: 'timeline', label: 'Activity Feed' },
          ].map((item) => {
            const on = toggles[item.key as keyof typeof toggles];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setToggles((prev) => ({
                    ...prev,
                    [item.key]: !prev[item.key as keyof typeof toggles],
                  }))
                }
                className={cn(
                  'px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 cursor-pointer transition-colors',
                  on
                    ? 'bg-sky-50 border-[#185adb] text-[#185adb]'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                )}
              >
                <span
                  className={cn(
                    'w-3.5 h-3.5 rounded flex items-center justify-center border',
                    on ? 'bg-[#185adb] border-[#185adb] text-white' : 'bg-white border-slate-300'
                  )}
                >
                  {on && <Check className="w-2.5 h-2.5" />}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggleable Activity Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 text-xs">
        {toggles.leaves && (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <MailCheck className="w-4 h-4 text-[#185adb]" />
                <span>Leave Approvals ({filteredLeaves.length})</span>
              </div>
              <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLeaveFilter(f)}
                    className={cn(
                      'px-2 py-0.5 rounded-md font-medium capitalize cursor-pointer',
                      leaveFilter === f ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {filteredLeaves.length === 0 ? (
                <div className="py-8 text-center text-slate-400">No leave requests</div>
              ) : (
                filteredLeaves.map((lv) => (
                  <div key={lv.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 flex items-center gap-2 flex-wrap">
                        <span>{lv.applicant_name}</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase',
                            lv.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : lv.status === 'rejected'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                          )}
                        >
                          {lv.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {lv.leave_type || '—'} · {String(lv.start_date || '').slice(0, 10) || '—'} → {String(lv.end_date || '').slice(0, 10) || '—'} ({lv.days_count ?? '—'}d)
                      </div>
                    </div>
                    {lv.status === 'pending' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={leaveBusyId === lv.id}
                          onClick={() => handleLeaveDecision(lv.id, 'APPROVED')}
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-40"
                          title="Approve Leave"
                        >
                          {leaveBusyId === lv.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={leaveBusyId === lv.id}
                          onClick={() => handleLeaveDecision(lv.id, 'REJECTED')}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                          title="Reject Leave"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {toggles.assignments && (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <FileText className="w-4 h-4 text-[#185adb]" />
                <span>Assignments ({classAssignments.length})</span>
              </div>
              <span className="text-[11px] text-slate-500">Strength: {activeRosterStudents.length}</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {classAssignments.length === 0 ? (
                <div className="py-8 text-center text-slate-400">No assignments posted</div>
              ) : (
                classAssignments.map((a) => {
                  const submitted = Number(a.submitted_count || 0);
                  const total = Math.max(1, activeRosterStudents.length);
                  const pct = Math.min(100, Math.round((submitted / total) * 100));
                  return (
                    <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{a.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {a.subject || a.assignment_type || '—'} · Due {a.due_date ? String(a.due_date).slice(0, 10) : '—'}
                        </div>
                      </div>
                      <span className="font-mono font-semibold text-slate-700 shrink-0 tabular-nums">
                        {submitted}/{activeRosterStudents.length} ({pct}%)
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {toggles.attendance && (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CalendarCheck2 className="w-4 h-4 text-[#185adb]" />
                <span>Attendance Sessions</span>
              </div>
              <span className="text-[11px] text-slate-500">Recent {classAttendanceStats.dailyLogs.length} days</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {classAttendanceStats.dailyLogs.length === 0 ? (
                <div className="py-8 text-center text-slate-400">No attendance logged</div>
              ) : (
                classAttendanceStats.dailyLogs.map((row) => {
                  const rate = row.total > 0 ? Math.round((row.present / row.total) * 100) : 0;
                  return (
                    <div key={row.date} className="px-4 py-2 flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-slate-800">{row.date}</span>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="text-emerald-700 font-medium">{row.present}P</span>
                        <span className="text-rose-600 font-medium">{row.absent}A</span>
                        {row.leave > 0 && <span className="text-amber-700 font-medium">{row.leave}L</span>}
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono font-semibold text-slate-800">
                          {rate}%
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {toggles.results && (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Award className="w-4 h-4 text-[#185adb]" />
                <span>Exam Results ({examSummaries.length})</span>
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {examSummaries.length === 0 ? (
                <div className="py-8 text-center text-slate-400">No examinations mapped</div>
              ) : (
                examSummaries.map((ex) => (
                  <div key={ex.id} className="px-4 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{ex.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {ex.gradedRows} graded · {ex.status || '—'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-mono font-semibold text-slate-900">
                        {ex.avgPct !== null ? `${ex.avgPct}%` : '—'}
                      </div>
                      {ex.passRate !== null && (
                        <div className="text-[11px] text-emerald-700 font-medium">{ex.passRate}% pass</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Chronological Activity Feed */}
      {toggles.timeline && (
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden text-xs">
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center gap-2 font-semibold text-slate-900">
            <Filter className="w-3.5 h-3.5 text-[#185adb]" />
            <span>Activity Feed ({combinedTimeline.length})</span>
          </div>
          {combinedTimeline.length === 0 ? (
            <div className="py-8 text-center text-slate-400">No recorded activity</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {combinedTimeline.map((item) => (
                <div key={item.id} className="px-4 py-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium shrink-0">
                      {item.type}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.detail}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] text-[11px] font-medium">
                      {item.badge}
                    </span>
                    {item.date && (
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {String(item.date).slice(0, 10)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
