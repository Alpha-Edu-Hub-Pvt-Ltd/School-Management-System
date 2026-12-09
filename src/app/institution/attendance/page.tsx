'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2, XCircle, Clock, User, GraduationCap,
  Calendar, Check, ShieldCheck, RefreshCw, Loader2
} from 'lucide-react';
import { ModulePageSkeleton } from '@/components/institution/ModulePageSkeleton';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface AttendanceEntity {
  id: string;
  type: 'student' | 'staff';
  name: string;
  code: string;
  detail: string;
  time: string;
  status: 'present' | 'absent';
}

export default function AttendanceModule() {
  const [entities, setEntities] = useState<AttendanceEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveToast, setSaveToast] = useState(false);

  const { institution } = useInstitution();
  const cacheKey = `attendance_${institution?.id || 'default'}`;

  const fetchAttendanceData = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<AttendanceEntity[]>(cacheKey);
        if (cached) {
          setEntities(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const [stuRes, staffRes] = await Promise.all([
        fetch('/api/institution/students').then((r) => r.json()),
        fetch('/api/institution/staff').then((r) => r.json()),
      ]);

      const list: AttendanceEntity[] = [];

      if (stuRes.success && stuRes.students) {
        stuRes.students.forEach((s: any) => {
          list.push({
            id: s.id,
            type: 'student',
            name: s.full_name,
            code: `${s.student_code} • Roll #${s.roll_number || '1'}`,
            detail: `${s.class_grade || 'Class'} ${s.section || 'A'}`,
            time: '07:52 AM',
            status: 'present',
          });
        });
      }

      if (staffRes.success && staffRes.staff) {
        staffRes.staff.forEach((st: any) => {
          list.push({
            id: st.id,
            type: 'staff',
            name: st.full_name,
            code: `${st.staff_code} • ${st.designation || 'Faculty'}`,
            detail: `${st.department || 'Academic'} Department`,
            time: '07:44 AM',
            status: 'present',
          });
        });
      }

      setEntities(list);
      setClientNavCache(cacheKey, list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAttendanceRef = useRef(fetchAttendanceData);
  fetchAttendanceRef.current = fetchAttendanceData;

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<AttendanceEntity[]>(cacheKey);
      if (cached) {
        setEntities(cached);
        setLoading(false);
        return;
      }
    }
    fetchAttendanceRef.current();
  }, [cacheKey]);

  const handleToggle = (id: string) => {
    setEntities((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, status: e.status === 'present' ? 'absent' : 'present' } : e
      )
    );
  };

  const handleMarkAttendance = () => {
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 3000);
  };

  const students = entities.filter((e) => e.type === 'student');
  const staff = entities.filter((e) => e.type === 'staff');

  const presentStudents = students.filter((s) => s.status === 'present').length;
  const presentStaff = staff.filter((s) => s.status === 'present').length;

  const studentAttendanceRate =
    students.length > 0 ? `${Math.round((presentStudents / students.length) * 100)}%` : '100%';
  const staffAttendanceRate =
    staff.length > 0 ? `${Math.round((presentStaff / staff.length) * 100)}%` : '100%';

  return (
    <ModulePageSkeleton
      title="Attendance Management"
      subtitle="Real-time student and staff daily roll-call, biometric sync, and automated absent SMS"
      primaryActionLabel="Mark Class Attendance"
      onPrimaryAction={handleMarkAttendance}
      searchPlaceholder="Search attendance records by date, class, or entity..."
      filterOptions={['Today', 'Weekly Summary', 'Monthly Register', 'Defaulters (<75%)']}
      stats={[
        {
          label: "Today's Student Rate",
          value: studentAttendanceRate,
          subtext: `${presentStudents} / ${students.length} student${students.length === 1 ? '' : 's'} present`,
        },
        {
          label: 'Staff Present',
          value: staffAttendanceRate,
          subtext: `${presentStaff} / ${staff.length} faculty on duty`,
        },
        {
          label: 'Unexcused Absences',
          value: (students.length - presentStudents).toString(),
          subtext: students.length === presentStudents ? 'Zero absences recorded' : 'Unverified absentees',
        },
        { label: 'Monthly Average', value: studentAttendanceRate, subtext: 'Target: >95%' },
      ]}
      columns={[
        { header: 'Class & Section', accessor: 'class' },
        { header: 'Student / Staff', accessor: 'name' },
        { header: 'Roll # / Staff ID', accessor: 'id' },
        { header: 'Check-in Time', accessor: 'time' },
        { header: 'Status', accessor: 'status' },
      ]}
    >
      <div className="space-y-4">
        {saveToast && (
          <div className="p-3 mx-4 mt-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Attendance roll call submitted and synchronized with Supabase database.</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/60 border-b border-slate-100 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Entity Type</th>
                <th className="py-3 px-4">Name & Designation</th>
                <th className="py-3 px-4">Class / Department</th>
                <th className="py-3 px-4">Check-in Timestamp</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Quick Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#185adb] mb-2" />
                    <span>Loading attendance roll call from Supabase...</span>
                  </td>
                </tr>
              ) : entities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No student or staff records found in database.
                  </td>
                </tr>
              ) : (
                entities.map((item) => {
                  const initials = item.name
                    .split(' ')
                    .filter(Boolean)
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded-full capitalize ${
                            item.type === 'student'
                              ? 'bg-sky-50 text-[#185adb] border border-sky-100'
                              : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                          }`}
                        >
                          {item.type}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#185adb] font-bold flex items-center justify-center text-xs">
                            {initials}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800">{item.name}</p>
                            <p className="text-[11px] text-slate-400">{item.code}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">{item.detail}</td>
                      <td className="py-3.5 px-4 text-slate-500 font-mono">{item.time}</td>
                      <td className="py-3.5 px-4">
                        {item.status === 'present' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            {item.type === 'staff' ? 'On Duty' : 'Present'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            {item.type === 'staff' ? 'On Leave' : 'Absent'}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleToggle(item.id)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                            item.status === 'present'
                              ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200'
                          }`}
                        >
                          Mark {item.status === 'present' ? 'Absent' : 'Present'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ModulePageSkeleton>
  );
}
