'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

type StudentAttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'UNMARKED';

interface StudentAttendanceRow {
  id: string;
  student_code: string;
  full_name: string;
  class_id?: string | null;
  class_grade?: string | null;
  section?: string | null;
  roll_number?: string | number | null;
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

export default function AttendanceModule() {
  const { institution } = useInstitution();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedClassId, setSelectedClassId] = useState('');
  const [entityTab, setEntityTab] = useState<'all' | 'students' | 'staff'>('all');
  const [classes, setClasses] = useState<any[]>([]);
  const [students, setStudents] = useState<StudentAttendanceRow[]>([]);
  const [staff, setStaff] = useState<StaffAttendanceRow[]>([]);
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
      fetchAttendance();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save attendance', 'error');
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const marked = students.filter((s) => s.status !== 'UNMARKED');
    const present = students.filter((s) => s.status === 'PRESENT' || s.status === 'LATE');
    const absent = students.filter((s) => s.status === 'ABSENT');
    const studentRate = marked.length > 0 ? `${Math.round((present.length / marked.length) * 100)}%` : '—';

    const onDuty = staff.filter((st) => st.status === 'ON_DUTY').length;
    const onLeave = staff.length - onDuty;
    const staffRate = staff.length > 0 ? `${Math.round((onDuty / staff.length) * 100)}%` : '—';

    return {
      studentRate,
      markedCount: marked.length,
      presentCount: present.length,
      absentCount: absent.length,
      unmarkedCount: students.length - marked.length,
      staffRate,
      onDuty,
      onLeave,
    };
  }, [students, staff]);

  const formatTimestamp = (iso?: string | null) => {
    if (!iso) return '— Not marked';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <ModulePageSkeleton
      title="Attendance Management"
      subtitle="Daily student attendance register and faculty leave status synchronized with PostgreSQL"
      primaryActionLabel={saving ? 'Saving...' : 'Save Attendance'}
      onPrimaryAction={handleSaveAttendance}
      searchPlaceholder="Search attendance records..."
      filterOptions={[]}
      stats={[
        {
          label: 'Student Rate',
          value: stats.studentRate,
          subtext:
            stats.markedCount > 0
              ? `${stats.presentCount} / ${stats.markedCount} marked present`
              : `${students.length} unmarked today`,
        },
        {
          label: 'Faculty On Duty',
          value: stats.staffRate,
          subtext: `${stats.onDuty} / ${staff.length} active (${stats.onLeave} on leave)`,
        },
        {
          label: 'Marked Absent',
          value: stats.absentCount.toString(),
          subtext: stats.unmarkedCount > 0 ? `${stats.unmarkedCount} pending roll call` : 'All students marked',
        },
        {
          label: 'Register Date',
          value: selectedDate,
          subtext: selectedClassId ? 'Filtered by class' : 'All active classes',
        },
      ]}
      columns={[]}
    >
      <div className="space-y-4">
        {/* Date, Class & Quick Actions Bar */}
        <div className="px-4 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#185adb]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none"
              />
            </div>

            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="h-8 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-medium"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.class_label || `${c.class_grade}-${c.section}`}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
              {(['all', 'students', 'staff'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setEntityTab(tab)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize cursor-pointer',
                    entityTab === tab ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {students.length > 0 && entityTab !== 'staff' && (
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark All Present</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchAttendance}
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Name &amp; ID</th>
                <th className="py-3 px-4">Class / Department</th>
                <th className="py-3 px-4">Recorded At</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#185adb] mb-2" />
                    <span>Loading attendance records...</span>
                  </td>
                </tr>
              ) : (
                <>
                  {entityTab !== 'staff' &&
                    students.map((s) => (
                      <tr key={`stu-${s.id}`} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-sky-50 text-[#185adb] border border-sky-100">
                            Student
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{s.full_name}</p>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {s.student_code} {s.roll_number ? `• Roll #${s.roll_number}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {s.class_grade ? `${s.class_grade}${s.section ? `-${s.section}` : ''}` : 'Unassigned'}
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-mono">
                          {formatTimestamp(s.marked_at)}
                        </td>
                        <td className="py-3 px-4">
                          {s.status === 'PRESENT' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Present
                            </span>
                          ) : s.status === 'ABSENT' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Absent
                            </span>
                          ) : s.status === 'LATE' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Late
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                              Unmarked
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleStudent(s.id)}
                            className={cn(
                              'px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors',
                              s.status === 'PRESENT'
                                ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 border-rose-200'
                                : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border-emerald-200'
                            )}
                          >
                            {s.status === 'PRESENT' ? 'Mark Absent' : 'Mark Present'}
                          </button>
                        </td>
                      </tr>
                    ))}

                  {entityTab !== 'students' &&
                    staff.map((st) => (
                      <tr key={`stf-${st.id}`} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
                            Faculty
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{st.full_name}</p>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {st.staff_code} {st.designation ? `• ${st.designation}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {st.department || 'Academic'}
                        </td>
                        <td className="py-3 px-4 text-slate-400 font-mono">
                          {st.status === 'ON_LEAVE' ? 'Approved Leave' : 'Leave Register'}
                        </td>
                        <td className="py-3 px-4">
                          {st.status === 'ON_LEAVE' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              On Leave ({st.leave_type || 'Leave'})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              On Duty
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link
                            href="/institution/leaves"
                            className="px-3 py-1 rounded-lg text-xs font-medium text-slate-600 hover:text-[#185adb] bg-slate-50 hover:bg-sky-50 border border-slate-200 inline-block"
                          >
                            Manage Leave
                          </Link>
                        </td>
                      </tr>
                    ))}

                  {students.length === 0 && staff.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        No active student or staff records found.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ModulePageSkeleton>
  );
}
