'use client';

import React from 'react';
import { Check, CheckCheck, ChevronDown, Loader2, Users } from 'lucide-react';

interface TeacherAttendanceTabProps {
  classes: any[];
  selectedAttendanceClass: string;
  setSelectedAttendanceClass: (cls: string) => void;
  attendanceDate: string;
  setAttendanceDate: (d: string) => void;
  selectedAttendancePeriod: string;
  setSelectedAttendancePeriod: (p: string) => void;
  filteredSchedules: any[];
  totalEnrolled: number;
  presentCount: number;
  absentCount: number;
  lateExcusedCount: number;
  attendanceStudents: any[];
  attendanceRoster: Record<string, string>;
  handleMarkAllPresent: () => void;
  handleSaveAttendance: () => void;
  attendanceSaving: boolean;
  attendanceSaved: boolean;
  handleToggleAttendance: (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => void;
}

export function TeacherAttendanceTab({
  classes,
  selectedAttendanceClass,
  setSelectedAttendanceClass,
  attendanceDate,
  setAttendanceDate,
  selectedAttendancePeriod,
  setSelectedAttendancePeriod,
  filteredSchedules,
  totalEnrolled,
  presentCount,
  absentCount,
  lateExcusedCount,
  attendanceStudents,
  attendanceRoster,
  handleMarkAllPresent,
  handleSaveAttendance,
  attendanceSaving,
  attendanceSaved,
  handleToggleAttendance,
}: TeacherAttendanceTabProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Select Class &amp; Section
          </label>
          <div className="relative">
            <select
              value={selectedAttendanceClass}
              onChange={(e) => setSelectedAttendanceClass(e.target.value)}
              className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer pr-9"
            >
              {classes.map((c) => {
                const formattedName = c.name.includes('—') ? c.name : c.name.replace('-', '—');
                return (
                  <option key={c.id} value={c.name}>
                    {formattedName}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Attendance Date
          </label>
          <div className="relative">
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="w-full px-3.5 py-2 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Period / Session
          </label>
          <div className="relative">
            <select
              value={selectedAttendancePeriod}
              onChange={(e) => setSelectedAttendancePeriod(e.target.value)}
              className="w-full appearance-none px-3.5 py-2.5 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer pr-9"
            >
              <option value="Full Day Morning Roll Call">Full Day Morning Roll Call</option>
              {filteredSchedules
                .filter((s: any) => !s.isBreak && !s.isFreePeriod)
                .map((s: any) => (
                  <option
                    key={s.id}
                    value={`Period ${s.periodNumber || 1} (${s.timeRange || s.startTime}) • ${s.subject || 'Class'}`}
                  >
                    Period {s.periodNumber || 1} ({s.timeRange || s.startTime}) •{' '}
                    {s.subject || 'Class'}
                  </option>
                ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 shadow-2xs">
          <span className="text-xs font-bold text-slate-500 block">Total Enrolled</span>
          <div className="text-3xl font-extrabold text-slate-900 mt-1 font-sans">
            {totalEnrolled}
          </div>
        </div>

        <div className="bg-emerald-50/40 border border-emerald-200/70 rounded-2xl p-4 shadow-2xs">
          <span className="text-xs font-bold text-emerald-700 block">Present</span>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1 font-sans">
            {presentCount}
          </div>
        </div>

        <div className="bg-rose-50/40 border border-rose-200/70 rounded-2xl p-4 shadow-2xs">
          <span className="text-xs font-bold text-rose-700 block">Absent</span>
          <div className="text-3xl font-extrabold text-rose-600 mt-1 font-sans">
            {absentCount}
          </div>
        </div>

        <div className="bg-amber-50/40 border border-amber-200/70 rounded-2xl p-4 shadow-2xs">
          <span className="text-xs font-bold text-amber-700 block">Late / Excused</span>
          <div className="text-3xl font-extrabold text-amber-600 mt-1 font-sans">
            {lateExcusedCount}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/90 shadow-sm transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Class Roll Call Roster
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {selectedAttendanceClass} • {selectedAttendancePeriod} • {attendanceDate}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Mark All Present</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAttendance}
              disabled={attendanceSaving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              {attendanceSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : attendanceSaved ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : null}
              <span>{attendanceSaved ? 'Saved to Database!' : 'Save Attendance'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-3 py-3 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
          <div className="col-span-2 sm:col-span-1 pl-1">ROLL</div>
          <div className="col-span-6 sm:col-span-7">STUDENT NAME</div>
          <div className="col-span-4 text-right pr-2">ATTENDANCE ACTION</div>
        </div>

        <div className="divide-y divide-slate-100">
          {attendanceStudents.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-xs font-semibold text-slate-700">No students enrolled</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                No student records found in the institutional_students database table for{' '}
                {selectedAttendanceClass}.
              </p>
            </div>
          ) : (
            attendanceStudents.map((s: any, idx: number) => {
              const status = attendanceRoster[s.id] || 'present';
              const rollFormatted = s.roll_number
                ? `#${String(s.roll_number).padStart(2, '0')}`
                : `#${String(idx + 1).padStart(2, '0')}`;
              const initial = s.full_name?.trim()?.charAt(0)?.toUpperCase() || 'S';

              return (
                <div
                  key={s.id}
                  className="grid grid-cols-12 gap-3 py-3 items-center hover:bg-slate-50/70 px-1 rounded-xl transition-colors"
                >
                  <div className="col-span-2 sm:col-span-1 pl-1 font-mono font-bold text-slate-800 text-xs sm:text-sm">
                    {rollFormatted}
                  </div>

                  <div className="col-span-6 sm:col-span-7 flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-blue-50 border border-blue-100 text-blue-600 font-bold text-xs sm:text-sm flex items-center justify-center flex-shrink-0 shadow-2xs">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 tracking-tight truncate">
                        {s.full_name}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {s.student_code}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-4 flex items-center justify-end pr-1">
                    <div className="bg-slate-100/90 border border-slate-200/80 rounded-full p-1 flex items-center gap-1 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleToggleAttendance(s.id, 'present')}
                        title="Present"
                        className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                          status === 'present'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        P
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleAttendance(s.id, 'absent')}
                        title="Absent"
                        className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                          status === 'absent'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        A
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleAttendance(s.id, 'late')}
                        title="Late"
                        className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                          status === 'late'
                            ? 'bg-amber-500 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        L
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleAttendance(s.id, 'excused')}
                        title="Excused"
                        className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                          status === 'excused'
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        E
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
