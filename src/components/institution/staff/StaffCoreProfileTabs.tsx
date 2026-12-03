'use client';

import React from 'react';
import {
  Calendar, Building2, Clock, Phone, Mail, MapPin, Heart, BookMarked, Sparkles, ListCheck, GraduationCap
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function StaffCoreProfileTabs({
  activeTab,
  staff,
  personal,
  employment,
  academic,
  attendance,
  leave,
  salary,
  documents,
  previewDesignation,
  setPreviewDesignation,
}: {
  activeTab: string;
  staff: any;
  personal: any;
  employment: any;
  academic: any;
  attendance: any;
  leave: any;
  salary: any;
  documents: any[];
  previewDesignation: string;
  setPreviewDesignation: (val: string) => void;
}) {
  return (
    <>
        {/* ========================================================
            TAB 1: OVERVIEW
           ======================================================== */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Quick KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Attendance Rate</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {attendance.overall_percentage || '97.4'}%
                </span>
                <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                  {attendance.present_days || '22'} of {attendance.total_working_days || '23'} days present
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Leave Balance</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {(leave.casual_leave_balance || 8) + (leave.medical_leave_balance || 10) + (leave.earned_leave_balance || 14)} Days
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  8 Casual • 10 Medical • 14 Earned
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Latest Net Salary</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  ₹{Number(salary.net_salary || 40960).toLocaleString('en-IN')}
                </span>
                <span className="text-[10px] text-emerald-600 font-medium block mt-0.5">
                  Disbursed for Oct 2026
                </span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <span className="text-[11px] font-medium text-slate-400 block">Weekly Workload</span>
                <span className="text-xl font-bold text-slate-900 block mt-1">
                  {academic.periods_per_week || 26} Periods
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  {academic.weekly_workload_hours || '32 Hours / week'}
                </span>
              </div>
            </div>

            {/* Split 2-Column Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column (2 Cols) */}
              <div className="lg:col-span-2 space-y-6">
                {/* Employment Summary */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#185adb]" />
                      <span>Employment Summary</span>
                    </h3>
                    <span className="text-xs text-[#185adb] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full">
                      Confirmed Staff
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Primary Role</span>
                      <span className="font-semibold text-slate-800">{staff.designation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Academic Department</span>
                      <span className="font-semibold text-slate-800">{staff.department}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Work Shift</span>
                      <span className="font-semibold text-slate-800">{employment.work_shift || '07:45 AM – 02:30 PM'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Contract Status</span>
                      <span className="font-semibold text-slate-800">{employment.contract_duration || 'Permanent Tenure'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Total Experience</span>
                      <span className="font-semibold text-slate-800">{employment.total_experience || '6 Years'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Direct Supervisor</span>
                      <span className="font-semibold text-slate-800">{staff.reporting_to}</span>
                    </div>
                  </div>
                </div>

                {/* Pending Tasks & Responsibilities */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ListCheck className="w-4 h-4 text-amber-500" />
                    <span>Pending Tasks & Action Items</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="p-6 text-center text-slate-400 text-xs italic">
                      No pending action items assigned for this staff member.
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (1 Col) */}
              <div className="space-y-6">
                {/* Recent Activity Log */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#185adb]" />
                    <span>Recent Activity</span>
                  </h3>

                  <div className="space-y-3 relative pl-4 border-l-2 border-sky-100 text-xs">
                    <div className="py-4 text-center text-slate-400 text-xs italic">
                      No recent activity events logged for this staff member.
                    </div>
                  </div>
                </div>

                {/* Quick Contact & Emergency Card */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Contact Snapshot</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Mail className="w-3.5 h-3.5 text-[#185adb] shrink-0" />
                      <span className="truncate">{staff.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{staff.phone}</span>
                    </div>
                    <div className="flex items-start gap-2 text-slate-700 pt-1 border-t border-slate-100">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                      <span className="text-[11px] leading-tight text-slate-500">
                        {personal.address || 'Flat 402, Royal Palms Residency, Ludhiana, Punjab'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 2: PERSONAL DETAILS
           ======================================================== */}
        {activeTab === 'personal' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Personal & Demographic Information</h2>
              <p className="text-xs text-slate-400">Employee legal identity, contact points, and emergency protocols</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              {/* Identity Details */}
              <div className="space-y-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-100">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Legal Identity
                </h3>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Full Legal Name</span>
                    <span className="font-semibold text-slate-800 text-sm">{staff.full_name}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Date of Birth</span>
                    <span className="font-semibold text-slate-800">{personal.dob || '18 August 1992'} (34 Years)</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Gender</span>
                    <span className="font-semibold text-slate-800">{personal.gender || 'Female'}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Blood Group</span>
                    <span className="font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md inline-block">
                      {personal.blood_group || 'B+'}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[11px] text-slate-400 block">Languages Spoken</span>
                    <div className="flex gap-1.5 mt-1">
                      {(personal.languages || []).length > 0 ? (
                        personal.languages.map((lang: string) => (
                          <span key={lang} className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-medium">
                            {lang}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400 text-xs italic">Not specified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="space-y-4 bg-rose-50/40 p-5 rounded-2xl border border-rose-100/60">
                <h3 className="text-xs font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  <span>Primary Emergency Contact</span>
                </h3>

                <div className="space-y-3">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Contact Name & Relation</span>
                    <span className="font-semibold text-slate-800 text-sm">
                      {personal.emergency_contact?.name || 'Authorized Emergency Contact'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Emergency Phone Number</span>
                    <span className="font-bold text-slate-900 font-mono text-sm flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-rose-600" />
                      {personal.emergency_contact?.phone || '+91 98765 88990'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Relation</span>
                    <span className="font-medium text-slate-700">{personal.emergency_contact?.relation || 'Spouse'}</span>
                  </div>
                </div>
              </div>

              {/* Contact & Address */}
              <div className="md:col-span-2 bg-slate-50/70 p-5 rounded-2xl border border-slate-100 space-y-4">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                  Residential & Communication Address
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Official Email</span>
                    <span className="font-semibold text-slate-800">{staff.email}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Primary Mobile</span>
                    <span className="font-semibold text-slate-800">{staff.phone}</span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="text-[11px] text-slate-400 block">Permanent & Current Address</span>
                    <p className="font-medium text-slate-700 mt-0.5">
                      {personal.address || 'Flat 402, Royal Palms Residency, Ludhiana, Punjab - 141001'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 3: EMPLOYMENT
           ======================================================== */}
        {activeTab === 'employment' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">Institutional Employment Record</h2>
              <p className="text-xs text-slate-400">Official appointment specifications, tenure status, and hierarchy</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Institutional Staff ID</span>
                <span className="font-mono font-bold text-[#185adb] text-sm mt-0.5 block">{staff.staff_code}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Official Designation</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.designation}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Assigned Department</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.department}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Joining Date</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.date_joined_formatted || '12 June 2023'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Employment Classification</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.employment_type || 'Full-time'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Probation Status</span>
                <span className="font-bold text-emerald-700 text-sm mt-0.5 block">
                  {employment.probation_period || 'Completed (Confirmed Staff)'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Contract / Tenure</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.contract_duration || 'Permanent Tenure'}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Reporting Manager</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.reporting_to}</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-400 text-[11px] block">Shift Timings</span>
                <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.work_shift || '07:45 AM – 02:30 PM'}</span>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 4: ACADEMIC / DUTIES (ADAPTS BY DESIGNATION!)
           ======================================================== */}
        {activeTab === 'duties' && (
          <div className="space-y-6">
            {/* Designation Adaptive Control Strip */}
            <div className="bg-sky-50/70 border border-sky-100 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#185adb]" />
                  <span className="text-xs font-bold text-slate-900">Designation-Adaptive Duties View</span>
                </div>
                <p className="text-[11px] text-[#185adb] mt-0.5">
                  The Academic & Duties section dynamically morphs its structure based on whether the staff is a Teacher, Accountant, Administrator, Cleaner, Guard, etc.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start md:self-auto bg-white p-1 rounded-xl border border-sky-200">
                <span className="text-[10px] font-bold text-slate-400 px-2 uppercase">Role View:</span>
                {(['Teacher', 'Accountant', 'Office Administrator', 'Cleaner', 'Security Guard', 'Librarian', 'Driver'] as const).map((role) => (
                  <button
                    key={role}
                    onClick={() => setPreviewDesignation(role)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors',
                      previewDesignation === role
                        ? 'bg-[#185adb] text-white font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            {/* ADAPTIVE VIEW: TEACHER */}
            {previewDesignation === 'Teacher' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Classes Taught & Class Teacher */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4" />
                      <span>Classes & Subjects Taught</span>
                    </h3>

                    <div>
                      <span className="text-[11px] text-slate-400 block mb-1.5">Active Class Sections</span>
                      <div className="flex flex-wrap gap-1.5">
                        {(academic.classes_taught || []).length > 0 ? (
                          academic.classes_taught.map((cls: string) => (
                            <span key={cls} className="px-2.5 py-1 rounded-lg bg-sky-50 text-[#185adb] text-xs font-semibold">
                              {cls}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs italic">No classes assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <span className="text-[11px] text-slate-400 block mb-1">Subjects Handled</span>
                      <div className="space-y-1">
                        {((academic.subjectsTaught || academic.subjects) || []).length > 0 ? (
                          (academic.subjectsTaught || academic.subjects).map((sub: string) => (
                            <div key={sub} className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                              <span>{sub}</span>
                            </div>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs italic">No subjects assigned</span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Homeroom Class</span>
                      <span className="font-bold text-slate-900 text-xs block mt-0.5">
                        {academic.homeroomClass || academic.class_teacher_of || 'Not Assigned'}
                      </span>
                    </div>
                  </div>

                  {/* Workload & Examination Duties */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                      <BookMarked className="w-4 h-4" />
                      <span>Workload & Examination Duties</span>
                    </h3>

                    <div className="space-y-3 text-xs">
                      <div className="flex justify-between items-center py-2 border-b border-slate-100">
                        <span className="text-slate-500">Total Periods Per Week</span>
                        <span className="font-bold text-slate-900">{academic.periods_per_week ?? 0} Periods</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-slate-100">
                        <span className="text-slate-500">Weekly Teaching Hours</span>
                        <span className="font-bold text-slate-900">{academic.weekly_workload_hours || '0 Hours'}</span>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Examination Responsibility</span>
                      <p className="text-xs font-medium text-slate-800 mt-1 leading-snug">
                        {academic.examination_duties || 'No duties assigned'}
                      </p>
                    </div>
                  </div>

                  {/* Teaching Methodology / Notes */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-[#185adb]">
                      Faculty Notes & Lab Duties
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Assigned to Senior Math Computer Lab for geometry simulations. Mentoring high-performing students for Inter-School Olympiad on Fridays 02:00 PM - 03:00 PM.
                    </p>
                    <div className="p-3 bg-violet-50 text-violet-800 rounded-xl text-xs font-medium border border-violet-100">
                      Term Syllabus Completion: <span className="font-bold">88%</span> (On track for Nov 30)
                    </div>
                  </div>
                </div>

                {/* Full Timetable Schedule Table */}
                <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#185adb]" />
                      <span>Weekly Class Timetable Schedule</span>
                    </h3>
                    <span className="text-xs text-slate-400">Academic Session 2026-27</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                          <th className="py-2.5 px-3">Day</th>
                          <th className="py-2.5 px-3">Time Slot</th>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3">Class & Section</th>
                          <th className="py-2.5 px-3">Room / Lab</th>
                          <th className="py-2.5 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(academic.timetable || []).length > 0 ? (
                          (academic.timetable || []).map((slot: any, idx: number) => (
                            <tr key={idx} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 font-semibold text-slate-800">{slot.day}</td>
                              <td className="py-2.5 px-3 font-mono text-slate-600">{slot.time}</td>
                              <td className="py-2.5 px-3 font-medium text-[#185adb]">{slot.subject}</td>
                              <td className="py-2.5 px-3">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                                  {slot.class}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-500">Room {slot.room}</td>
                              <td className="py-2.5 px-3 text-right">
                                <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
                                  Scheduled
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400 text-xs italic">
                              No weekly timetable periods assigned yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: ACCOUNTANT */}
            {previewDesignation === 'Accountant' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Accountant Duties & Financial Governance</h3>
                  <p className="text-xs text-slate-400">Institutional fee collections, ledger reconciliation, and disbursements</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Fee Collection Access</span>
                    <p className="text-slate-500">Granted cashier authorization to process student quarterly tuition & transport fees.</p>
                    <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md inline-block">Authorized Level 2</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Ledger Reconciliation</span>
                    <p className="text-slate-500">Daily bank slip verification with HDFC Institutional Merchant Account.</p>
                    <span className="text-[#185adb] font-semibold bg-sky-50 px-2 py-0.5 rounded-md inline-block">Daily at 04:30 PM</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Payment Records Handled</span>
                    <p className="text-slate-500">Vendor invoices, utility bills, laboratory equipment procurement settlements.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <span className="font-bold text-slate-800 block text-sm">Auditing Responsibilities</span>
                    <p className="text-slate-500">Prepares monthly trial balances for Chartered Accountant statutory audit.</p>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: OFFICE ADMINISTRATOR */}
            {previewDesignation === 'Office Administrator' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Office Administration Duties</h3>
                  <p className="text-xs text-slate-400">Admission processing, student record certificates, and board compliance</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Admission Processing</span>
                    <p className="text-slate-500">Verification of birth certificates, transfer certificates, and enrolment forms.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Certificates Issuance</span>
                    <p className="text-slate-500">Bona fide certificates, character certificates, and migration documents.</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                    <span className="font-bold text-slate-800 block text-sm">Board Approvals</span>
                    <p className="text-slate-500">CBSE portal candidate registration, LOC submissions, and council circulars.</p>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: CLEANER */}
            {previewDesignation === 'Cleaner' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Sanitation & Housekeeping Checklist</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Areas</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Junior Wing 2nd Floor & Labs</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Sanitation Shift</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">06:30 AM – 03:00 PM</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Duty Checklist</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Completed Daily (Morning & Noon)</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: SECURITY GUARD */}
            {previewDesignation === 'Security Guard' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Campus Security Roster & Incident Desk</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Gate</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Gate #1 (Main Academic Entrance)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Roster Shift</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Shift A (06:00 AM – 02:30 PM)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Incident Reports</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Zero incidents reported (Clean)</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: LIBRARIAN */}
            {previewDesignation === 'Librarian' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Library Management & Catalog Duties</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Library Assigned</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Central Senior Library</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Books Issued / Returned</span>
                    <span className="font-bold text-[#185adb] text-sm mt-1 block">Active circulation registered</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Inventory Audit</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Inventory catalogued</span>
                  </div>
                </div>
              </div>
            )}

            {/* ADAPTIVE VIEW: DRIVER */}
            {previewDesignation === 'Driver' && (
              <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-base font-bold text-slate-900">Vehicle Operations & Transport Route</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Assigned Bus / Vehicle</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Bus #08 (PB-10-BX-4921)</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Route Assigned</span>
                    <span className="font-bold text-slate-800 text-sm mt-1 block">Route 4: Model Town - Civil Lines</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[11px] text-slate-400 block">Driving Licence Status</span>
                    <span className="font-bold text-emerald-600 text-sm mt-1 block">Heavy Transport Valid till 2031</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

    </>
  );
}
