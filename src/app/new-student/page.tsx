'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Award,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  FileText,
  AlertCircle,
  GraduationCap,
  ChevronRight,
  ShieldCheck,
  User,
  ArrowLeft,
  Loader2,
  BookOpen,
} from 'lucide-react';

export default function StudentDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);

  useEffect(() => {
    async function loadStudentExams() {
      try {
        setLoading(true);
        const res = await fetch('/api/student/examinations');
        const json = await res.json();
        if (json.success) {
          setData(json);
          if (json.examinations && json.examinations.length > 0) {
            setSelectedExamId(json.examinations[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load student examinations:', err);
      } finally {
        setLoading(false);
      }
    }
    loadStudentExams();
  }, []);

  const student = data?.student;
  const exams = data?.examinations || [];
  const activeExam = exams.find((e: any) => e.id === selectedExamId) || exams[0];

  return (
    <main className="min-h-screen bg-[#F8FAFC] pb-16">
      {/* Top Banner / Student Navigation */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-black text-lg hover:bg-blue-100 transition-colors"
            >
              α
            </Link>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900 leading-tight">
                Student Examination Portal
              </h1>
              <p className="text-[11px] text-slate-500 font-medium">
                Alpha Edu Hub Academic Session 2026-27
              </p>
            </div>
          </div>

          {student && (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <span className="text-xs font-bold text-slate-900 block">
                  {student.first_name} {student.last_name || ''}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {student.class_grade} - {student.section} • Roll No: {student.roll_number || '01'}
                </span>
              </div>
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                {student.first_name?.[0] || 'S'}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {loading ? (
          <div className="py-24 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
            <p className="text-xs font-bold text-slate-700">Loading Examination Timetable & Seating...</p>
          </div>
        ) : exams.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center max-w-xl mx-auto shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
              <Calendar className="w-8 h-8" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">No Published Examinations Yet</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto leading-relaxed">
              Examinations scheduled for your class ({student?.class_grade || 'Class 10'}) will appear here once officially published by the school administration.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Student Dossier Strip */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-500 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-blue-500/20">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {student?.first_name} {student?.last_name || ''}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Enrolled Candidate
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 font-medium">
                    Enrolled Class: <span className="font-bold text-slate-900">{student?.class_grade} (Section {student?.section})</span> • Admission No: <span className="font-bold text-slate-900">{student?.admission_number || 'ADM-2026-089'}</span>
                  </p>
                </div>
              </div>

              {activeExam?.seating && (
                <div className="bg-blue-50/80 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">Assigned Examination Desk</span>
                    <span className="text-xs font-extrabold text-blue-900">
                      Hall: {activeExam.seating.room_number} • Desk #{activeExam.seating.desk_number} ({activeExam.seating.seat_label || 'Seat A'})
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Examination Cycle Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {exams.map((ex: any) => (
                <button
                  key={ex.id}
                  onClick={() => setSelectedExamId(ex.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    activeExam?.id === ex.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                  }`}
                >
                  <span>{ex.title}</span>
                  <span className={`ml-2 text-[10px] px-1.5 py-0.2 rounded-full ${
                    activeExam?.id === ex.id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {ex.phase}
                  </span>
                </button>
              ))}
            </div>

            {activeExam && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left 2 Cols: Timetable Papers */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Subject Examination Schedule</h3>
                        <p className="text-xs text-slate-500 font-medium mt-0.5">
                          {activeExam.title} • {activeExam.academic_year}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {activeExam.status}
                      </span>
                    </div>

                    {(!activeExam.papers || activeExam.papers.length === 0) ? (
                      <div className="py-8 text-center text-slate-400">
                        <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">Subject Papers Not Published</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">The detailed paper timetable is currently being finalized.</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 mt-2">
                        {activeExam.papers.map((paper: any, idx: number) => (
                          <div key={paper.id || idx} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                                {idx + 1}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="text-xs font-bold text-slate-900">{paper.subject}</h4>
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                    {paper.paper_code || 'CODE'}
                                  </span>
                                  <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded">
                                    {paper.exam_mode || 'Written'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                                  <span className="flex items-center gap-1 font-semibold text-slate-700">
                                    <Calendar className="w-3 h-3 text-slate-400" />
                                    {paper.exam_date ? new Date(paper.exam_date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Date TBA'}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    {paper.start_time} - {paper.end_time} ({paper.duration_minutes || 180} mins)
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right self-end sm:self-center">
                              <span className="text-xs font-bold text-slate-800 block">
                                Max Marks: {paper.max_marks || 100}
                              </span>
                              <span className="text-[10px] text-slate-500 font-medium">
                                Pass Mark: {paper.passing_marks || 33}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Published Results if available */}
                  {activeExam.isResultsPublished && activeExam.results?.length > 0 && (
                    <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-2xs">
                      <div className="flex items-center justify-between pb-3 border-b border-emerald-100 mb-3">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <h3 className="text-sm font-bold text-slate-900">Official Examination Results</h3>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Results Published
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {activeExam.results.map((res: any, idx: number) => (
                          <div key={res.id || idx} className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                            <span className="text-[10px] font-semibold text-slate-500 block truncate">{res.subject}</span>
                            <span className="text-base font-extrabold text-slate-900 block mt-0.5">{res.marks_obtained} / {res.max_marks || 100}</span>
                            <span className="text-[10px] font-bold text-emerald-600">Grade: {res.grade || 'A'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Col: Hall Allocation & Official Instructions */}
                <div className="space-y-4">
                  {/* Seating Dossier Card */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-3">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      <span>Exam Hall & Desk Allocation</span>
                    </h3>

                    {activeExam.seating ? (
                      <div className="space-y-3 text-xs">
                        <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl">
                          <span className="text-[10px] font-bold text-blue-800 uppercase block">Examination Hall</span>
                          <span className="text-sm font-extrabold text-blue-900">{activeExam.seating.room_number}</span>
                          <span className="text-[10px] text-blue-700 block mt-0.5">Main Academic Wing • Verified Desk Placement</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-500 block">Desk Number</span>
                            <span className="text-sm font-black text-slate-900">#{activeExam.seating.desk_number}</span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                            <span className="text-[10px] text-slate-500 block">Seat Coordinate</span>
                            <span className="text-sm font-black text-slate-900">{activeExam.seating.seat_label || 'R1-C1'}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                        <MapPin className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                        <span className="font-bold text-slate-700 block">Desk Allocation Pending</span>
                        <span>Seating arrangement is finalized 24 hours prior to commencement.</span>
                      </div>
                    )}
                  </div>

                  {/* Official Exam Instructions */}
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Examination Conduct & Instructions</span>
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line font-medium">
                      {activeExam.instructions}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
