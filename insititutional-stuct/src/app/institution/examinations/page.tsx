'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Award, Plus, Calendar, Clock, MapPin,
  CheckCircle2, Check, X, ArrowRight, Loader2,
  RefreshCw, FileSpreadsheet, Eye, SlidersHorizontal,
  ChevronRight, AlertCircle, BookOpen, UserCheck
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

export default function ExaminationsModule() {
  const { institution } = useInstitution();
  const [exams, setExams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhase, setSelectedPhase] = useState('All');
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  const [newExam, setNewExam] = useState({
    title: '',
    academic_year: '2026-2027',
    term: 'Term 1',
    phase: 'Mid-Term',
    target_grades: ['Class 10'],
    sections: ['A'],
    subjects: [
      { name: 'Mathematics', code: 'MATH-10', max_marks: 100, passing_marks: 33, weightage: 100 },
      { name: 'Science', code: 'SCI-10', max_marks: 100, passing_marks: 33, weightage: 100 },
      { name: 'English', code: 'ENG-10', max_marks: 100, passing_marks: 33, weightage: 100 },
      { name: 'Social Science', code: 'SST-10', max_marks: 100, passing_marks: 33, weightage: 100 },
      { name: 'Hindi', code: 'HIN-10', max_marks: 100, passing_marks: 33, weightage: 100 },
    ],
    weightage: 100,
    start_date: '2026-11-25',
    end_date: '2026-12-05',
  });

  const cacheKey = `exams_${institution?.id || 'default'}`;

  const fetchExams = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any[]>(cacheKey);
        if (cached) {
          setExams(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch('/api/institution/examinations');
      const data = await res.json();
      if (data.success && data.examinations) {
        setExams(data.examinations);
        setClientNavCache(cacheKey, data.examinations);
      }
    } catch (err) {
      console.error('Failed to load examinations:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any[]>(cacheKey);
      if (cached) {
        setExams(cached);
        setLoading(false);
        return;
      }
    }
    fetchExams();
  }, [institution?.id]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/institution/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newExam),
      });
      const data = await res.json();
      if (data.success) {
        setIsAddModalOpen(false);
        setActionSuccessMsg('Examination created and scheduled in database.');
        setNewExam({
          title: '',
          academic_year: '2026-2027',
          term: 'Term 1',
          phase: 'Mid-Term',
          target_grades: ['Class 10'],
          sections: ['A'],
          subjects: [
            { name: 'Mathematics', code: 'MATH-10', max_marks: 100, passing_marks: 33, weightage: 100 },
            { name: 'Science', code: 'SCI-10', max_marks: 100, passing_marks: 33, weightage: 100 },
            { name: 'English', code: 'ENG-10', max_marks: 100, passing_marks: 33, weightage: 100 },
            { name: 'Social Science', code: 'SST-10', max_marks: 100, passing_marks: 33, weightage: 100 },
            { name: 'Hindi', code: 'HIN-10', max_marks: 100, passing_marks: 33, weightage: 100 },
          ],
          weightage: 100,
          start_date: '2026-11-25',
          end_date: '2026-12-05',
        });
        invalidateClientNavCache('exams_');
        fetchExams(true);
        setTimeout(() => setActionSuccessMsg(null), 3000);
      }
    } catch (err) {
      console.error('Error creating exam:', err);
    }
  };

  const handleStatusTransition = async (examId: string, newStatus: string) => {
    try {
      const res = await fetch('/api/institution/examinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: examId, status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMsg(`Examination marked as ${newStatus}.`);
        invalidateClientNavCache('exams_');
        fetchExams(true);
        setTimeout(() => setActionSuccessMsg(null), 3000);
      }
    } catch (err) {
      console.error('Status transition error:', err);
    }
  };

  const filteredExams = exams.filter((ex) => {
    const matchesSearch = ex.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ex.academic_year?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ex.term?.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (selectedPhase !== 'All' && ex.phase !== selectedPhase) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {actionSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccessMsg}</span>
          </div>
          <button onClick={() => setActionSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Curriculum & Evaluation</span>
            <span className="text-blue-300">•</span>
            <span>{institution?.name || 'Educational Institution'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            Examination Management Workspace
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure examination phases, timetable date sheets, hall tickets, evaluation lifecycle, and academic results
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => fetchExams(true)}
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors"
            title="Refresh database"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
          </button>

          <Link
            href="/institution/results"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <span>Marks & Results Overview</span>
          </Link>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Examination</span>
          </button>
        </div>
      </div>

      {/* Administrative KPIs (Subtle Colors & Borders) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-2xl p-4 border border-blue-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-blue-100/70 text-blue-700 border border-blue-200/70">
              EXAM CYCLES
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <Calendar className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-slate-900 block leading-tight">{exams.length}</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Configured exam cycles in DB</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-2xl p-4 border border-emerald-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-emerald-100/70 text-emerald-700 border border-emerald-200/70">
              PUBLISHED
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-emerald-600 block leading-tight">
              {exams.filter((e) => e.status === 'Published').length}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Live student visible results</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-indigo-50/60 via-white to-white rounded-2xl p-4 border border-indigo-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-indigo-100/70 text-indigo-700 border border-indigo-200/70">
              ACADEMIC YEAR
            </span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <Award className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-indigo-700 block leading-tight">2026–27</span>
            <span className="text-[11px] text-slate-500 block mt-0.5">CBSE Affiliation AY</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-2xl p-4 border border-amber-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-amber-100/70 text-amber-700 border border-amber-200/70">
              UNDER EVALUATION
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-amber-600 block leading-tight">
              {exams.filter((e) => ['Marks Entry', 'Under Evaluation', 'Ongoing'].includes(e.status)).length}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">Active grading workflows</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search examinations by title, academic year, term..."
            className="w-full pl-3 pr-3 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-slate-400 font-semibold text-[11px]">Phase:</span>
          <select
            value={selectedPhase}
            onChange={(e) => setSelectedPhase(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none"
          >
            <option value="All">All Examination Phases</option>
            <option value="Unit Test">Unit Test</option>
            <option value="Periodic Assessment">Periodic Assessment</option>
            <option value="Mid-Term">Mid-Term</option>
            <option value="Half-Yearly">Half-Yearly</option>
            <option value="Pre-Board">Pre-Board</option>
            <option value="Annual Exam">Annual Exam</option>
            <option value="Practical Exam">Practical Exam</option>
            <option value="Supplementary">Supplementary</option>
            <option value="Custom">Custom Assessment</option>
          </select>
        </div>
      </div>

      {/* Examination Directory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={`exam-skel-${idx}`} className="bg-white rounded-2xl p-4.5 border border-slate-200 animate-pulse space-y-3">
              <div className="h-5 bg-slate-100 rounded w-1/3" />
              <div className="h-4 bg-slate-100 rounded w-2/3" />
              <div className="h-16 bg-slate-50 rounded" />
            </div>
          ))
        ) : filteredExams.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/80">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Calendar className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-slate-800">No Examinations Found</h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4 leading-relaxed">
              No examination cycles have been configured in the database yet. Click below to schedule a new examination.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors shadow-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Configure Examination</span>
            </button>
          </div>
        ) : (
          filteredExams.map((ex) => (
            <div key={ex.id} className="bg-white rounded-2xl p-4.5 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200/60">
                    {ex.phase}
                  </span>
                  <span className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-bold',
                    ex.status === 'Published' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                    ex.status === 'Approved' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                    ex.status === 'Marks Entry' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                    'bg-slate-100 text-slate-700'
                  )}>
                    {ex.status}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 mt-2 line-clamp-1">{ex.title}</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {ex.academic_year} • {ex.term}
                </p>

                <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Classes</span>
                    <span className="font-semibold text-slate-800">
                      {Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Weightage</span>
                    <span className="font-semibold text-slate-800">{ex.weightage || 100}%</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Commencement</span>
                    <span className="font-semibold text-slate-700">{ex.start_date || 'TBD'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Conclusion</span>
                    <span className="font-semibold text-slate-700">{ex.end_date || 'TBD'}</span>
                  </div>
                </div>
              </div>

              {/* Lifecycle Controls */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {ex.status === 'Draft' && (
                    <button
                      onClick={() => handleStatusTransition(ex.id, 'Scheduled')}
                      className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 border border-blue-200 rounded-lg transition-colors"
                    >
                      Schedule
                    </button>
                  )}
                  {ex.status === 'Scheduled' && (
                    <button
                      onClick={() => handleStatusTransition(ex.id, 'Ongoing')}
                      className="px-2.5 py-1 text-[11px] font-semibold text-amber-600 hover:bg-amber-50 border border-amber-200 rounded-lg transition-colors"
                    >
                      Mark Ongoing
                    </button>
                  )}
                  {ex.status === 'Ongoing' && (
                    <button
                      onClick={() => handleStatusTransition(ex.id, 'Marks Entry')}
                      className="px-2.5 py-1 text-[11px] font-semibold text-purple-600 hover:bg-purple-50 border border-purple-200 rounded-lg transition-colors"
                    >
                      Open Marks Entry
                    </button>
                  )}
                  {ex.status === 'Marks Entry' && (
                    <button
                      onClick={() => handleStatusTransition(ex.id, 'Under Evaluation')}
                      className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 border border-indigo-200 rounded-lg transition-colors"
                    >
                      Submit Evaluation
                    </button>
                  )}
                </div>

                <Link
                  href="/institution/results"
                  className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  <span>Enter Marks & Results</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Configure Exam Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Configure Academic Examination</h3>
                  <p className="text-xs text-slate-400">Establish examination cycle, phase, and subject papers</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="p-6 space-y-4 text-xs">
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

              <div className="grid grid-cols-3 gap-3">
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
                  <label className="block font-semibold text-slate-700 mb-1">Term</label>
                  <select
                    value={newExam.term}
                    onChange={(e) => setNewExam({ ...newExam, term: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="Term 1">Term 1</option>
                    <option value="Term 2">Term 2</option>
                    <option value="Annual">Annual</option>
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
                    <option value="Mid-Term">Mid-Term</option>
                    <option value="Half-Yearly">Half-Yearly</option>
                    <option value="Pre-Board">Pre-Board</option>
                    <option value="Annual Exam">Annual Exam</option>
                    <option value="Practical Exam">Practical Exam</option>
                    <option value="Supplementary">Supplementary</option>
                    <option value="Custom">Custom Assessment</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Class</label>
                  <select
                    value={newExam.target_grades[0]}
                    onChange={(e) => setNewExam({ ...newExam, target_grades: [e.target.value] })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                  >
                    <option value="Class 10">Class 10</option>
                    <option value="Class 9">Class 9</option>
                    <option value="Class 8">Class 8</option>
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
                  <label className="block font-semibold text-slate-700 mb-1">Commencement Date</label>
                  <input
                    type="date"
                    value={newExam.start_date}
                    onChange={(e) => setNewExam({ ...newExam, start_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Conclusion Date</label>
                  <input
                    type="date"
                    value={newExam.end_date}
                    onChange={(e) => setNewExam({ ...newExam, end_date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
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
    </div>
  );
}
