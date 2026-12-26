'use client';

import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type FacultyProfileTab = 'personal' | 'academic' | 'security' | 'employment';

interface TeacherProfileTabProps {
  teacherInitials: string;
  teacher: any;
  institution: any;
  data: any;
  stats: any;
  classes: any[];
  schedules: any[];

  facultyActiveTab: FacultyProfileTab;
  setFacultyActiveTab: React.Dispatch<React.SetStateAction<FacultyProfileTab>>;

  facultyFullName: string;
  setFacultyFullName: (v: string) => void;
  facultyQualifications: string;
  setFacultyQualifications: (v: string) => void;
  facultyBio: string;
  setFacultyBio: (v: string) => void;
  facultyPhone: string;
  setFacultyPhone: (v: string) => void;
  facultyAltPhone: string;
  setFacultyAltPhone: (v: string) => void;
  facultyEmail: string;
  setFacultyEmail: (v: string) => void;
  facultyAddress: string;
  setFacultyAddress: (v: string) => void;
  facultyEmergencyName: string;
  setFacultyEmergencyName: (v: string) => void;
  facultyEmergencyRelation: string;
  setFacultyEmergencyRelation: (v: string) => void;
  facultyEmergencyPhone: string;
  setFacultyEmergencyPhone: (v: string) => void;
  facultyBloodGroup: string;
  setFacultyBloodGroup: (v: string) => void;
  facultyDob: string;
  setFacultyDob: (v: string) => void;
  facultyGender: string;
  setFacultyGender: (v: string) => void;
  facultyLanguages: string;
  setFacultyLanguages: (v: string) => void;
  facultyMaxPeriods: number;
  setFacultyMaxPeriods: (v: number) => void;
  facultyNotes: string;
  setFacultyNotes: (v: string) => void;

  handleSaveFacultyProfile: (e?: React.FormEvent) => void;
  isSavingFacultyProfile: boolean;
  facultyProfileSaved: boolean;
  facultyProfileError: string | null;

  facultyPasswordError: string | null;
  facultyPasswordSuccess: string | null;
  handleUpdateFacultyPassword: (e: React.FormEvent) => void;
  isUpdatingFacultyPassword: boolean;
  currentFacultyPassword: string;
  setCurrentFacultyPassword: (v: string) => void;
  showCurrentFacultyPass: boolean;
  setShowCurrentFacultyPass: (v: boolean) => void;
  newFacultyPassword: string;
  setNewFacultyPassword: (v: string) => void;
  showNewFacultyPass: boolean;
  setShowNewFacultyPass: (v: boolean) => void;
  confirmFacultyPassword: string;
  setConfirmFacultyPassword: (v: string) => void;
  showConfirmFacultyPass: boolean;
  setShowConfirmFacultyPass: (v: boolean) => void;
}

