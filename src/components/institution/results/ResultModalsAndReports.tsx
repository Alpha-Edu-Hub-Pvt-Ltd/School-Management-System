'use client';

import React from 'react';
import { Award, Calendar, Eye, Printer, X } from 'lucide-react';

export interface NewResultExamFormState {
  title: string;
  academic_year: string;
  term: string;
  phase: string;
  target_grades: string[];
  sections: string[];
  subjects: { name: string; code: string; max_marks: number; passing_marks: number; weightage: number }[];
  weightage: number;
  start_date: string;
  end_date: string;
}

interface ReportCardsTabProps {
  students: any[];
  handleViewReportCard: (studentId: string, examId: string) => void;
}

export function ReportCardsDirectoryTab({ students, handleViewReportCard }: ReportCardsTabProps) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-blue-600" />
            <span>Student Cumulative Report Cards Directory</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Official marks sheets, CBSE 9-point grading keys, teacher remarks, and printable PDF documents
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>Batch Print</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th className="py-2.5 px-3 w-[100px]">Student ID</th>
              <th className="py-2.5 px-3 min-w-[180px]">Student Name</th>
              <th className="py-2.5 px-3 w-[120px]">Class & Section</th>
              <th className="py-2.5 px-3 w-[110px]">Percentage</th>
              <th className="py-2.5 px-3 w-[90px]">GPA</th>
              <th className="py-2.5 px-3 w-[110px]">Standing</th>
              <th className="py-2.5 px-3 text-right w-[140px]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  No student evaluation records available for report card generation.
                </td>
              </tr>
            ) : (
              students.map((stu) => (
                <tr key={stu.student_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3 font-mono text-slate-600">
                    {stu.roll_number || stu.student_id}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-900">{stu.student_name}</td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {stu.class_grade} — {stu.section}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                    {stu.percentage}%
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{stu.gpa}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {stu.standing || 'Passed'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleViewReportCard(stu.student_id, stu.exam_id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 rounded-lg transition-colors shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Report Card</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface ResultModalsProps {
  reportCardData: any;
  setReportCardData: React.Dispatch<React.SetStateAction<any>>;
  isCreateExamOpen: boolean;
  setIsCreateExamOpen: (open: boolean) => void;
  newExam: NewResultExamFormState;
  setNewExam: React.Dispatch<React.SetStateAction<NewResultExamFormState>>;
  availableClasses: string[];
  handleCreateExamSubmit: (e: React.FormEvent) => void;
}

export function ResultModals({
  reportCardData,
  setReportCardData,
  isCreateExamOpen,
  setIsCreateExamOpen,
  newExam,
  setNewExam,
  availableClasses,
  handleCreateExamSubmit,
}: ResultModalsProps) {
  return (
    <>
      {reportCardData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between no-print">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">
                  Official Student Cumulative Report Card
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportCardData(null)}
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 overflow-y-auto flex-1 font-serif text-slate-800">
              <div className="text-center pb-4 border-b-2 border-slate-900">
                <div className="w-12 h-12 rounded-2xl bg-blue-700 text-white font-bold text-xl flex items-center justify-center mx-auto mb-2 font-sans shadow-md">
                  α
                </div>
                <h2 className="text-xl font-bold uppercase tracking-wide text-slate-900">
                  {reportCardData.institution?.name || 'Educational Institution'}
                </h2>
                <p className="text-xs text-slate-500 font-sans mt-0.5">
                  Affiliated to Central Board of Secondary Education • Institutional Code: AEH-2026
                </p>
                <p className="text-[11px] text-slate-400 font-sans">
                  {reportCardData.institution?.city || 'Campus'}, {reportCardData.institution?.state || 'State'} • Contact:{' '}
                  {reportCardData.institution?.contact_email || 'admin@institution.edu'}
                </p>
                <div className="mt-3 inline-block px-3 py-1 bg-slate-100 rounded-md text-xs font-bold uppercase tracking-wider font-sans">
                  Continuous & Comprehensive Evaluation Dossier •{' '}
                  {reportCardData.exam?.academic_year || '2026-2027'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs font-sans pb-3 border-b border-slate-200">
                <div>
                  <p>
                    <span className="text-slate-400">Student Name:</span>{' '}
                    <strong className="text-slate-900">{reportCardData.student?.full_name}</strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Admission Code:</span>{' '}
                    <strong className="font-mono">{reportCardData.student?.student_code}</strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Class & Section:</span>{' '}
                    <strong>
                      {reportCardData.student?.class_grade} - {reportCardData.student?.section}
                    </strong>
                  </p>
                </div>
                <div>
                  <p>
                    <span className="text-slate-400">Roll Number:</span>{' '}
                    <strong className="font-mono">{reportCardData.student?.roll_number || '01'}</strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Parent / Guardian:</span>{' '}
                    <strong>{reportCardData.student?.parent_name}</strong>
                  </p>
                  <p>
                    <span className="text-slate-400">Verified Attendance:</span>{' '}
                    <strong className="text-emerald-700 font-mono">
                      {reportCardData.summary?.attendance}
                    </strong>
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider font-sans text-slate-900 mb-2">
                  Part 1: Scholastic Performance ({reportCardData.exam?.title})
                </h4>
                <table className="w-full text-left text-xs border border-slate-300 font-sans border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-300 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="p-2 border-r border-slate-300">Subject</th>
                      <th className="p-2 border-r border-slate-300 text-center">Max Marks</th>
                      <th className="p-2 border-r border-slate-300 text-center">Passing</th>
                      <th className="p-2 border-r border-slate-300 text-center">Marks Scored</th>
                      <th className="p-2 border-r border-slate-300 text-center">Percentage</th>
                      <th className="p-2 border-r border-slate-300 text-center">Grade</th>
                      <th className="p-2 text-center">Grade Point</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reportCardData.scholastic?.map((m: any) => (
                      <tr key={m.subject}>
                        <td className="p-2 border-r border-slate-200 font-semibold">{m.subject}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-mono">{m.max_marks}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-mono">{m.passing_marks}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-blue-900">
                          {m.is_absent ? 'AB' : m.marks_obtained}
                        </td>
                        <td className="p-2 border-r border-slate-200 text-center font-mono">{m.percentage}%</td>
                        <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-[#185adb]">
                          {m.grade}
                        </td>
                        <td className="p-2 text-center font-mono">{m.grade_point}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td className="p-2 border-r border-slate-300">Grand Total</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono">
                        {reportCardData.summary?.totalMax}
                      </td>
                      <td className="p-2 border-r border-slate-300 text-center">—</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono text-blue-900">
                        {reportCardData.summary?.totalObtained}
                      </td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono">
                        {reportCardData.summary?.aggregatePercentage}%
                      </td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono text-[#185adb]">
                        {reportCardData.summary?.overallGrade}
                      </td>
                      <td className="p-2 text-center font-mono">{reportCardData.summary?.cgpa} CGPA</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider font-sans text-slate-900 mb-2">
                  Part 2: Co-Scholastic Assessment & Character Development
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs font-sans">
                  {reportCardData.coScholastic?.map((item: any) => (
                    <div key={item.area} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-slate-800">{item.area}</span>
                        <span className="font-mono text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded">
                          Grade {item.grade}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{item.descriptive}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t-2 border-slate-900 font-sans text-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">
                      Evaluation Verdict
                    </span>
                    <strong className="text-sm font-bold text-emerald-800">
                      {reportCardData.summary?.resultVerdict}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono text-right">
                      Class Standing
                    </span>
                    <strong className="text-sm font-bold text-blue-800 text-right block">
                      Rank #{reportCardData.summary?.classRank} of{' '}
                      {reportCardData.summary?.totalClassStudents}
                    </strong>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                  <strong>Class Teacher Remarks:</strong> {reportCardData.remarks?.classTeacher}
                </div>

                <div className="pt-8 grid grid-cols-3 text-center text-xs">
                  <div>
                    <div className="border-t border-slate-400 w-32 mx-auto mb-1" />
                    <span>Parent / Guardian</span>
                  </div>
                  <div>
                    <div className="border-t border-slate-400 w-32 mx-auto mb-1" />
                    <span>Class Teacher</span>
                  </div>
                  <div>
                    <div className="border-t border-slate-400 w-32 mx-auto mb-1" />
                    <span>Principal / Headmaster</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {isCreateExamOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Configure Academic Examination</h3>
                  <p className="text-xs text-slate-400">
                    Establish examination cycle, phase, and subject papers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateExamOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExamSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Examination Title *</label>
                <input
                  type="text"
                  required
                  value={newExam.title}
                  onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
                  placeholder="e.g. Periodic Assessment 2 / Term 1 Midterms 2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Year</label>
                  <select
                    value={newExam.academic_year}
                    onChange={(e) => setNewExam({ ...newExam, academic_year: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="2026-2027">2026-2027</option>
                    <option value="2025-2026">2025-2026</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Examination Phase</label>
                  <select
                    value={newExam.phase}
                    onChange={(e) => setNewExam({ ...newExam, phase: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="Unit Test">Unit Test</option>
                    <option value="Periodic Assessment">Periodic Assessment</option>
                    <option value="Mid-Term Examination">Mid-Term Examination</option>
                    <option value="Half-Yearly Examination">Half-Yearly Examination</option>
                    <option value="Pre-Board Examination">Pre-Board Examination</option>
                    <option value="Annual Examination">Annual Examination</option>
                    <option value="Final Examination">Final Examination</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Applicable Classes *</label>
                  <select
                    value={newExam.target_grades[0]}
                    onChange={(e) => setNewExam({ ...newExam, target_grades: [e.target.value] })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-semibold"
                  >
                    {(availableClasses.length > 0
                      ? availableClasses
                      : ['Class 10', 'Class 9', 'Class 8', 'Class 11', 'Class 12']
                    ).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Weightage (%)</label>
                  <input
                    type="number"
                    value={newExam.weightage}
                    onChange={(e) => setNewExam({ ...newExam, weightage: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Commencement Date *</label>
                  <input
                    type="date"
                    required
                    value={newExam.start_date}
                    onChange={(e) => setNewExam({ ...newExam, start_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Conclusion Date *</label>
                  <input
                    type="date"
                    required
                    value={newExam.end_date}
                    onChange={(e) => setNewExam({ ...newExam, end_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateExamOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs"
                >
                  Schedule Examination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
