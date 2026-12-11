'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
  Activity,
  Award,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  MailCheck,
  Printer,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildClassExportMatrix,
  ClassExportColumnConfig,
  DEFAULT_CLASS_EXPORT_COLUMNS,
  downloadClassExportPdf,
  downloadClassExportXlsx,
} from '@/lib/classExportUtils';

interface ClassActivityAndExportsTabProps {
  currentClass: any;
  institutionName?: string;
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
  institutionName,
  activeRosterStudents,
  examinations,
  studentExamMarks,
  studentLeaves,
  attendanceRecords,
  auditLogs,
  onRefresh,
  notify,
}: ClassActivityAndExportsTabProps) {
  // Toggle controls for Activity Panels
  const [toggles, setToggles] = useState({
    attendance: true,
    leaves: true,
    assignments: true,
    results: true,
    timeline: true,
  });
  const [leaveFilter, setLeaveFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [leaveBusyId, setLeaveBusyId] = useState<string | null>(null);

  // Export configurator state
  const [columns, setColumns] = useState<ClassExportColumnConfig>(DEFAULT_CLASS_EXPORT_COLUMNS);
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);

  const classLabel =
    currentClass?.class_label || `${currentClass?.class_grade || 'Class'}-${currentClass?.section || 'A'}`;
  const classStudentIds = useMemo(
    () => new Set(activeRosterStudents.map((s) => String(s.id))),
    [activeRosterStudents]
  );

  // Scope examinations relevant to this class (or show all if target_grades matches or has marks)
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

  // Keep selectedExamIds synced when switching classes
  useEffect(() => {
    setSelectedExamIds((prev) => {
      const validIds = prev.filter((id) => classExams.some((e) => String(e.id) === id));
      if (validIds.length > 0) return validIds;
      return classExams[0]?.id ? [String(classExams[0].id)] : [];
    });
  }, [currentClass?.id, classExams]);

  // 1. Class Leaves
  const classLeaves = useMemo(() => {
    return (studentLeaves || []).filter((lv) => classStudentIds.has(String(lv.student_id)));
  }, [studentLeaves, classStudentIds]);

  const filteredLeaves = useMemo(() => {
    if (leaveFilter === 'all') return classLeaves;
    return classLeaves.filter((lv) => String(lv.status || '').toLowerCase() === leaveFilter);
  }, [classLeaves, leaveFilter]);

  const pendingLeavesCount = classLeaves.filter((l) => l.status === 'pending').length;
  const approvedLeavesCount = classLeaves.filter((l) => l.status === 'approved').length;

  // 2. Class Average Attendance + Daily Log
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

  // 3. Assignments in this class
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

  // 4. Class Exam Summaries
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

  // 5. Combined chronological Activity Log
  const combinedTimeline = useMemo(() => {
    const items: Array<{ id: string; type: string; title: string; detail: string; date: string; badge: string }> = [];

    classLeaves.slice(0, 10).forEach((lv) => {
      items.push({
        id: `lv-${lv.id}`,
        type: 'Leave',
        title: `${lv.applicant_name || '—'} requested ${lv.leave_type || 'Leave'}`,
        detail: `${lv.days_count ?? '—'}d • ${lv.reason || '—'}`,
        date: lv.applied_at || lv.start_date || '',
        badge: lv.status ? String(lv.status).toUpperCase() : '—',
      });
    });

    classAssignments.slice(0, 10).forEach((a) => {
      items.push({
        id: `asg-${a.id}`,
        type: 'Assignment',
        title: `${a.subject || '—'}: ${a.title || '—'}`,
        detail: `${a.submitted_count || 0}/${activeRosterStudents.length} submitted • Due ${a.due_date ? String(a.due_date).slice(0, 10) : '—'}`,
        date: a.assigned_date || a.due_date || '',
        badge: a.status ? String(a.status).toUpperCase() : '—',
      });
    });

    classAttendanceStats.dailyLogs.slice(0, 5).forEach((att) => {
      const rate = att.total > 0 ? Math.round((att.present / att.total) * 100) : 0;
      items.push({
        id: `att-${att.date}`,
        type: 'Attendance',
        title: `Attendance logged (${att.date})`,
        detail: `${att.present} Present, ${att.absent} Absent, ${att.leave} Leave (${rate}%)`,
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

  // Leave approval handler
  const handleLeaveDecision = async (leaveId: string, nextStatus: 'APPROVED' | 'REJECTED') => {
    try {
      setLeaveBusyId(leaveId);
      const res = await fetch('/api/institution/leaves', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: leaveId,
          status: nextStatus,
          remarks: `Reviewed from ${classLabel} Activity Hub`,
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

  // Export matrix preview + downloads
  const exportMatrix = useMemo(
    () =>
      buildClassExportMatrix({
        students: activeRosterStudents,
        classLabel,
        assignmentsCount: classAssignments.length,
        columns,
        selectedExamIds,
        examinations: classExams,
        studentExamMarks,
      }),
    [activeRosterStudents, classLabel, classAssignments.length, columns, selectedExamIds, classExams, studentExamMarks]
  );

  const toggleCol = (key: keyof ClassExportColumnConfig) => {
    setColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (preset: 'minimal' | 'attendance' | 'directory' | 'results') => {
    if (preset === 'minimal') {
      setColumns((prev) => ({
        roll_number: true,
        full_name: true,
        student_code: false,
        class_section: false,
        student_email: false,
        gender: false,
        parent_name: false,
        parent_phone: false,
        attendance_pct: false,
        attendance_days: false,
        assignments_attempted: false,
        fee_status: false,
        include_results: false,
        result_total_marks: false,
        result_percentage: false,
        result_grade_pass: false,
        result_rank: false,
        result_subject_wise: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'attendance') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        attendance_pct: true,
        attendance_days: true,
        assignments_attempted: false,
        include_results: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'directory') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        class_section: true,
        student_email: true,
        gender: true,
        parent_name: true,
        parent_phone: true,
        attendance_pct: true,
        assignments_attempted: true,
        fee_status: true,
        include_results: false,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    } else if (preset === 'results') {
      setColumns((prev) => ({
        ...DEFAULT_CLASS_EXPORT_COLUMNS,
        roll_number: true,
        full_name: true,
        student_code: true,
        attendance_pct: true,
        assignments_attempted: false,
        include_results: true,
        result_total_marks: true,
        result_percentage: true,
        result_grade_pass: true,
        result_rank: true,
        result_subject_wise: true,
        extra_empty_columns: prev.extra_empty_columns || 0,
        extra_empty_labels: prev.extra_empty_labels || [],
      }));
    }
  };

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* GROUP 1: CLASS ACTIVITY LOG TOGGLES & LIVE INSIGHTS               */}
      {/* ================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Class Activity &amp; Pulse</h3>
              <p className="text-[11px] text-slate-500">
                Toggle sections to monitor attendance, leave approvals, assignments, and exam activity
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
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
                      : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-white'
                  )}
                >
                  <span
                    className={cn(
                      'w-3.5 h-3.5 rounded flex items-center justify-center border text-[9px]',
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

        {/* 4 Summary KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-[10px] font-semibold text-slate-400 uppercase">Avg Attendance</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {classAttendanceStats.avgPct !== null ? `${classAttendanceStats.avgPct}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-500">
              {classAttendanceStats.lowCount > 0
                ? `${classAttendanceStats.lowCount} student(s) < 75%`
                : `${classAttendanceStats.trackedCount} tracked`}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-[10px] font-semibold text-slate-400 uppercase">Leave Requests</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">{classLeaves.length}</div>
            <div className="text-[11px] text-slate-500">
              {pendingLeavesCount > 0 ? (
                <span className="text-amber-700 font-semibold">{pendingLeavesCount} pending approval</span>
              ) : (
                `${approvedLeavesCount} approved`
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-[10px] font-semibold text-slate-400 uppercase">Assignments</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">{classAssignments.length}</div>
            <div className="text-[11px] text-slate-500">
              {avgAssignmentSubmitPct !== null ? `${avgAssignmentSubmitPct}% avg submission` : 'No submissions yet'}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-[10px] font-semibold text-slate-400 uppercase">Exam Average</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {overallExamAvg !== null ? `${overallExamAvg}%` : '—'}
            </div>
            <div className="text-[11px] text-slate-500">Across {classExams.length} exam(s)</div>
          </div>
        </div>

        {/* Toggleable Activity Modules */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Leave Approvals Card */}
          {toggles.leaves && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <MailCheck className="w-4 h-4 text-[#185adb]" />
                  <span>Leave Approvals ({filteredLeaves.length})</span>
                </div>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[10px]">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setLeaveFilter(f)}
                      className={cn(
                        'px-2 py-0.5 rounded-md font-semibold capitalize cursor-pointer',
                        leaveFilter === f ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {filteredLeaves.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">No student leaves matching filter.</div>
                ) : (
                  filteredLeaves.map((lv) => (
                    <div key={lv.id} className="p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                          <span>{lv.applicant_name}</span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border',
                              lv.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : lv.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            )}
                          >
                            {lv.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {lv.leave_type || '—'} • {String(lv.start_date || '').slice(0, 10) || '—'} → {String(lv.end_date || '').slice(0, 10) || '—'} ({lv.days_count ?? '—'}d)
                        </div>
                        {lv.reason && <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">{lv.reason}</div>}
                      </div>
                      {lv.status === 'pending' && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={leaveBusyId === lv.id}
                            onClick={() => handleLeaveDecision(lv.id, 'APPROVED')}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 cursor-pointer disabled:opacity-40"
                            title="Approve Leave"
                          >
                            {leaveBusyId === lv.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={leaveBusyId === lv.id}
                            onClick={() => handleLeaveDecision(lv.id, 'REJECTED')}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-40"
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

          {/* Assignments Upload & Submissions Card */}
          {toggles.assignments && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <FileText className="w-4 h-4 text-[#185adb]" />
                  <span>Assignments Posted ({classAssignments.length})</span>
                </div>
                <span className="text-[10px] text-slate-500">Class strength: {activeRosterStudents.length}</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {classAssignments.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">No assignments posted to this class yet.</div>
                ) : (
                  classAssignments.map((a) => {
                    const submitted = Number(a.submitted_count || 0);
                    const total = Math.max(1, activeRosterStudents.length);
                    const pct = Math.min(100, Math.round((submitted / total) * 100));
                    return (
                      <div key={a.id} className="p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">{a.title}</span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-[#185adb] text-[10px] font-semibold shrink-0">
                            {a.subject || a.assignment_type || '—'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>Due {a.due_date ? String(a.due_date).slice(0, 10) : '—'} • Max {a.max_marks ?? '—'}</span>
                          <span className="font-mono font-semibold text-slate-700">
                            {submitted}/{activeRosterStudents.length} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#185adb] rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Daily Attendance Breakdown */}
          {toggles.attendance && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <CalendarCheck2 className="w-4 h-4 text-[#185adb]" />
                  <span>Daily Attendance Sessions</span>
                </div>
                <span className="text-[10px] text-slate-500">Recent {classAttendanceStats.dailyLogs.length} days</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {classAttendanceStats.dailyLogs.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">No attendance marked for this class yet.</div>
                ) : (
                  classAttendanceStats.dailyLogs.map((row) => {
                    const rate = row.total > 0 ? Math.round((row.present / row.total) * 100) : 0;
                    return (
                      <div key={row.date} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-800">{row.date}</span>
                        <div className="flex items-center gap-3 text-[11px]">
                          <span className="text-emerald-700 font-medium">{row.present}P</span>
                          <span className="text-rose-600 font-medium">{row.absent}A</span>
                          {row.leave > 0 && <span className="text-amber-700 font-medium">{row.leave}L</span>}
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 font-mono font-bold text-slate-800">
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

          {/* Exam Results Snapshot */}
          {toggles.results && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <Award className="w-4 h-4 text-[#185adb]" />
                  <span>Class Results Snapshot</span>
                </div>
                <span className="text-[10px] text-slate-500">{examSummaries.length} exam(s)</span>
              </div>
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {examSummaries.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">No examinations mapped to this class yet.</div>
                ) : (
                  examSummaries.map((ex) => (
                    <div key={ex.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{ex.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {ex.gradedRows} graded entries • Status: {ex.status || '—'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-slate-900">
                          {ex.avgPct !== null ? `${ex.avgPct}% avg` : '—'}
                        </div>
                        {ex.passRate !== null && (
                          <div className="text-[10px] text-emerald-700 font-medium">{ex.passRate}% pass rate</div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Chronological Class Timeline */}
        {toggles.timeline && (
          <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Filter className="w-3.5 h-3.5 text-[#185adb]" />
                <span>Chronological Activity Feed ({combinedTimeline.length})</span>
              </div>
            </div>
            {combinedTimeline.length === 0 ? (
              <div className="py-8 text-center text-slate-400">No recorded class activity yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {combinedTimeline.map((item) => (
                  <div key={item.id} className="px-4 py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold shrink-0">
                        {item.type}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{item.detail}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#185adb] text-[10px] font-semibold">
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

      {/* ================================================================= */}
      {/* GROUP 2: CUSTOM CLASS ROSTER & RESULTS EXPORTER (EXCEL / PDF)     */}
      {/* ================================================================= */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Export Class Sheet &amp; Results Builder</h3>
              <p className="text-[11px] text-slate-500">
                Choose exact columns (even just Name &amp; Roll No.) and optional Exam Result metrics, then download Excel or PDF.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-semibold text-slate-400 uppercase mr-1 flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" /> Presets:
            </span>
            {[
              { id: 'minimal', label: 'Roll & Name Only' },
              { id: 'attendance', label: 'Attendance Sheet' },
              { id: 'directory', label: 'Full Roster' },
              { id: 'results', label: 'Result Sheet' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as any)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#185adb] text-slate-700 text-[11px] font-medium cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Column & Result Configurator */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Group A: Student Identity */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
              1. Student Identity Columns
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: 'roll_number', label: 'Roll Number' },
                  { key: 'full_name', label: 'Student Name' },
                  { key: 'student_code', label: 'Reg / Code' },
                  { key: 'class_section', label: 'Class & Section' },
                  { key: 'student_email', label: 'Email' },
                  { key: 'gender', label: 'Gender' },
                  { key: 'parent_name', label: 'Parent Name' },
                  { key: 'parent_phone', label: 'Parent Phone' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-slate-200/80 hover:border-sky-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={columns[item.key]}
                    onChange={() => toggleCol(item.key)}
                    className="rounded border-slate-300 text-[#185adb]"
                  />
                  <span className="text-[11px] font-medium text-slate-700 truncate">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Group B: Daily Telemetry & Fees */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
              2. Attendance, Tasks &amp; Fees
            </div>
            <div className="space-y-1.5">
              {(
                [
                  { key: 'attendance_pct', label: 'Average Attendance (%)' },
                  { key: 'attendance_days', label: 'Present / Total Days' },
                  { key: 'assignments_attempted', label: 'Assignments Submitted / Total' },
                  { key: 'fee_status', label: 'Fee Status & Due (₹)' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 hover:border-sky-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={columns[item.key]}
                    onChange={() => toggleCol(item.key)}
                    className="rounded border-slate-300 text-[#185adb]"
                  />
                  <span className="text-[11px] font-medium text-slate-700">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Group C: Exam Results Selector */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wide">
                3. Results &amp; Exam Data
              </span>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#185adb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={columns.include_results}
                  onChange={() => toggleCol('include_results')}
                  className="rounded border-slate-300 text-[#185adb]"
                />
                <span>Include Results</span>
              </label>
            </div>

            {columns.include_results ? (
              <div className="space-y-2">
                <div>
                  <div className="text-[10px] font-semibold text-slate-500 mb-1">Which Exam(s)?</div>
                  {classExams.length === 0 ? (
                    <div className="text-[11px] text-slate-400 italic bg-white px-2.5 py-2 rounded-lg border border-slate-200">
                      No exams created for this class yet.
                    </div>
                  ) : (
                    <div className="max-h-24 overflow-y-auto space-y-1">
                      {classExams.map((ex) => {
                        const checked = selectedExamIds.includes(String(ex.id));
                        return (
                          <label
                            key={ex.id}
                            className="flex items-center gap-2 px-2 py-1 rounded-lg bg-white border border-slate-200/80 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const eid = String(ex.id);
                                setSelectedExamIds((prev) =>
                                  prev.includes(eid) ? prev.filter((x) => x !== eid) : [...prev, eid]
                                );
                              }}
                              className="rounded border-slate-300 text-[#185adb]"
                            />
                            <span className="text-[11px] font-medium text-slate-700 truncate">{ex.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[10px] font-semibold text-slate-500 mb-1">Which Result Fields?</div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { key: 'result_total_marks', label: 'Obt / Max Marks' },
                        { key: 'result_percentage', label: 'Percentage %' },
                        { key: 'result_grade_pass', label: 'Grade & Pass/Fail' },
                        { key: 'result_rank', label: 'Class Rank' },
                        { key: 'result_subject_wise', label: 'Subject-wise Marks' },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200/80 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={columns[item.key]}
                          onChange={() => toggleCol(item.key)}
                          className="rounded border-slate-300 text-[#185adb]"
                        />
                        <span className="text-[10px] font-medium text-slate-700 truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 bg-white rounded-lg p-2.5 border border-slate-200/80">
                Enable <strong>Include Results</strong> above to pick specific exams and append total marks, percentage, grades, rank, or subject-wise scores.
              </p>
            )}
          </div>
        </div>

        {/* Group 4: Extra Empty Custom Columns Slider */}
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                <span>4. Extra Empty Columns</span>
                <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-[#185adb] font-mono text-[10px] font-bold">
                  +{columns.extra_empty_columns || 0} Column{(columns.extra_empty_columns || 0) === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Slide to append blank columns (e.g. Signature, Practical, Notes, Checkoff) to Excel &amp; PDF exports.
              </p>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-64">
              <span className="text-[10px] font-mono text-slate-400">0</span>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={columns.extra_empty_columns || 0}
                onChange={(e) => {
                  const nextCount = Number(e.target.value) || 0;
                  setColumns((prev) => ({
                    ...prev,
                    extra_empty_columns: nextCount,
                  }));
                }}
                aria-label="Extra empty columns slider"
                className="flex-1 accent-[#185adb] cursor-pointer"
              />
              <span className="text-[10px] font-mono text-slate-400">8</span>
            </div>
          </div>

          {(columns.extra_empty_columns || 0) > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70">
              {Array.from({ length: columns.extra_empty_columns || 0 }, (_, idx) => (
                <input
                  key={idx}
                  type="text"
                  placeholder={`Empty Col ${idx + 1} header (optional)`}
                  value={columns.extra_empty_labels?.[idx] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setColumns((prev) => {
                      const nextLabels = [...(prev.extra_empty_labels || [])];
                      nextLabels[idx] = val;
                      return { ...prev, extra_empty_labels: nextLabels };
                    });
                  }}
                  className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-700 focus:outline-none focus:border-[#185adb]"
                />
              ))}
            </div>
          )}
        </div>

        {/* Live Column Preview + Download Actions */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700">
              Live Export Preview • {activeRosterStudents.length} student(s) × {exportMatrix.headers.length} column(s)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={activeRosterStudents.length === 0}
                onClick={() => {
                  downloadClassExportXlsx({
                    exportData: exportMatrix,
                    classLabel,
                    institutionName,
                  });
                  notify(`Downloaded ${classLabel} Excel sheet`);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                disabled={activeRosterStudents.length === 0}
                onClick={() => {
                  downloadClassExportPdf({
                    exportData: exportMatrix,
                    classLabel,
                    institutionName,
                    subtitle: `${activeRosterStudents.length} Students • ${exportMatrix.headers.length} Selected Columns`,
                  });
                }}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Download / Print PDF</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-60">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
                <tr>
                  {exportMatrix.headers.map((hdr, hIdx) => (
                    <th key={`${hdr}-${hIdx}`} className="px-3 py-2 whitespace-nowrap border-r border-slate-100 last:border-r-0 min-w-[90px]">
                      {hdr || <span className="text-slate-300 italic font-normal">(Empty)</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exportMatrix.matrix.length === 0 ? (
                  <tr>
                    <td colSpan={exportMatrix.headers.length} className="py-8 text-center text-slate-400">
                      No active students in {classLabel} to export.
                    </td>
                  </tr>
                ) : (
                  exportMatrix.matrix.slice(0, 8).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 whitespace-nowrap border-r border-slate-100 last:border-r-0 text-slate-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {exportMatrix.matrix.length > 8 && (
            <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-500">
              Showing first 8 of {exportMatrix.matrix.length} rows — full class downloads in Excel / PDF.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