export function TeacherProfileTab({
  teacherInitials,
  teacher,
  institution,
  data,
  stats,
  classes,
  schedules,
  facultyActiveTab,
  setFacultyActiveTab,
  facultyFullName,
  setFacultyFullName,
  facultyQualifications,
  setFacultyQualifications,
  facultyBio,
  setFacultyBio,
  facultyPhone,
  setFacultyPhone,
  facultyAltPhone,
  setFacultyAltPhone,
  facultyEmail,
  setFacultyEmail,
  facultyAddress,
  setFacultyAddress,
  facultyEmergencyName,
  setFacultyEmergencyName,
  facultyEmergencyRelation,
  setFacultyEmergencyRelation,
  facultyEmergencyPhone,
  setFacultyEmergencyPhone,
  facultyBloodGroup,
  setFacultyBloodGroup,
  facultyDob,
  setFacultyDob,
  facultyGender,
  setFacultyGender,
  facultyLanguages,
  setFacultyLanguages,
  facultyMaxPeriods,
  setFacultyMaxPeriods,
  facultyNotes,
  setFacultyNotes,
  handleSaveFacultyProfile,
  isSavingFacultyProfile,
  facultyProfileSaved,
  facultyProfileError,
  facultyPasswordError,
  facultyPasswordSuccess,
  handleUpdateFacultyPassword,
  isUpdatingFacultyPassword,
  currentFacultyPassword,
  setCurrentFacultyPassword,
  showCurrentFacultyPass,
  setShowCurrentFacultyPass,
  newFacultyPassword,
  setNewFacultyPassword,
  showNewFacultyPass,
  setShowNewFacultyPass,
  confirmFacultyPassword,
  setConfirmFacultyPassword,
  showConfirmFacultyPass,
  setShowConfirmFacultyPass,
}: TeacherProfileTabProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-16">
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-extrabold text-xl sm:text-2xl flex items-center justify-center shrink-0 shadow-md ring-4 ring-purple-50">
              {teacherInitials}
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                  {facultyFullName || teacher?.full_name || 'Faculty Member'}
                </h1>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active Faculty
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                <div className="inline-flex items-center gap-1.5 font-mono text-slate-700 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/60 font-bold">
                  <span>Code: {teacher?.staff_code || 'Not specified'}</span>
                </div>

                <span className="text-slate-300">|</span>

                <span className="font-semibold text-slate-700">
                  {teacher?.designation || 'Not specified'}
                </span>

                <span className="text-slate-300">|</span>

                <div className="flex items-center gap-1">
                  <span className="px-2 py-0.5 bg-purple-50 border border-purple-200/80 text-purple-700 rounded-md font-semibold text-[11px]">
                    {teacher?.department || 'Not specified'}
                  </span>
                </div>

                <span className="text-slate-300">|</span>

                <span className="text-slate-500">
                  Campus:{' '}
                  <strong className="font-semibold text-slate-700">
                    {institution?.name || 'Not specified'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => handleSaveFacultyProfile()}
              disabled={isSavingFacultyProfile}
              className="px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              {isSavingFacultyProfile ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : facultyProfileSaved ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {isSavingFacultyProfile
                  ? 'Saving...'
                  : facultyProfileSaved
                    ? 'Saved Successfully'
                    : 'Save Changes'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <GraduationCap className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900">Academic Duties</h3>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium">Department</span>
                <span className="font-semibold text-slate-800 text-right">
                  {teacher?.department || 'Not specified'}
                </span>
              </div>

              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium">Class Homeroom</span>
                <span className="font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                  {data?.assignedHomeroom?.classTitle
                    ? `Class ${data.assignedHomeroom.classTitle}`
                    : data?.homeroomClass || 'Not assigned'}
                </span>
              </div>

              <div className="flex items-start justify-between">
                <span className="text-slate-400 font-medium">Employment Type</span>
                <span className="font-semibold text-slate-800">
                  {teacher?.staff_type || 'Not specified'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Phone className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900">Contact &amp; Residence</h3>
              </div>

              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                Verified
              </span>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-medium truncate">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {facultyEmail || teacher?.email || 'Not specified'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{facultyPhone || teacher?.phone || 'Not specified'}</span>
              </div>

              <div className="flex items-center gap-2 text-slate-700 font-medium truncate">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{facultyAddress || 'Not specified'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900">Teaching Workload</h3>
              </div>

              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                {stats.attendanceRate || 'Yet to mark'}
              </span>
            </div>

            <div className="mt-3.5 space-y-3 text-xs">
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-500 font-medium">Assigned Class Sections</span>
                <span className="font-mono font-bold text-slate-800">{classes.length} Sections</span>
              </div>

              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-500 font-medium">Weekly Scheduled Slots</span>
                <span className="font-mono font-bold text-slate-800">
                  {schedules.length} Teaching Periods
                </span>
              </div>

              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-500 font-medium">
                  Total Students Under Instruction
                </span>
                <span className="font-mono font-bold text-purple-700">
                  {classes.reduce((acc, c) => acc + (c.studentCount || 0), 0)} Students
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="border-b border-slate-200/90">
        <nav className="flex space-x-2 sm:space-x-4">
          <button
            type="button"
            onClick={() => setFacultyActiveTab('personal')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              facultyActiveTab === 'personal'
                ? 'text-purple-600'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <User className="w-3.5 h-3.5" />
            <span>Personal &amp; Contact Dossier</span>
            {facultyActiveTab === 'personal' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setFacultyActiveTab('academic')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              facultyActiveTab === 'academic'
                ? 'text-purple-600'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Academic Classes &amp; Timetable</span>
            {facultyActiveTab === 'academic' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setFacultyActiveTab('security')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              facultyActiveTab === 'security'
                ? 'text-purple-600'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Security &amp; Password</span>
            {facultyActiveTab === 'security' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setFacultyActiveTab('employment')}
            className={cn(
              'pb-3 pt-1 px-3.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-2',
              facultyActiveTab === 'employment'
                ? 'text-purple-600'
                : 'text-slate-500 hover:text-slate-800'
            )}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Employment &amp; Records</span>
            {facultyActiveTab === 'employment' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-purple-600 rounded-full" />
            )}
          </button>
        </nav>
      </div>

      {facultyActiveTab === 'personal' && (
        <form onSubmit={handleSaveFacultyProfile} className="space-y-6 animate-in fade-in duration-200">
          {facultyProfileError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{facultyProfileError}</span>
            </div>
          )}

          {facultyProfileSaved && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start gap-2.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Faculty profile details saved successfully to verified employment records.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <User className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-sm text-slate-900">Faculty Identity &amp; Bio</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Full Legal Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={facultyFullName}
                    onChange={(e) => setFacultyFullName(e.target.value)}
                    placeholder="Dr. Sunita Sharma"
                    className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Designation (Assigned)
                    </label>
                    <input
                      type="text"
                      disabled
                      value={teacher?.designation || 'Not specified'}
                      className="w-full h-10 px-3 text-xs bg-slate-100 border border-slate-200/90 rounded-xl text-slate-500 font-medium cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Academic Qualifications
                    </label>
                    <input
                      type="text"
                      value={facultyQualifications}
                      onChange={(e) => setFacultyQualifications(e.target.value)}
                      placeholder="M.Sc. Mathematics, B.Ed."
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={facultyDob}
                      onChange={(e) => setFacultyDob(e.target.value)}
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                    <select
                      value={facultyGender}
                      onChange={(e) => setFacultyGender(e.target.value)}
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    >
                      <option value="">Not specified</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Languages Spoken</label>
                    <input
                      type="text"
                      value={facultyLanguages}
                      onChange={(e) => setFacultyLanguages(e.target.value)}
                      placeholder="English, Hindi"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Teaching Philosophy / Brief Bio
                  </label>
                  <textarea
                    rows={3}
                    value={facultyBio}
                    onChange={(e) => setFacultyBio(e.target.value)}
                    placeholder="Academic specialization and teaching background..."
                    className="w-full px-3 py-2.5 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <Phone className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-sm text-slate-900">Direct Contact &amp; Residence</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Primary Mobile Phone <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={facultyPhone}
                      onChange={(e) => setFacultyPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Alternate / WhatsApp Phone
                    </label>
                    <input
                      type="tel"
                      value={facultyAltPhone}
                      onChange={(e) => setFacultyAltPhone(e.target.value)}
                      placeholder="+91 91234 56789"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Official Institutional Email
                  </label>
                  <input
                    type="email"
                    value={facultyEmail}
                    onChange={(e) => setFacultyEmail(e.target.value)}
                    placeholder="faculty@school.in"
                    className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={facultyAddress}
                    onChange={(e) => setFacultyAddress(e.target.value)}
                    placeholder="Faculty Quarters, Block B, Main Campus"
                    className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  Emergency &amp; Medical Contact
                </h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Emergency Contact Person
                    </label>
                    <input
                      type="text"
                      value={facultyEmergencyName}
                      onChange={(e) => setFacultyEmergencyName(e.target.value)}
                      placeholder="Dr. Alok Sharma"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Relationship
                    </label>
                    <input
                      type="text"
                      value={facultyEmergencyRelation}
                      onChange={(e) => setFacultyEmergencyRelation(e.target.value)}
                      placeholder="Spouse / Parent / Sibling"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Emergency Phone Number
                    </label>
                    <input
                      type="tel"
                      value={facultyEmergencyPhone}
                      onChange={(e) => setFacultyEmergencyPhone(e.target.value)}
                      placeholder="+91 98765 00000"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                    <select
                      value={facultyBloodGroup}
                      onChange={(e) => setFacultyBloodGroup(e.target.value)}
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    >
                      <option value="">Not specified</option>
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <Sparkles className="w-4 h-4 text-purple-600" />
                  <h3 className="font-bold text-sm text-slate-900">Workload &amp; Teaching Notes</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Preferred Max Periods / Week
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={facultyMaxPeriods}
                      onChange={(e) => setFacultyMaxPeriods(Number(e.target.value) || 30)}
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Teaching Notes / Lab Focus
                    </label>
                    <input
                      type="text"
                      value={facultyNotes}
                      onChange={(e) => setFacultyNotes(e.target.value)}
                      placeholder="Junior Science practicals"
                      className="w-full h-10 px-3 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb] transition-all"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={isSavingFacultyProfile}
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  {isSavingFacultyProfile ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : facultyProfileSaved ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isSavingFacultyProfile
                      ? 'Saving...'
                      : facultyProfileSaved
                        ? 'Saved Successfully'
                        : 'Save Faculty Profile'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Read-only Assigned Classes & Subjects (managed by Institution) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Assigned Classes &amp; Subjects
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Managed by your institution administrator.
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200/60">
                {classes.length} Sections
              </span>
            </div>

            {classes.length === 0 ? (
              <p className="text-xs text-slate-500">No class or subject assignments yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {classes.map((cls) => {
                  const assignedSubjects: string[] = Array.isArray(cls.subjects) && cls.subjects.length > 0
                    ? cls.subjects
                    : cls.subject
                      ? String(cls.subject).split(',').map((s) => s.trim()).filter(Boolean)
                      : [];
                  return (
                    <div
                      key={cls.id}
                      className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900">{cls.name}</span>
                        {cls.isHomeroom && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                            Homeroom
                          </span>
                        )}
                      </div>
                      {assignedSubjects.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {assignedSubjects.map((sub) => (
                            <span
                              key={`${cls.id}-${sub}`}
                              className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white text-slate-700 border border-slate-200"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">No subject assigned</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      )}

      {facultyActiveTab === 'academic' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 animate-in fade-in duration-200">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Assigned Classes &amp; Course Sections
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Active academic rosters and classroom allocations under your instruction.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200/60">
              {classes.length} Class Sections
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className="p-4 bg-slate-50/70 border border-slate-200/60 rounded-2xl space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-xl text-xs font-extrabold bg-indigo-100 text-indigo-700">
                    {cls.badge || cls.name}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {cls.studentCount || 0} Students
                  </span>
                </div>

                <div>
                  <h4 className="font-bold text-sm text-slate-900">{cls.name}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cls.roomNumber ? `Room ${cls.roomNumber}` : 'Room not specified'} •{' '}
                    {cls.buildingBlock || 'Not specified'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {facultyActiveTab === 'security' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 max-w-2xl animate-in fade-in duration-200">
          <div className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Faculty Security &amp; Access Credentials
                </h3>
                <p className="text-xs text-slate-500">Update your teacher portal password</p>
              </div>
            </div>
          </div>

          {facultyPasswordError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{facultyPasswordError}</span>
            </div>
          )}

          {facultyPasswordSuccess && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-start gap-2.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{facultyPasswordSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdateFacultyPassword} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Current Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showCurrentFacultyPass ? 'text' : 'password'}
                  required
                  value={currentFacultyPassword}
                  onChange={(e) => setCurrentFacultyPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full h-10 px-3 pr-10 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentFacultyPass(!showCurrentFacultyPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showCurrentFacultyPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewFacultyPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newFacultyPassword}
                    onChange={(e) => setNewFacultyPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full h-10 px-3 pr-10 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewFacultyPass(!showNewFacultyPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewFacultyPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confirm New Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmFacultyPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmFacultyPassword}
                    onChange={(e) => setConfirmFacultyPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full h-10 px-3 pr-10 text-xs bg-slate-50/80 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-[#185adb]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmFacultyPass(!showConfirmFacultyPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmFacultyPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isUpdatingFacultyPassword}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
              >
                {isUpdatingFacultyPassword ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating Security Credentials...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Update Password</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {facultyActiveTab === 'employment' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6 max-w-2xl animate-in fade-in duration-200">
          <div className="pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Employment Terms &amp; Verified Records
                </h3>
                <p className="text-xs text-slate-500">
                  Official employment records under institutional governance
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-400 font-medium">Faculty Staff Code</span>
              <span className="font-mono font-bold text-slate-800">
                {teacher?.staff_code || 'Not specified'}
              </span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-400 font-medium">Academic Department</span>
              <span className="font-bold text-slate-800">
                {teacher?.department || 'Not specified'}
              </span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-400 font-medium">Employment Status</span>
              <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                Active &bull; Verified
              </span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-400 font-medium">Date Joined</span>
              <span className="font-semibold text-slate-800">
                {teacher?.date_joined_formatted || teacher?.date_joined || 'Not specified'}
              </span>
            </div>

            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-400 font-medium">Monthly Compensation Tier</span>
              <span className="font-mono font-bold text-slate-800">
                {teacher?.monthly_salary
                  ? `₹${Number(teacher.monthly_salary).toLocaleString('en-IN')}.00`
                  : 'Not specified'}
              </span>
            </div>

            <div className="flex justify-between py-2">
              <span className="text-slate-400 font-medium">Role Permissions</span>
              <span className="font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                Teacher Portal &bull; Attendance &bull; Marks Entry
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
