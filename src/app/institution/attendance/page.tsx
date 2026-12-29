'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

type StudentAttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'UNMARKED';

interface StudentAttendanceRow {
  id: string;
  student_code: string;
  full_name: string;
  class_id?: string | null;
  class_grade?: string | null;
  section?: string | null;
  roll_number?: string | number | null;
  attendance_percentage?: number | null;
  status: StudentAttendanceStatus;
  marked_at?: string | null;
}

interface StaffAttendanceRow {
  id: string;
  staff_code: string;
  full_name: string;
  designation?: string | null;
  department?: string | null;
  status: 'ON_DUTY' | 'ON_LEAVE';
  leave_type?: string | null;
}

interface ClassMatrixRow {
  classId: string | null;
  classLabel: string;
  classGrade: string;
  section: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  unmarkedCount: number;
  markedCount: number;
  rate: number | null;
}

interface TrendPoint {
  period: string;
  classGrade: string;
  present: number;
  total: number;
}

export default function AttendanceModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedClassId, setSelectedClassId] = useState('');
  const [activeView, setActiveView] = useState<'matrix' | 'history' | 'register' | 'faculty'>('matrix');
  const [historyGranularity, setHistoryGranularity] = useState<'daily' | 'monthly'>('monthly');
  const [selectedStandard, setSelectedStandard] = useState<string>('ALL');
  const [registerSearch, setRegisterSearch] = useState('');

  const [classes, setClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<StudentAttendanceRow[]>([]);
  const [staff, setStaff] = useState<StaffAttendanceRow[]>([]);
  const [classMatrix, setClassMatrix] = useState<ClassMatrixRow[]>([]);
  const [lowAttendanceStudents, setLowAttendanceStudents] = useState<StudentAttendanceRow[]>([]);
  const [trends, setTrends] = useState<{ monthly: TrendPoint[]; daily: TrendPoint[] }>({
    monthly: [],
    daily: [],
  });
  const [summary, setSummary] = useState<any>({
    totalStudents: 0,
    markedStudents: 0,
    presentStudents: 0,
    absentStudents: 0,
    unmarkedStudents: 0,
    studentAttendanceRate: null,
    totalStaff: 0,
    staffOnDuty: 0,
    staffOnLeave: 0,
    staffAttendanceRate: null,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ date: selectedDate });
      if (selectedClassId) params.set('class_id', selectedClassId);
      const res = await fetch(`/api/institution/attendance?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load attendance');
      }
      setClasses(data.classes || []);
      setStudents(data.students || []);
      setStaff(data.staff || []);
      setClassMatrix(data.classMatrix || []);
      setLowAttendanceStudents(data.lowAttendanceStudents || []);
      setTrends(data.trends || { monthly: [], daily: [] });
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load attendance', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchRef = useRef(fetchAttendance);
  fetchRef.current = fetchAttendance;

  useEffect(() => {
    fetchRef.current();
  }, [institution?.id, selectedDate, selectedClassId]);

  const handleToggleStudent = (id: string) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextStatus: StudentAttendanceStatus =
          s.status === 'PRESENT' ? 'ABSENT' : 'PRESENT';
        return { ...s, status: nextStatus };
      })
    );
  };

  const handleMarkAllPresent = () => {
    setStudents((prev) => prev.map((s) => ({ ...s, status: 'PRESENT' })));
  };

  const handleSaveAttendance = async () => {
    const recordsToSave = students
      .filter((s) => s.status !== 'UNMARKED')
      .map((s) => ({
        student_id: s.id,
        student_code: s.student_code,
        class_id: s.class_id || null,
        status: s.status,
      }));

    if (recordsToSave.length === 0) {
      showToast('Mark at least one student (or click Mark All Present) before saving.', 'error');
      return;
    }

    try {
      setSaving(true);
      const res = await fetch('/api/institution/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          records: recordsToSave,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save attendance');
      }
      showToast(data.message || 'Attendance saved', 'success');
      await fetchAttendance();
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Student Code', 'Full Name', 'Class', 'Section', 'Roll #', 'Date', 'Status', 'Overall %'];
    const rows = students.map((s) => [
      s.student_code,
      `"${String(s.full_name || '').replace(/"/g, '""')}"`,
      s.class_grade || '',
      s.section || '',
      s.roll_number ?? '',
      selectedDate,
      s.status,
      s.attendance_percentage ?? '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Unique standards (e.g. Class 8, Class 9, Class 10)
  const standardsList = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (c.class_grade) set.add(String(c.class_grade).trim());
    });
    trends.monthly.forEach((t) => {
      if (t.classGrade && t.classGrade !== 'Unassigned') set.add(t.classGrade);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [classes, trends.monthly]);

  // Aggregated chart series for selected standard & granularity
  const chartSeries = useMemo(() => {
    const raw = historyGranularity === 'monthly' ? trends.monthly : trends.daily;
    const map = new Map<string, { period: string; label: string; present: number; total: number }>();

    if (historyGranularity === 'monthly') {
      const now = new Date();
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-IN', { month: 'short' });
        map.set(key, { period: key, label, present: 0, total: 0 });
      }
    }

    for (const pt of raw) {
      if (selectedStandard !== 'ALL' && pt.classGrade !== selectedStandard) continue;
      if (!map.has(pt.period)) {
        const d = new Date(pt.period);
        const label = Number.isNaN(d.getTime())
          ? pt.period
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        map.set(pt.period, { period: pt.period, label, present: 0, total: 0 });
      }
      const bucket = map.get(pt.period)!;
      bucket.present += pt.present;
      bucket.total += pt.total;
    }

    return Array.from(map.values()).map((b) => ({
      ...b,
      pct: b.total > 0 ? Math.round((b.present / b.total) * 100) : 0,
    }));
  }, [trends, historyGranularity, selectedStandard]);

  // Standard-by-Standard overall comparison for the selected granularity
  const standardComparison = useMemo(() => {
    const raw = historyGranularity === 'monthly' ? trends.monthly : trends.daily;
    const map = new Map<string, { standard: string; present: number; total: number }>();
    for (const pt of raw) {
      if (!pt.classGrade || pt.classGrade === 'Unassigned') continue;
      if (!map.has(pt.classGrade)) {
        map.set(pt.classGrade, { standard: pt.classGrade, present: 0, total: 0 });
      }
      const entry = map.get(pt.classGrade)!;
      entry.present += pt.present;
      entry.total += pt.total;
    }
    return Array.from(map.values())
      .map((s) => ({
        ...s,
        pct: s.total > 0 ? Math.round((s.present / s.total) * 100) : 0,
      }))
      .sort((a, b) => a.standard.localeCompare(b.standard, undefined, { numeric: true }));
  }, [trends, historyGranularity]);

  const filteredRegisterStudents = useMemo(() => {
    const q = registerSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        String(s.class_grade || '').toLowerCase().includes(q)
    );
  }, [students, registerSearch]);

  return (
    <div className="space-y-5 pb-16 max-w-7xl mx-auto">
      {/* 1. Overall Today Average & KPI Containers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Today&apos;s Average</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-1.5 font-mono">
            {summary.studentAttendanceRate !== null ? `${summary.studentAttendanceRate}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.markedStudents} of {summary.totalStudents} marked
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-sky-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Present Today</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 font-mono">
            {summary.presentStudents}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Across {classMatrix.length} active class(es)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-rose-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Absent &amp; Unmarked</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
              <XCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1.5 font-mono">
            {summary.absentStudents}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.unmarkedStudents} unmarked today
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Faculty On Duty</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <ClipboardCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 font-mono">
            {summary.staffOnDuty}/{summary.totalStaff}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.staffOnLeave} approved leave
          </div>
        </div>
      </div>

      {/* 2. Toolbar: Navigation Tabs + Date & Export */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'matrix', label: 'Class Matrix', icon: LayoutGrid },
            { id: 'history', label: 'History & Trends', icon: BarChart3 },
            { id: 'register', label: 'Roll Call Register', icon: ClipboardCheck },
            { id: 'faculty', label: `Faculty (${staff.length})`, icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveView(t.id as any)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap',
                  activeView === t.id ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => fetchAttendance()}
            className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* VIEW 1: CLASS-BY-CLASS ATTENDANCE MATRIX                  */}
      {/* ========================================================= */}
      {activeView === 'matrix' && (
        <div className="space-y-5">
          {loading && classMatrix.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#185adb]" />
              <span>Loading class matrix...</span>
            </div>
          ) : classMatrix.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-12 text-center text-xs text-slate-400">
              No active classes found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {classMatrix.map((c) => {
                const presentPct = c.totalStudents > 0 ? Math.round((c.presentCount / c.totalStudents) * 100) : 0;
                const absentPct = c.totalStudents > 0 ? Math.round((c.absentCount / c.totalStudents) * 100) : 0;
                return (
                  <div
                    key={c.classId || c.classLabel}
                    onClick={() => {
                      if (c.classId) setSelectedClassId(c.classId);
                      setActiveView('register');
                    }}
                    className="bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:shadow-md transition-all cursor-pointer space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{c.classLabel}</h3>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {c.totalStudents} Enrolled
                        </span>
                      </div>
                      <span
                        className={cn(
                          'px-2.5 py-1 rounded-full text-xs font-mono font-bold border',
                          c.rate === null
                            ? 'bg-slate-50 text-slate-500 border-slate-200'
                            : c.rate >= 85
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : c.rate >= 70
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        )}
                      >
                        {c.rate !== null ? `${c.rate}%` : 'Unmarked'}
                      </span>
                    </div>

                    {/* 3-Cell Matrix: Present / Absent / Unmarked */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 py-2">
                        <div className="text-sm font-bold font-mono text-emerald-700">{c.presentCount}</div>
                        <div className="text-[10px] font-semibold text-emerald-600 uppercase">Present</div>
                      </div>
                      <div className="rounded-xl bg-rose-50/70 border border-rose-100 py-2">
                        <div className="text-sm font-bold font-mono text-rose-700">{c.absentCount}</div>
                        <div className="text-[10px] font-semibold text-rose-600 uppercase">Absent</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 py-2">
                        <div className="text-sm font-bold font-mono text-slate-700">{c.unmarkedCount}</div>
                        <div className="text-[10px] font-semibold text-slate-500 uppercase">Unmarked</div>
                      </div>
                    </div>

                    {/* Proportional Bar */}
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex">
                      <div className="bg-emerald-500 h-full" style={{ width: `${presentPct}%` }} />
                      <div className="bg-rose-500 h-full" style={{ width: `${absentPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Low Attendance Watchlist */}
          {lowAttendanceStudents.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200/80 overflow-hidden">
              <div className="px-5 py-3 bg-amber-50/60 border-b border-amber-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Below 75% Attendance Watchlist ({lowAttendanceStudents.length})</span>
                </div>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {lowAttendanceStudents.map((stu) => (
                  <div key={stu.id} className="px-5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-slate-900">{stu.full_name}</span>
                      <span className="ml-2 font-mono text-[11px] text-slate-400">
                        {stu.student_code} • {stu.class_grade}{stu.section ? `-${stu.section}` : ''}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      {stu.attendance_percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: MONTHLY & YEARLY HISTORY BY STANDARD              */}
      {/* ========================================================= */}
      {activeView === 'history' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedStandard('ALL')}
                  className={cn(
                    'px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border',
                    selectedStandard === 'ALL'
                      ? 'bg-[#185adb] text-white border-[#185adb]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  )}
                >
                  All Standards
                </button>
                {standardsList.map((std) => (
                  <button
                    key={std}
                    type="button"
                    onClick={() => setSelectedStandard(std)}
                    className={cn(
                      'px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer border',
                      selectedStandard === std
                        ? 'bg-[#185adb] text-white border-[#185adb]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    )}
                  >
                    {std} (Whole)
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setHistoryGranularity('daily')}
                  className={cn(
                    'px-3 py-1 rounded-md font-semibold cursor-pointer',
                    historyGranularity === 'daily' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  )}
                >
                  30 Days
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryGranularity('monthly')}
                  className={cn(
                    'px-3 py-1 rounded-md font-semibold cursor-pointer',
                    historyGranularity === 'monthly' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  )}
                >
                  12 Months (Year)
                </button>
              </div>
            </div>

            {/* Attendance History Bar Graph */}
            {chartSeries.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No historical attendance records found for this filter.
              </div>
            ) : (
              <div className="pt-2">
                <div className="flex items-end gap-2 h-52 border-b border-slate-100 pb-3 overflow-x-auto">
                  {chartSeries.map((pt) => (
                    <div
                      key={pt.period}
                      className="flex-1 min-w-[28px] flex flex-col items-center justify-end h-full gap-1.5 group"
                    >
                      <span className="text-[10px] font-mono font-bold text-slate-600 opacity-80 group-hover:opacity-100">
                        {pt.total > 0 ? `${pt.pct}%` : ''}
                      </span>
                      <div className="w-full flex items-end justify-center flex-1">
                        <div
                          title={`${pt.label}: ${pt.pct}% (${pt.present}/${pt.total})`}
                          style={{ height: `${Math.max(pt.total > 0 ? 8 : 2, pt.pct)}%` }}
                          className={cn(
                            'w-5 sm:w-7 rounded-t-lg transition-all',
                            pt.total === 0
                              ? 'bg-slate-100'
                              : pt.pct >= 85
                              ? 'bg-emerald-500'
                              : pt.pct >= 70
                              ? 'bg-[#185adb]'
                              : 'bg-rose-500'
                          )}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                        {pt.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Standard-by-Standard Comparison */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Standard-Wise Attendance Comparison ({historyGranularity === 'monthly' ? 'Yearly' : 'Last 30 Days'})
            </h3>
            {standardComparison.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">No standard-level attendance data yet.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {standardComparison.map((std) => (
                  <div key={std.standard} className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{std.standard} (Whole)</span>
                      <span className="font-mono font-bold text-[#185adb]">{std.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          std.pct >= 85 ? 'bg-emerald-500' : std.pct >= 70 ? 'bg-[#185adb]' : 'bg-rose-500'
                        )}
                        style={{ width: `${std.pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {std.present.toLocaleString('en-IN')} / {std.total.toLocaleString('en-IN')} present marks
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: INTERACTIVE ROLL CALL REGISTER                    */}
      {/* ========================================================= */}
      {activeView === 'register' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.class_label || `${c.class_grade}-${c.section}`}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={registerSearch}
                  onChange={(e) => setRegisterSearch(e.target.value)}
                  placeholder="Search student..."
                  className="h-9 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-xs w-48 focus:outline-none focus:border-[#185adb]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="h-9 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={saving}
                className="h-9 px-4 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{saving ? 'Saving...' : 'Save Attendance'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Class</th>
                  <th className="py-2.5 px-4">Roll #</th>
                  <th className="py-2.5 px-4">Overall %</th>
                  <th className="py-2.5 px-4 text-right">Today ({selectedDate})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRegisterStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No students found.
                    </td>
                  </tr>
                ) : (
                  filteredRegisterStudents.map((stu) => (
                    <tr key={stu.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{stu.full_name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{stu.student_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 font-medium">
                        {stu.class_grade || '—'}{stu.section ? `-${stu.section}` : ''}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{stu.roll_number ?? '—'}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-700">
                        {stu.attendance_percentage != null ? `${stu.attendance_percentage}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleStudent(stu.id)}
                          className={cn(
                            'px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors',
                            stu.status === 'PRESENT' || stu.status === 'LATE' || stu.status === 'EXCUSED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : stu.status === 'ABSENT'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-[#185adb]'
                          )}
                        >
                          {stu.status === 'UNMARKED' ? 'Mark Present' : stu.status}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 4: FACULTY ON-DUTY / LEAVE REGISTER                  */}
      {/* ========================================================= */}
      {activeView === 'faculty' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase bg-slate-50/70">
                  <th className="py-2.5 px-4">Faculty Member</th>
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Department / Role</th>
                  <th className="py-2.5 px-4 text-right">Status ({selectedDate})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      No active faculty found.
                    </td>
                  </tr>
                ) : (
                  staff.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{st.full_name}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{st.staff_code}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {st.department || 'General'} • {st.designation || 'Faculty'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border',
                            st.status === 'ON_DUTY'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          )}
                        >
                          {st.status === 'ON_DUTY' ? 'On Duty' : `On Leave (${st.leave_type || 'Approved'})`}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
