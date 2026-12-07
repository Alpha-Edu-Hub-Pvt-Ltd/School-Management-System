'use client';

import React from 'react';
import {
  Calendar, Building2, Clock, Phone, Mail, MapPin, Heart, BookMarked, ListCheck, GraduationCap
} from 'lucide-react';
import { cn } from '@/lib/utils';

function formatDobWithAge(dobRaw?: string | null): string {
  if (!dobRaw) return 'Not specified';
  const parsed = new Date(dobRaw);
  if (Number.isNaN(parsed.getTime())) return String(dobRaw);
  const formatted = parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const mDiff = now.getMonth() - parsed.getMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < parsed.getDate())) age--;
  return age >= 0 && age < 120 ? `${formatted} (${age} Years)` : formatted;
}

export function StaffCoreProfileTabs({
  activeTab,
  staff,
  institution,
  personal,
  employment,
  academic,
  attendance,
  leave,
  salary,
}: {
  activeTab: string;
  staff: any;
  institution?: any;
  personal: any;
  employment: any;
  academic: any;
  attendance: any;
  leave: any;
  salary: any;
}) {
  const casualBal = leave.casual_leave_balance;
  const medBal = leave.medical_leave_balance;
  const earnedBal = leave.earned_leave_balance;
  const hasLeaveBalances = casualBal !== undefined || medBal !== undefined || earnedBal !== undefined;
  const totalLeaveBal =
    Number(casualBal || 0) + Number(medBal || 0) + Number(earnedBal || 0);

  const primarySubjects: string[] = Array.isArray(staff?.primary_subjects)
    ? staff.primary_subjects
    : Array.isArray(academic?.primary_subjects)
    ? academic.primary_subjects
    : Array.isArray(academic?.subjectsTaught)
    ? academic.subjectsTaught
    : Array.isArray(academic?.subjects)
    ? academic.subjects
    : [];

  const secondarySubjects: string[] = Array.isArray(staff?.secondary_subjects)
    ? staff.secondary_subjects
    : Array.isArray(academic?.secondary_subjects)
    ? academic.secondary_subjects
    : [];

  const displayNetSalary =
    salary?.net_salary !== undefined && salary?.net_salary !== null
      ? Number(salary.net_salary)
      : staff?.monthly_salary !== undefined && staff?.monthly_salary !== null
      ? Number(staff.monthly_salary)
      : null;

  const languages: string[] = Array.isArray(personal?.languages)
    ? personal.languages
    : typeof personal?.languages === 'string' && personal.languages.trim()
    ? personal.languages.split(',').map((s: string) => s.trim()).filter(Boolean)
    : [];

  const emergencyName =
    typeof personal?.emergency_contact === 'object'
      ? personal.emergency_contact?.name
      : null;
  const emergencyPhone =
    typeof personal?.emergency_contact === 'object'
      ? personal.emergency_contact?.phone
      : typeof personal?.emergency_contact === 'string'
      ? personal.emergency_contact
      : null;
  const emergencyRelation =
    typeof personal?.emergency_contact === 'object'
      ? personal.emergency_contact?.relation
      : null;

  const academicYearLabel =
    institution?.current_academic_year || 'Current Academic Session';

  return (
    <>
      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <span className="text-[11px] font-medium text-slate-400 block">Attendance Rate</span>
              <span className="text-xl font-bold text-slate-900 block mt-1">
                {attendance.overall_percentage !== undefined && attendance.overall_percentage !== null
                  ? `${attendance.overall_percentage}%`
                  : '—'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                {attendance.total_working_days
                  ? `${attendance.present_days || 0} of ${attendance.total_working_days} days present`
                  : 'No attendance logged yet'}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <span className="text-[11px] font-medium text-slate-400 block">Leave Balance</span>
              <span className="text-xl font-bold text-slate-900 block mt-1">
                {hasLeaveBalances ? `${totalLeaveBal} Days` : '—'}
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {hasLeaveBalances
                  ? `${casualBal ?? 0} CL • ${medBal ?? 0} ML • ${earnedBal ?? 0} EL`
                  : 'Not configured'}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <span className="text-[11px] font-medium text-slate-400 block">Monthly Compensation</span>
              <span className="text-xl font-bold text-slate-900 block mt-1">
                {displayNetSalary !== null ? `₹${displayNetSalary.toLocaleString('en-IN')}` : '—'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                {salary.last_paid_date
                  ? `Last disbursed ${salary.last_paid_date}`
                  : staff.monthly_salary
                  ? 'Configured gross salary'
                  : 'Not configured'}
              </span>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <span className="text-[11px] font-medium text-slate-400 block">Weekly Workload</span>
              <span className="text-xl font-bold text-slate-900 block mt-1">
                {academic.periods_per_week ?? 0} Periods
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {academic.weekly_workload_hours || '0 Hours'} (Cap: {staff?.max_periods_per_week || academic?.max_periods_per_week || 30}/wk)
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
                  <span className="text-xs text-[#185adb] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full capitalize">
                    {staff.status || 'Active'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Primary Role</span>
                    <span className="font-semibold text-slate-800">{staff.designation || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Academic Department</span>
                    <span className="font-semibold text-slate-800">{staff.department || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Work Shift</span>
                    <span className="font-semibold text-slate-800">{employment.work_shift || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Contract Status</span>
                    <span className="font-semibold text-slate-800">{employment.contract_duration || staff.employment_type || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Total Experience</span>
                    <span className="font-semibold text-slate-800">{employment.total_experience || employment.experience_years || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Direct Supervisor</span>
                    <span className="font-semibold text-slate-800">{staff.reporting_to || 'Not specified'}</span>
                  </div>
                </div>
              </div>

              {/* Teaching Qualifications Overview */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ListCheck className="w-4 h-4 text-[#185adb]" />
                  <span>Assigned Grade-Level Subject Expertise</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-sky-50/60 border border-sky-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#185adb] block mb-1.5">
                      Primary Subjects ({primarySubjects.length})
                    </span>
                    {primarySubjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {primarySubjects.map((sub) => (
                          <span key={sub} className="px-2 py-0.5 rounded-md bg-white border border-sky-200 font-semibold text-slate-800">
                            {sub}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Not assigned — edit profile to check primary subjects</span>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block mb-1.5">
                      Secondary Subjects ({secondarySubjects.length})
                    </span>
                    {secondarySubjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {secondarySubjects.map((sub) => (
                          <span key={sub} className="px-2 py-0.5 rounded-md bg-white border border-amber-200 font-semibold text-slate-800">
                            {sub}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">No secondary subjects checked</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column (1 Col) */}
            <div className="space-y-6">
              {/* Qualifications & Homeroom */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#185adb]" />
                  <span>Academic Allocation</span>
                </h3>
                <div className="space-y-2.5 pt-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Homeroom Class</span>
                    <span className="font-semibold text-slate-800">
                      {academic.homeroomClass || academic.class_teacher_of || 'Not assigned'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Qualifications</span>
                    <span className="font-semibold text-slate-800 text-right">
                      {personal.qualifications || employment.qualifications || 'Not specified'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Date Joined</span>
                    <span className="font-semibold text-slate-800">
                      {staff.date_joined_formatted || 'Not specified'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Contact Card */}
              <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Contact Snapshot</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <Mail className="w-3.5 h-3.5 text-[#185adb] shrink-0" />
                    <span className="truncate">{staff.email || 'Not specified'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{staff.phone || 'Not specified'}</span>
                  </div>
                  <div className="flex items-start gap-2 text-slate-700 pt-1 border-t border-slate-100">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <span className="text-[11px] leading-tight text-slate-500">
                      {personal.address || 'Address not specified'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PERSONAL DETAILS */}
      {activeTab === 'personal' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-900">Personal &amp; Demographic Information</h2>
            <p className="text-xs text-slate-400">Faculty legal identity, contact details, and emergency contact record</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            {/* Identity Details */}
            <div className="space-y-4 bg-slate-50/70 p-5 rounded-2xl border border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#185adb]">
                Legal Identity
              </h3>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-[11px] text-slate-400 block">Full Legal Name</span>
                  <span className="font-semibold text-slate-800 text-sm">{staff.full_name}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Date of Birth</span>
                  <span className="font-semibold text-slate-800">
                    {formatDobWithAge(personal.dob || personal.date_of_birth)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Gender</span>
                  <span className="font-semibold text-slate-800">{personal.gender || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Blood Group</span>
                  {personal.blood_group ? (
                    <span className="font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md inline-block">
                      {personal.blood_group}
                    </span>
                  ) : (
                    <span className="text-slate-400 italic">Not specified</span>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-[11px] text-slate-400 block">Languages Spoken</span>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {languages.length > 0 ? (
                      languages.map((lang: string) => (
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
                  <span className="text-[11px] text-slate-400 block">Contact Name</span>
                  <span className="font-semibold text-slate-800 text-sm">
                    {emergencyName || 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Emergency Phone Number</span>
                  <span className="font-bold text-slate-900 font-mono text-sm flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-rose-600" />
                    {emergencyPhone || 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Relation</span>
                  <span className="font-medium text-slate-700">{emergencyRelation || 'Not specified'}</span>
                </div>
              </div>
            </div>

            {/* Contact & Address */}
            <div className="md:col-span-2 bg-slate-50/70 p-5 rounded-2xl border border-slate-100 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#185adb]">
                Residential &amp; Communication Address
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <span className="text-[11px] text-slate-400 block">Official Email</span>
                  <span className="font-semibold text-slate-800">{staff.email || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Primary Mobile</span>
                  <span className="font-semibold text-slate-800">{staff.phone || 'Not specified'}</span>
                </div>
                <div className="md:col-span-2">
                  <span className="text-[11px] text-slate-400 block">Permanent &amp; Current Address</span>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {personal.address || 'Not specified'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EMPLOYMENT */}
      {activeTab === 'employment' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-900">Institutional Employment Record</h2>
            <p className="text-xs text-slate-400">Official appointment specifications, tenure status, and reporting hierarchy</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Institutional Staff ID</span>
              <span className="font-mono font-bold text-[#185adb] text-sm mt-0.5 block">{staff.staff_code}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Official Designation</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.designation || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Assigned Department</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.department || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Joining Date</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.date_joined_formatted || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Employment Classification</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.employment_type || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Probation Status</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">
                {employment.probation_period || 'Not specified'}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Contract / Tenure</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.contract_duration || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Reporting Manager</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{staff.reporting_to || 'Not specified'}</span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-400 text-[11px] block">Shift Timings</span>
              <span className="font-bold text-slate-800 text-sm mt-0.5 block">{employment.work_shift || 'Not specified'}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ACADEMIC & TEACHING SUBJECTS (Dedicated Teacher View Only) */}
      {activeTab === 'duties' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Classes Taught, Primary/Secondary Subjects & Homeroom */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4" />
                <span>Classes &amp; Subject Expertise</span>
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
                    <span className="text-slate-400 text-xs italic">No classes scheduled yet</span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <span className="text-[11px] text-slate-400 block">Primary Subjects (Core Expertise)</span>
                {primarySubjects.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {primarySubjects.map((sub: string) => (
                      <span key={sub} className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-xs font-semibold text-[#185adb]">
                        {sub}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400 text-xs italic">No primary subjects selected</span>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <span className="text-[11px] text-slate-400 block">Secondary Subjects (Backup)</span>
                {secondarySubjects.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {secondarySubjects.map((sub: string) => (
                      <span key={sub} className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                        {sub}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-400 text-xs italic">No secondary subjects selected</span>
                )}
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
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#185adb] flex items-center gap-1.5">
                <BookMarked className="w-4 h-4" />
                <span>Workload &amp; Examination Duties</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500">Scheduled Periods / Week</span>
                  <span className="font-bold text-slate-900">{academic.periods_per_week ?? 0} Periods</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500">Max Weekly Capacity</span>
                  <span className="font-bold text-slate-900">{staff?.max_periods_per_week || academic.max_periods_per_week || 30} Periods</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500">Weekly Teaching Hours</span>
                  <span className="font-bold text-slate-900">{academic.weekly_workload_hours || '0 Hours'}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Examination Responsibility</span>
                <p className="text-xs font-medium text-slate-800 mt-1 leading-snug">
                  {academic.examination_duties || 'No examination duties assigned'}
                </p>
              </div>
            </div>

            {/* Faculty Teaching Notes */}
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#185adb]">
                Faculty Teaching Notes
              </h3>
              {academic.notes ? (
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{academic.notes}</p>
              ) : (
                <p className="text-xs text-slate-400 italic leading-relaxed">
                  No teaching notes or lab responsibilities recorded yet. Use Edit Profile to add faculty instructions or lab allocations.
                </p>
              )}
              {personal.bio && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Academic Bio</span>
                  {personal.bio}
                </div>
              )}
            </div>
          </div>

          {/* Full Timetable Schedule Table */}
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#185adb]" />
                <span>Weekly Class Timetable Schedule</span>
              </h3>
              <span className="text-xs text-slate-400">{academicYearLabel}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 font-semibold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Day</th>
                    <th className="py-2.5 px-3">Time Slot</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Class &amp; Section</th>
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
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {slot.room ? `Room ${slot.room}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600')}>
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
    </>
  );
}
