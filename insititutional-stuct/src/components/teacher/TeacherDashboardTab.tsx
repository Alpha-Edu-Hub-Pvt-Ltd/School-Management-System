'use client';

import React from 'react';
import {
  Award,
  BarChart2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileEdit,
  FileText,
  FolderOpen,
  GraduationCap,
  MessageSquare,
  Shield,
  ShieldCheck,
  Users,
  Users2,
  Zap,
} from 'lucide-react';

interface TeacherDashboardTabProps {
  greetingTime: string;
  teacherFirstName: string;
  teacher: any;
  stats: any;
  todayFormatted: string;
  adminMessages: any[];
  pendingWork: any[];
  upcomingEvents: any[];
  setActiveNav: (nav: any) => void;
  handleOpenAttendance: () => void;
  setShowCreateAssignment: (open: boolean) => void;
}

export function TeacherDashboardTab({
  greetingTime,
  teacherFirstName,
  teacher,
  stats,
  todayFormatted,
  adminMessages,
  pendingWork,
  upcomingEvents,
  setActiveNav,
  handleOpenAttendance,
  setShowCreateAssignment,
}: TeacherDashboardTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mb-0.5">
            Faculty Workspace
          </div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            {greetingTime}, {teacherFirstName}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {teacher?.designation || 'Not specified'} • {stats.assignedClassesCount} Classes •{' '}
            {stats.totalStudentsCount} Students
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] text-slate-600 shadow-2xs font-medium">
            <Calendar className="w-3 h-3 text-slate-400" />
            <span>{todayFormatted}</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 text-[11px] text-slate-700 shadow-2xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Academic Year 2026 - 27</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => setActiveNav('classes')}
          className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-indigo-300 hover:shadow-xs transition-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 flex-shrink-0 group-hover:scale-105 transition-transform">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-slate-900 leading-tight">
              {stats.assignedClassesCount}
            </div>
            <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
              Assigned Classes
            </div>
          </div>
        </div>

        <div
          onClick={() => setActiveNav('students')}
          className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-emerald-300 hover:shadow-xs transition-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 flex-shrink-0 group-hover:scale-105 transition-transform">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-slate-900 leading-tight">
              {stats.totalStudentsCount}
            </div>
            <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
              Total Students
            </div>
          </div>
        </div>

        <div
          onClick={() => setActiveNav('attendance')}
          className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-sky-300 hover:shadow-xs transition-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 flex-shrink-0 group-hover:scale-105 transition-transform">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-slate-900 leading-tight">
              {stats.attendanceRate}
            </div>
            <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
              Today&apos;s Attendance
            </div>
          </div>
        </div>

        <div
          onClick={() => setActiveNav('assignments')}
          className="bg-white rounded-2xl p-3.5 border border-slate-200/70 shadow-2xs flex items-center gap-3 cursor-pointer hover:border-purple-300 hover:shadow-xs transition-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 flex-shrink-0 group-hover:scale-105 transition-transform">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-slate-900 leading-tight">
              {stats.pendingEvaluationsCount}
            </div>
            <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
              Pending Evaluations
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 leading-tight">Quick Actions</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Direct shortcuts to daily classroom operations, student records &amp; faculty tools
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveNav('timetable')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              title="Open full weekly timetable grid"
            >
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span>Full Timetable</span>
              <ChevronRight className="w-3 h-3 text-slate-400" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => handleOpenAttendance()}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-emerald-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <CalendarCheck className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                  Roll Call
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">Take class attendance</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveNav('assignments');
              setShowCreateAssignment(true);
            }}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-indigo-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <FileEdit className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                  New Assignment
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Publish homework &amp; tasks
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('marks')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-sky-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <BarChart2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-sky-700 transition-colors">
                  Enter Marks
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Grades &amp; examination scores
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('materials')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-amber-300 hover:bg-amber-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-amber-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <FolderOpen className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                  Study Materials
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Share notes, PDFs &amp; slides
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('communication')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-violet-300 hover:bg-violet-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-violet-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <MessageSquare className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-violet-700 transition-colors">
                  Class Broadcast
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Send notices to students
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('leave')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-purple-300 hover:bg-purple-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-purple-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <CalendarDays className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-purple-700 transition-colors">
                  Apply Leave
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-purple-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Request leave &amp; view quota
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('payslip')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-teal-300 hover:bg-teal-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-teal-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <CreditCard className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                  Salary &amp; Payslip
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Monthly payroll &amp; salary slip
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveNav('students')}
            className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/20 transition-all text-left flex items-start gap-3 group focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <Users2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Students Directory
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                Roster &amp; parent contacts
              </p>
            </div>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 leading-tight">My Messages</h3>
                  <p className="text-[10px] text-slate-400">Institutional directives &amp; circulars</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('notices')}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 py-1">
              {adminMessages && adminMessages.length > 0 ? (
                adminMessages.slice(0, 3).map((msg: any) => (
                  <div
                    key={msg.id}
                    onClick={() => setActiveNav('notices')}
                    className="py-2.5 px-1.5 rounded-xl hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[10px] font-bold text-slate-700 truncate flex items-center gap-1">
                        {msg.sender}
                        <Shield className="w-2.5 h-2.5 text-indigo-500 inline flex-shrink-0" />
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full flex-shrink-0 ${
                          msg.priority === 'urgent'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}
                      >
                        {msg.priority === 'urgent' ? 'Urgent' : 'Official'}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                      {msg.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{msg.content}</p>

                    <div className="mt-1 flex items-center justify-between text-[9px] text-slate-400">
                      <span>Admin Notice</span>
                      <span>{msg.formattedTime || 'Today'}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-6 text-center text-xs text-slate-400">
                  <CheckCircle2 className="w-5 h-5 text-slate-300 mx-auto mb-1" />
                  <p>No new messages from administration</p>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              <span>Direct Admin Broadcast</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveNav('notices')}
              className="font-medium text-indigo-600 hover:underline cursor-pointer"
            >
              {adminMessages?.length || 0} notices
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <CheckSquare className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 leading-tight">Pending Work</h3>
                  <p className="text-[10px] text-slate-400">Tasks requiring evaluation &amp; review</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('assignments')}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 py-1">
              {pendingWork.map((task) => (
                <div
                  key={task.id}
                  onClick={() => {
                    if (task.action === 'attendance') setActiveNav('attendance');
                    else if (task.action === 'marks') setActiveNav('marks');
                    else setActiveNav('assignments');
                  }}
                  className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-xl cursor-pointer transition-colors group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-indigo-600 flex-shrink-0">
                      {task.type === 'assignment' ? (
                        <FileText className="w-3.5 h-3.5" />
                      ) : task.type === 'marks' ? (
                        <BarChart2 className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                        {task.title}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{task.subtitle}</div>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                      task.badgeColor === 'rose'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : task.badgeColor === 'amber'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    {task.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 text-[10px] text-slate-400 text-center">
            Evaluation backlog prioritized by due date
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/70 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 leading-tight">Upcoming</h3>
                  <p className="text-[10px] text-slate-400">Institutional events &amp; deadlines</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('events')}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-0.5 cursor-pointer"
              >
                <span>Calendar</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 py-1">
              {upcomingEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="py-2.5 flex items-center justify-between hover:bg-slate-50/80 px-1.5 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs flex-shrink-0 ${
                        evt.color === 'purple'
                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                          : evt.color === 'amber'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{evt.title}</div>
                      <div className="text-[10px] text-slate-500 truncate">{evt.subtitle}</div>
                    </div>
                  </div>

                  <div className="text-[10px] font-bold text-slate-700 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md flex-shrink-0">
                    {evt.dateBadge}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400 text-center">
            Term 1 academic calendar milestones
          </div>
        </div>
      </div>
    </div>
  );
}
