'use client';

import React, { useEffect, useState } from 'react';
import { Printer, Search, Loader2, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';

export default function ExamControllerHallTicketsPage() {
  const { institution } = useInstitution();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [previewStudent, setPreviewStudent] = useState<any | null>(null);

  useEffect(() => {
    fetch('/api/institution/exam-controller', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setData(d);
          if (d.exams?.[0]?.id) setSelectedExamId(d.exams[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center text-xs text-slate-400 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#b45309]" />
        <span>Loading seating &amp; admit cards...</span>
      </div>
    );
  }

  const exams: any[] = data?.exams || [];
  const papers: any[] = (data?.papers || []).filter((p: any) => !selectedExamId || p.exam_id === selectedExamId);
  const seating: any[] = (data?.seating || []).filter((s: any) => !selectedExamId || s.exam_id === selectedExamId);
  const students: any[] = data?.students || [];
  const activeExam = exams.find((e) => e.id === selectedExamId) || null;

  const seatingMap = new Map<string, any>();
  for (const s of seating) seatingMap.set(s.student_id, s);

  const grades = Array.from(new Set(students.map((s) => s.class_grade).filter(Boolean))).sort();

  const filteredStudents = students.filter((stu) => {
    if (gradeFilter !== 'ALL' && stu.class_grade !== gradeFilter) return false;
    if (
      activeExam &&
      Array.isArray(activeExam.target_grades) &&
      activeExam.target_grades.length > 0 &&
      !activeExam.target_grades.some(
        (g: string) => String(g).toLowerCase() === String(stu.class_grade || '').toLowerCase()
      )
    ) {
      return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      stu.full_name.toLowerCase().includes(q) ||
      stu.student_code.toLowerCase().includes(q)
    );
  });

  const previewSeat = previewStudent ? seatingMap.get(previewStudent.id) : null;
  const previewPapers = previewStudent
    ? papers.filter(
        (p) =>
          String(p.class_grade || '').toLowerCase() === String(previewStudent.class_grade || '').toLowerCase() &&
          (!p.section || !previewStudent.section || p.section.toUpperCase() === previewStudent.section.toUpperCase())
      )
    : [];

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#b45309]"
          >
            {exams.length === 0 ? (
              <option value="">No Examinations</option>
            ) : (
              exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))
            )}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#b45309]"
          >
            <option value="ALL">All Grades</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search student or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#b45309] w-56"
          />
        </div>
      </div>

      {/* Admit Card Readiness Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="py-14 text-center text-xs text-slate-400">
            No matching candidates for this examination.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 text-left border-b border-slate-100">
                  <th className="py-2.5 px-4 font-semibold">Candidate</th>
                  <th className="py-2.5 px-4 font-semibold">Class</th>
                  <th className="py-2.5 px-4 font-semibold">Seating Allocation</th>
                  <th className="py-2.5 px-4 font-semibold">Fee Clearance</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Admit Card</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((stu) => {
                  const seat = seatingMap.get(stu.id);
                  const cleared = stu.fee_status === 'paid';
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{stu.full_name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {stu.student_code} {stu.roll_number ? `· Roll ${stu.roll_number}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700">
                        {stu.class_grade} {stu.section ? `- ${stu.section}` : ''}
                      </td>
                      <td className="py-2.5 px-4">
                        {seat ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-[#b45309] font-mono text-[11px] font-semibold">
                            Rm {seat.room_number} · Desk {seat.desk_number}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Unassigned</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            cleared ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {cleared ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                          <span>{cleared ? 'Cleared' : stu.fee_status || 'Pending'}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewStudent(stu)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b45309] hover:bg-[#92400e] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Hall Ticket</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Admit Card Modal */}
      {previewStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between print:hidden">
              <span className="text-xs font-bold text-slate-700">Admit Card Preview</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#b45309] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewStudent(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="border-b-2 border-slate-800 pb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {institution?.app_display_name || institution?.name || 'Institution'}
                  </h3>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#b45309] mt-0.5">
                    Examination Hall Ticket · {activeExam?.title || 'Examination'}
                  </div>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-600">
                  <div>AY {activeExam?.academic_year || '2026-27'}</div>
                  <div>ID: {previewStudent.student_code}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Candidate</div>
                  <div className="font-bold text-slate-900 mt-0.5">{previewStudent.full_name}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Class &amp; Sec</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {previewStudent.class_grade} {previewStudent.section ? `- ${previewStudent.section}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Exam Room</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {previewSeat ? `Room ${previewSeat.room_number}` : 'As Notified'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Seat / Desk</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {previewSeat ? `Desk #${previewSeat.desk_number}` : 'Open'}
                  </div>
                </div>
              </div>

              <table className="w-full border border-slate-200 rounded-lg overflow-hidden">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-left">
                    <th className="py-2 px-3 font-semibold">Subject</th>
                    <th className="py-2 px-3 font-semibold">Paper Code</th>
                    <th className="py-2 px-3 font-semibold">Date</th>
                    <th className="py-2 px-3 font-semibold">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewPapers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-4 px-3 text-center text-slate-400">
                        No subject papers scheduled for this grade yet.
                      </td>
                    </tr>
                  ) : (
                    previewPapers.map((p: any) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{p.subject}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{p.paper_code || '—'}</td>
                        <td className="py-2 px-3 tabular-nums">{p.exam_date || 'TBD'}</td>
                        <td className="py-2 px-3 tabular-nums">
                          {p.start_time && p.end_time ? `${p.start_time} – ${p.end_time}` : 'TBD'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="pt-6 flex items-center justify-between text-[11px] text-slate-500">
                <span>Candidate Signature</span>
                <span>Controller of Examinations</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
