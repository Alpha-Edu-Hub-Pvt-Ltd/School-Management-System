'use client';

import React from 'react';
import {
  Award,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Download,
  Loader2,
  Plus,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface TeacherAcademicAndStudentsTabsProps {
  activeNav: string;
  data: any;
  classes: any[];
  allStudents: any[];
  filteredStudents: any[];
  selectedMarksClass: string;
  setSelectedMarksClass: (cls: string) => void;
  handleSaveMarks: (e: React.SyntheticEvent) => void;
  marksSaving: boolean;
  marksSaved: boolean;
  studentSearchTerm: string;
  setStudentSearchTerm: (q: string) => void;
  studentClassFilter: string;
  setStudentClassFilter: (cls: string) => void;
  setActiveNav: (nav: any) => void;
}

export function TeacherAcademicAndStudentsTabs({
  activeNav,
  data,
  classes,
  allStudents,
  filteredStudents,
  selectedMarksClass,
  setSelectedMarksClass,
  handleSaveMarks,
  marksSaving,
  marksSaved,
  studentSearchTerm,
  setStudentSearchTerm,
  studentClassFilter,
  setStudentClassFilter,
  setActiveNav,
}: TeacherAcademicAndStudentsTabsProps) {
  if (activeNav === 'examinations') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Live Examination Roster
            </span>
            <span className="text-xs font-bold text-slate-800">
              {data?.examDuties?.length || 0} Invigilation Duties Assigned
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Official examination hall invigilation &amp; paper evaluation
          </span>
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-900 mb-2.5 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-blue-600" />
            <span>Your Scheduled Examination Duties</span>
          </h4>
          {!data?.examDuties || data.examDuties.length === 0 ? (
            <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
              <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">No Invigilation Duties Assigned</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Campus Administration has not assigned any hall supervision duties for your profile yet.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs divide-y divide-slate-100">
              {data.examDuties.map((duty: any, idx: number) => (
                <div
                  key={duty.id || idx}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h5 className="text-xs font-bold text-slate-900">
                          {duty.exam_title || 'Academic Examination'}
                        </h5>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-700">
                          {duty.role || 'Invigilator'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Hall / Room:{' '}
                        <span className="font-semibold text-slate-800">
                          {duty.room_number || 'Main Examination Hall'}
                        </span>
                        {duty.exam_phase ? ` • Phase: ${duty.exam_phase}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 self-end sm:self-center">
                    <span className="text-[10px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-md flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>
                        {duty.exam_date
                          ? new Date(duty.exam_date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })
                          : 'Scheduled'}
                      </span>
                      <span>•</span>
                      <span>
                        {duty.start_time || '09:00 AM'} - {duty.end_time || '12:00 PM'}
                      </span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Active Institutional Examinations ({data?.examinations?.length || 0})</span>
            </h4>
            <button
              type="button"
              onClick={() => setActiveNav('marks')}
              className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
            >
              <span>Jump to Marks Entry Register</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!data?.examinations || data.examinations.length === 0 ? (
            <div className="bg-white rounded-xl p-6 border border-slate-200/80 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">No Published Examinations</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Upcoming unit tests, periodic assessments, and term examinations will appear here
                once published by Campus Admin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.examinations.map((ex: any) => (
                <div
                  key={ex.id}
                  className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {ex.phase}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {ex.status}
                      </span>
                    </div>
                    <h5 className="text-xs font-bold text-slate-900 mt-2 line-clamp-1">{ex.title}</h5>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {ex.academic_year} • Classes:{' '}
                      <span className="font-semibold text-slate-700">
                        {Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}
                      </span>
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 text-[10px]">
                      {ex.start_date
                        ? new Date(ex.start_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : 'TBD'}{' '}
                      -{' '}
                      {ex.end_date
                        ? new Date(ex.end_date).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : 'TBD'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveNav('marks')}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] transition-colors cursor-pointer"
                    >
                      Grade Papers
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeNav === 'marks') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full border border-indigo-200">
            Automated Grade Calculation
          </span>

          <div className="flex items-center gap-2">
            <select
              value={selectedMarksClass}
              onChange={(e) => setSelectedMarksClass(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSaveMarks}
              disabled={marksSaving}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              {marksSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              <span>{marksSaved ? 'Grades Saved!' : 'Save Scores'}</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                <th className="pb-2 px-2">Roll #</th>
                <th className="pb-2 px-2">Student Name</th>
                <th className="pb-2 px-2">Class</th>
                <th className="pb-2 px-2">Score (Max 100)</th>
                <th className="pb-2 px-2">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allStudents.map((s: any) => {
                const score = s.marks !== undefined && s.marks !== null ? s.marks : '';
                const grade =
                  score !== ''
                    ? score >= 90
                      ? 'A+'
                      : score >= 80
                      ? 'A'
                      : score >= 70
                      ? 'B'
                      : 'C'
                    : 'Yet to mark';
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                    <td className="py-2 px-2 font-semibold text-slate-900">{s.full_name}</td>
                    <td className="py-2 px-2 text-slate-600">
                      {s.class_grade} - {s.section}
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="Yet to mark"
                        defaultValue={score}
                        className="w-24 px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-center font-bold text-xs"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[9px] font-bold border',
                          score !== ''
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        )}
                      >
                        {grade}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeNav === 'materials') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            Digital Problem Sets &amp; Resources
          </span>
          <button
            type="button"
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Upload Document</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[9px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                Class 10 • PDF
              </span>
              <h4 className="text-xs font-bold text-slate-900 mt-2">
                Quadratic Equations Complete Formula Bank
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">2.4 MB • 42 Downloads</p>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
              <span className="text-[10px] text-slate-400">Term 1 Revision</span>
              <button
                type="button"
                className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]"
              >
                <Download className="w-3 h-3" /> Download
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                Class 9 • Worksheets
              </span>
              <h4 className="text-xs font-bold text-slate-900 mt-2">
                Euclidean Geometry &amp; Circle Theorems Exercises
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">1.8 MB • 35 Downloads</p>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
              <span className="text-[10px] text-slate-400">Classwork Solutions</span>
              <button
                type="button"
                className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]"
              >
                <Download className="w-3 h-3" /> Download
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
            <div>
              <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                Class 11 • Practical
              </span>
              <h4 className="text-xs font-bold text-slate-900 mt-2">
                Applied Statistics &amp; Probability Numerical Guide
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">3.1 MB • 18 Downloads</p>
            </div>
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
              <span className="text-[10px] text-slate-400">Supplementary Material</span>
              <button
                type="button"
                className="text-indigo-600 font-semibold hover:underline flex items-center gap-1 text-[11px]"
              >
                <Download className="w-3 h-3" /> Download
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeNav === 'syllabus') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
          <span className="text-[11px] text-slate-500 font-medium">
            Session 2026–2027 Milestone Tracking
          </span>
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            Term 1: 68% Completed
          </span>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
          <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-indigo-900">Class 10 Mathematics Syllabus Progress</span>
              <span className="font-bold text-indigo-700">68%</span>
            </div>
            <div className="w-full bg-white h-1.5 rounded-full overflow-hidden mt-1.5">
              <div className="bg-indigo-600 h-full rounded-full" style={{ width: '68%' }} />
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">Unit 1: Real Numbers &amp; Polynomials</div>
                <div className="text-[10px] text-slate-500">12 Periods • Term Evaluation Completed</div>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                Done
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">
                  Unit 2: Linear Equations in Two Variables
                </div>
                <div className="text-[10px] text-slate-500">14 Periods • Unit Test Assessed</div>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                Done
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">Unit 3: Quadratic Equations</div>
                <div className="text-[10px] text-slate-500">16 Periods • Currently In Session</div>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-700">
                In Progress
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900">Unit 4: Arithmetic Progressions</div>
                <div className="text-[10px] text-slate-500">12 Periods • Starting Next Week</div>
              </div>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                Upcoming
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeNav === 'students') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded-full border border-slate-200">
              {filteredStudents.length} Students Listed
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={studentSearchTerm}
              onChange={(e) => setStudentSearchTerm(e.target.value)}
              placeholder="Search name or roll #..."
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs w-44"
            />
            <select
              value={studentClassFilter}
              onChange={(e) => setStudentClassFilter(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
            >
              <option value="all">All Grades</option>
              <option value="10">Class 10</option>
              <option value="9">Class 9</option>
            </select>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[11px]">
                <th className="pb-2 px-2">Roll #</th>
                <th className="pb-2 px-2">Student Name</th>
                <th className="pb-2 px-2">Code</th>
                <th className="pb-2 px-2">Class &amp; Section</th>
                <th className="pb-2 px-2">Attendance</th>
                <th className="pb-2 px-2">Fee Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((s: any) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-2 font-bold text-slate-700">{s.roll_number || '—'}</td>
                  <td className="py-2.5 px-2 font-semibold text-slate-900">{s.full_name}</td>
                  <td className="py-2.5 px-2 text-slate-400 font-mono text-[10px]">
                    {s.student_code}
                  </td>
                  <td className="py-2.5 px-2 text-slate-700">
                    {s.class_grade} - {s.section}
                  </td>
                  <td className="py-2.5 px-2 font-semibold text-emerald-600">
                    {s.attendance_percentage ? `${s.attendance_percentage}%` : 'Yet to mark'}
                  </td>
                  <td className="py-2.5 px-2">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {s.fee_status || 'Not specified'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return null;
}
