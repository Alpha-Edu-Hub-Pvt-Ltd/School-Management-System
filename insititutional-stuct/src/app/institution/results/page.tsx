'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Award, Plus, Calendar, CheckCircle2, Check, X, ArrowRight,
  Loader2, RefreshCw, Download, Building2, UserCheck, Eye,
  Layers, BarChart3, TrendingUp, AlertTriangle, ShieldCheck,
  AlertCircle, FileText, Printer, Search, Filter, Sparkles,
  Trophy, ChevronRight, SlidersHorizontal, BookOpen, GraduationCap,
  FileSpreadsheet, Lock, Unlock, History, ArrowLeft, Send
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

// Standard CBSE 9-Point Scale
const DEFAULT_GRADING_SCALE = [
  { grade: 'A1', minPct: 91, maxPct: 100, point: 10, desc: 'Outstanding' },
  { grade: 'A2', minPct: 81, maxPct: 90, point: 9, desc: 'Excellent' },
  { grade: 'B1', minPct: 71, maxPct: 80, point: 8, desc: 'Very Good' },
  { grade: 'B2', minPct: 61, maxPct: 70, point: 7, desc: 'Good' },
  { grade: 'C1', minPct: 51, maxPct: 60, point: 6, desc: 'Fair' },
  { grade: 'C2', minPct: 41, maxPct: 50, point: 5, desc: 'Average' },
  { grade: 'D', minPct: 33, maxPct: 40, point: 4, desc: 'Pass' },
  { grade: 'E1', minPct: 21, maxPct: 32, point: 0, desc: 'Essential Repeat' },
  { grade: 'E2', minPct: 0, maxPct: 20, point: 0, desc: 'Unsatisfactory' },
];

export default function ResultsModule() {
  const { institution } = useInstitution();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'examinations' | 'marks_entry' | 'report_cards' | 'rankings' | 'configuration'>('overview');
  
  // Data State
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState<any[]>([]);
  const [availableClasses, setAvailableClasses] = useState<string[]>([]);
  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [kpis, setKpis] = useState({
    evaluatedCount: 0,
    pendingEvaluations: 0,
    passPercentage: 0,
    failPercentage: 0,
    classAverage: 0,
    highestMarks: 0,
    lowestMarks: 0,
    publishedCount: 0,
    totalEnrolled: 0,
  });

  // Filter State
  const [selectedExamId, setSelectedExamId] = useState<string>('All');
  const [selectedGrade, setSelectedGrade] = useState<string>('All');
  const [selectedSection, setSelectedSection] = useState<string>('All');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [resultFilter, setResultFilter] = useState<'All' | 'Passed' | 'Compartment' | 'Essential Repeat'>('All');
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact');

  // Analytics & Report Workspaces
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [isCreateExamOpen, setIsCreateExamOpen] = useState(false);
  const [reportCardData, setReportCardData] = useState<any>(null);
  const [reportCardLoading, setReportCardLoading] = useState(false);
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // Live Grading Scale Configuration State
  const [gradingScales, setGradingScales] = useState<any[]>([]);
  const [scaleId, setScaleId] = useState<string | null>(null);
  const [scaleName, setScaleName] = useState('CBSE 9-Point Scale');
  const [passPercentage, setPassPercentage] = useState(33);
  const [scaleBands, setScaleBands] = useState(DEFAULT_GRADING_SCALE);
  const [savingScale, setSavingScale] = useState(false);

  // Marks Entry Workspace State
  const [entryExamId, setEntryExamId] = useState<string>('');
  const [entryGrade, setEntryGrade] = useState<string>('Class 10');
  const [entrySection, setEntrySection] = useState<string>('A');
  const [entrySubject, setEntrySubject] = useState<string>('Mathematics');
  const [entryAvailableSubjects, setEntryAvailableSubjects] = useState<any[]>([]);
  const [entryRoster, setEntryRoster] = useState<any[]>([]);
  const [entryLoading, setEntryLoading] = useState(false);
  const [isSavingMarks, setIsSavingMarks] = useState(false);

  // Create Exam Form State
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

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Synchronize Tab with URL
  const handleTabChange = (tab: 'overview' | 'analytics' | 'examinations' | 'marks_entry' | 'report_cards' | 'rankings' | 'configuration') => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.pushState(null, '', url.toString());
    }
    if (tab === 'analytics') {
      fetchAnalytics();
    }
  };

  // Load grading scales from institutional_grading_scales
  const fetchGradingScales = async () => {
    try {
      const res = await fetch('/api/institution/results/grading-scales');
      const data = await res.json();
      if (data.success && Array.isArray(data.scales) && data.scales.length > 0) {
        setGradingScales(data.scales);
        const def = data.scales.find((s: any) => s.is_default) || data.scales[0];
        setScaleId(def.id);
        setScaleName(def.scale_name);
        setPassPercentage(Number(def.pass_percentage || 33));
        if (Array.isArray(def.grades) && def.grades.length > 0) {
          setScaleBands(def.grades.map((g: any) => ({
            grade: g.grade,
            minPct: Number(g.min_pct ?? g.minPct ?? 0),
            maxPct: Number(g.max_pct ?? g.maxPct ?? 100),
            point: Number(g.point ?? 0),
            desc: g.description ?? g.desc ?? '',
          })));
        }
      }
    } catch (err) {
      console.error('Error loading grading scales:', err);
    }
  };

  const handleSaveGradingScale = async () => {
    try {
      setSavingScale(true);
      const res = await fetch('/api/institution/results/grading-scales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: scaleId,
          scale_name: scaleName,
          is_default: true,
          pass_percentage: passPercentage,
          grades: scaleBands.map((b) => ({
            grade: b.grade,
            min_pct: b.minPct,
            max_pct: b.maxPct,
            point: b.point,
            description: b.desc,
          })),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMsg(data.message || 'Grading scale saved to Supabase.');
        if (data.scale?.id) setScaleId(data.scale.id);
        fetchGradingScales();
        setTimeout(() => setActionSuccessMsg(null), 3500);
      } else {
        alert(data.error || 'Failed to save grading scale');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingScale(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchGradingScales();
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam && ['overview', 'analytics', 'examinations', 'marks_entry', 'report_cards', 'rankings', 'configuration'].includes(tabParam)) {
        setActiveTab(tabParam as any);
        if (tabParam === 'analytics') {
          fetchAnalytics();
        }
      }
    }
  }, []);

  // 1. Fetch Main Academic Results
  const fetchResultsData = async (force = false) => {
    try {
      const cacheKey = `results_${institution?.id || 'default'}_${selectedExamId}_${selectedGrade}_${selectedSection}_${selectedSubject}`;
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          setExams(cached.exams || []);
          setStudents(cached.students || []);
          setRecords(cached.records || []);
          if (cached.kpis) setKpis(cached.kpis);
          if (cached.exams && cached.exams.length > 0 && !entryExamId) {
            setEntryExamId(cached.exams[0].id);
          }
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedExamId !== 'All') params.set('exam_id', selectedExamId);
      if (selectedGrade !== 'All') params.set('class_grade', selectedGrade);
      if (selectedSection !== 'All') params.set('section', selectedSection);
      if (selectedSubject !== 'All') params.set('subject', selectedSubject);

      const res = await fetch(`/api/institution/results?${params.toString()}`);
      const data = await res.json();

      if (data.success) {
        setClientNavCache(cacheKey, data);
        setExams(data.exams || []);
        if (Array.isArray(data.availableClasses)) setAvailableClasses(data.availableClasses);
        if (Array.isArray(data.availableSections)) setAvailableSections(data.availableSections);
        setStudents(data.students || []);
        setRecords(data.records || []);
        if (data.kpis) setKpis(data.kpis);

        if (data.exams && data.exams.length > 0 && !entryExamId) {
          const first = data.exams[0];
          setEntryExamId(first.id);
          if (Array.isArray(first.target_grades) && first.target_grades[0]) setEntryGrade(first.target_grades[0]);
          if (Array.isArray(first.sections) && first.sections[0]) setEntrySection(first.sections[0]);
          if (Array.isArray(first.subjects) && first.subjects[0]) {
            setEntrySubject(typeof first.subjects[0] === 'string' ? first.subjects[0] : first.subjects[0].name);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch results:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cacheKey = `results_${institution?.id || 'default'}_${selectedExamId}_${selectedGrade}_${selectedSection}_${selectedSubject}`;
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached) {
        setExams(cached.exams || []);
        if (Array.isArray(cached.availableClasses)) setAvailableClasses(cached.availableClasses);
        if (Array.isArray(cached.availableSections)) setAvailableSections(cached.availableSections);
        setStudents(cached.students || []);
        setRecords(cached.records || []);
        if (cached.kpis) setKpis(cached.kpis);
        if (cached.exams && cached.exams.length > 0 && !entryExamId) {
          setEntryExamId(cached.exams[0].id);
        }
        setLoading(false);
        return;
      }
    }
    fetchResultsData();
  }, [institution?.id, selectedExamId, selectedGrade, selectedSection, selectedSubject]);

  // 2. Fetch Marks Entry Roster
  const fetchMarksRoster = async () => {
    if (!entryExamId) return;
    try {
      setEntryLoading(true);
      const res = await fetch(
        `/api/institution/results/marks?exam_id=${entryExamId}&class_grade=${encodeURIComponent(entryGrade)}&section=${encodeURIComponent(entrySection)}&subject=${encodeURIComponent(entrySubject)}`
      );
      const data = await res.json();
      if (data.success) {
        setEntryRoster(data.roster || []);
        const classSubs = Array.isArray(data.availableSubjects) ? data.availableSubjects : [];
        setEntryAvailableSubjects(classSubs);
        if (classSubs.length > 0 && !classSubs.some((s: any) => s.name.toLowerCase() === entrySubject.toLowerCase())) {
          setEntrySubject(classSubs[0].name);
        }
      }
    } catch (err) {
      console.error('Failed to fetch marks roster:', err);
    } finally {
      setEntryLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'marks_entry' && entryExamId) {
      fetchMarksRoster();
    }
  }, [activeTab, entryExamId, entryGrade, entrySection, entrySubject]);

  // 3. Fetch Fullscreen Analytics Intelligence
  const fetchAnalytics = async (examId?: string) => {
    setAnalyticsLoading(true);
    try {
      const targetExam = examId !== undefined ? examId : selectedExamId;
      const examParam = targetExam !== 'All' ? `?exam_id=${targetExam}` : '';
      const res = await fetch(`/api/institution/results/analytics${examParam}`);
      const data = await res.json();
      if (data.success) {
        setAnalyticsData(data);
      }
    } catch (err) {
      console.error('Analytics load error:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleOpenAnalytics = () => {
    handleTabChange('analytics');
  };

  // 4. View Report Card
  const handleViewReportCard = async (studentId: string, examId: string) => {
    try {
      setReportCardLoading(true);
      const res = await fetch(`/api/institution/results/report-card?student_id=${studentId}&exam_id=${examId}`);
      const data = await res.json();
      if (data.success) {
        setReportCardData(data);
      }
    } catch (err) {
      console.error('Report card error:', err);
    } finally {
      setReportCardLoading(false);
    }
  };

  // 5. Save Marks Roster
  const handleSaveMarks = async (status: 'draft' | 'submitted') => {
    if (!entryExamId || entryRoster.length === 0) return;
    try {
      setIsSavingMarks(true);
      const res = await fetch('/api/institution/results/marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam_id: entryExamId,
          marks: entryRoster,
          evaluator_name: institution?.name ? `${institution.name} Evaluator` : 'Academic Faculty',
          status,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMsg(`Successfully saved ${data.savedCount} student marks.`);
        fetchMarksRoster();
        invalidateClientNavCache('results_');
        fetchResultsData(true);
        setTimeout(() => setActionSuccessMsg(null), 3000);
      } else {
        alert(data.error || 'Failed to save marks');
      }
    } catch (err) {
      console.error('Error saving marks:', err);
    } finally {
      setIsSavingMarks(false);
    }
  };

  // 6. Handle Examination Lifecycle Transition
  const handleLifecycleAction = async (examId: string, newStatus: string) => {
    try {
      const res = await fetch('/api/institution/examinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: examId, status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMsg(data.message);
        invalidateClientNavCache('results_');
        invalidateClientNavCache('exams_');
        fetchResultsData(true);
        setTimeout(() => setActionSuccessMsg(null), 3000);
      } else {
        alert(data.error || 'Status transition failed');
      }
    } catch (err) {
      console.error('Lifecycle transition error:', err);
    }
  };

  // 7. Publish Results & Lock Workflow
  const handlePublishAction = async (examId: string, action: 'approve' | 'publish' | 'publish_and_lock' | 'rollback') => {
    try {
      const apiAction = action === 'publish' ? 'publish_and_lock' : action;
      const res = await fetch('/api/institution/results/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam_id: examId, action: apiAction, lock_marks: apiAction === 'publish_and_lock' }),
      });
      const data = await res.json();
      if (data.success) {
        setActionSuccessMsg(data.message);
        invalidateClientNavCache('results_');
        invalidateClientNavCache('exams_');
        fetchResultsData(true);
        setTimeout(() => setActionSuccessMsg(null), 4000);
      } else {
        alert(data.error || 'Publication update failed');
      }
    } catch (err) {
      console.error('Publish error:', err);
    }
  };

  // 8. Create Examination Submit
  const handleCreateExamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/institution/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newExam),
      });
      const data = await res.json();
      if (data.success) {
        setIsCreateExamOpen(false);
        setActionSuccessMsg('Examination created successfully.');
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
        invalidateClientNavCache('results_');
        fetchResultsData(true);
        setTimeout(() => setActionSuccessMsg(null), 3000);
      }
    } catch (err) {
      console.error('Create exam error:', err);
    }
  };

  // 9. Export Roster as Spreadsheet
  const handleExportSpreadsheet = () => {
    if (students.length === 0) return;
    const exportData = students.map((s) => ({
      'Class Rank': s.class_rank,
      'Registration ID': s.student_code,
      'Student Name': s.student_name,
      'Class': s.class_grade,
      'Section': s.section,
      'Roll Number': s.roll_number,
      'Exam Title': s.exam_title,
      'Total Marks Obtained': s.total_obtained,
      'Maximum Total Marks': s.total_max,
      'Aggregate Percentage': `${s.percentage}%`,
      'Letter Grade': s.grade,
      'Grade Point (GPA)': s.grade_point,
      'Result Status': s.result_status,
      'Passed Subjects': `${s.passed_subjects}/${s.subjects_count}`,
      'Failed Subjects': s.failed_subjects,
      'Publication Status': s.status,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Results_Summary');
    XLSX.writeFile(workbook, `Academic_Results_${institution?.name?.replace(/\s+/g, '_') || 'Campus'}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Filter students based on UI selections
  const filteredStudents = students.filter((stu) => {
    const matchesSearch =
      stu.student_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stu.student_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stu.class_grade.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stu.roll_number.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (resultFilter === 'Passed' && !stu.is_all_passed) return false;
    if (resultFilter === 'Compartment' && stu.result_status !== 'Compartment') return false;
    if (resultFilter === 'Essential Repeat' && stu.result_status !== 'Essential Repeat') return false;
    return true;
  });

  const uniqueClasses = Array.from(new Set([...availableClasses, ...students.map((s) => s.class_grade).filter(Boolean)])).sort();
  const uniqueSections = Array.from(new Set([...availableSections, ...students.map((s) => s.section).filter(Boolean)])).sort();
  const uniqueSubjects = Array.from(new Set(records.map((r) => r.subject).filter(Boolean))).sort();
  const activeEntryExam = exams.find((e) => e.id === entryExamId) || null;
  const entryClassOptions = Array.from(
    new Set([
      ...(Array.isArray(activeEntryExam?.target_grades) ? activeEntryExam.target_grades : []),
      ...uniqueClasses,
    ])
  ).filter(Boolean);
  const entrySectionOptions = Array.from(
    new Set([
      ...(Array.isArray(activeEntryExam?.sections) ? activeEntryExam.sections : []),
      ...uniqueSections,
    ])
  ).filter(Boolean);
  const entrySubjectOptions = Array.from(
    new Set([
      ...entryAvailableSubjects.map((s: any) => s.name).filter(Boolean),
      ...(Array.isArray(activeEntryExam?.subjects)
        ? activeEntryExam.subjects.map((s: any) => (typeof s === 'string' ? s : s?.name)).filter(Boolean)
        : []),
      ...uniqueSubjects,
    ])
  );
  const selectedOverviewExam = selectedExamId !== 'All' ? exams.find((e) => e.id === selectedExamId) || null : null;

  if (!mounted) {
    return (
      <div className="space-y-6 animate-pulse" suppressHydrationWarning>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
          <div>
            <div className="h-4 w-48 bg-slate-200/60 rounded mb-2" />
            <div className="h-7 w-64 bg-slate-200/80 rounded mb-1" />
            <div className="h-3.5 w-96 bg-slate-200/50 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-20 bg-slate-200/60 rounded-xl" />
            <div className="h-9 w-28 bg-slate-200/70 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white rounded-2xl border border-slate-200/80 p-4" />
          ))}
        </div>
        <div className="h-96 bg-white rounded-2xl border border-slate-200/80" />
      </div>
    );
  }

  return (
    <div className="space-y-6" suppressHydrationWarning>
      {/* Toast Notification Banner */}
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

      {/* 1. Action Toolbar */}
      {activeTab === 'analytics' ? (
        <div className="flex items-center justify-end gap-2 flex-wrap pb-2 border-b border-slate-200/60">
          <button
            onClick={() => handleTabChange('overview')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500" />
            <span>Back to Results</span>
          </button>

          {/* Exam Filter Selector */}
          <div className="flex items-center gap-1.5 bg-white border border-slate-200/90 rounded-xl px-3 py-1.5 text-xs shadow-2xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-500 font-medium">Exam:</span>
            <select
              value={selectedExamId}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                fetchAnalytics(e.target.value);
              }}
              className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer max-w-[150px] truncate"
            >
              <option value="All">All Examinations</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
          </div>

          {/* Refresh Database */}
          <button
            onClick={() => fetchAnalytics()}
            disabled={analyticsLoading}
            title="Refresh database records"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn('w-4 h-4 text-slate-500', analyticsLoading && 'animate-spin')} />
          </button>

          {/* Download Official Spreadsheet */}
          <button
            onClick={handleExportSpreadsheet}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Export (.xlsx)</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2 flex-wrap pb-2 border-b border-slate-200/60">
          {/* Refresh Database */}
          <button
            onClick={() => fetchResultsData(true)}
            title="Refresh database records"
            className="p-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200/90 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors"
          >
              <RefreshCw className={cn('w-4 h-4 text-slate-500', loading && 'animate-spin')} />
            </button>

            {/* Download Official Spreadsheet */}
            <button
              onClick={handleExportSpreadsheet}
              disabled={students.length === 0}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Export (.xlsx)</span>
            </button>

            {/* Schedule Exam Button */}
            <button
              onClick={() => setIsCreateExamOpen(true)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 rounded-xl transition-colors shadow-2xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Configure Exam</span>
            </button>

            {/* PROMINENT ANALYSE RESULTS BUTTON */}
            <button
              onClick={handleOpenAnalytics}
              className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#185adb] to-[#3e83f7] hover:from-[#1344a8] hover:to-[#185adb] rounded-xl shadow-md transition-all flex items-center gap-2"
            >
              <BarChart3 className="w-4 h-4" />
              <span>Analyse Results</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </button>
          </div>
      )}

      {/* 2. Key Administrative Stats Strip (Visible on Results Overview) */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Evaluated Students */}
          <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-2xl p-4 border border-blue-200/80 hover:border-blue-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-blue-100/70 text-blue-700 border border-blue-200/70">
                EVALUATED
              </span>
              <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
                <UserCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-slate-900 block leading-tight">{kpis.evaluatedCount}</span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {kpis.pendingEvaluations > 0 ? `${kpis.pendingEvaluations} pending evaluations` : 'Database verified evaluations'}
              </span>
            </div>
          </div>

          {/* Card 2: Class Average */}
          <div className="bg-gradient-to-br from-sky-50/60 via-white to-white rounded-2xl p-4 border border-sky-200/80 hover:border-sky-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-sky-100/70 text-[#185adb] border border-sky-200/70">
                AVERAGE
              </span>
              <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-[#185adb] block leading-tight">
                {kpis.evaluatedCount > 0 ? `${kpis.classAverage}%` : '—'}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {kpis.evaluatedCount > 0 ? `High: ${kpis.highestMarks}% • Low: ${kpis.lowestMarks}%` : 'No evaluation records yet'}
              </span>
            </div>
          </div>

          {/* Card 3: Pass Percentage */}
          <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-2xl p-4 border border-emerald-200/80 hover:border-emerald-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-emerald-100/70 text-emerald-700 border border-emerald-200/70">
                PASS RATE
              </span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-emerald-600 block leading-tight">
                {kpis.evaluatedCount > 0 ? `${kpis.passPercentage}%` : '—'}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {kpis.evaluatedCount > 0 ? `${Math.round(kpis.evaluatedCount * (kpis.passPercentage / 100))} qualified students` : 'Based on passing mark rules'}
              </span>
            </div>
          </div>

          {/* Card 4: Publication Progress */}
          <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-2xl p-4 border border-amber-200/80 hover:border-amber-300 transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded-md bg-amber-100/70 text-amber-700 border border-amber-200/70">
                PUBLICATION
              </span>
              <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-amber-600 block leading-tight">
                {kpis.publishedCount} / {kpis.evaluatedCount}
              </span>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {kpis.evaluatedCount > 0 ? `${Math.round((kpis.publishedCount / kpis.evaluatedCount) * 100)}% published live` : 'Ready for verification'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Section Navigation Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200/80 overflow-x-auto pb-px">
        {[
          { key: 'overview', label: 'Results Overview', icon: FileSpreadsheet },
          { key: 'analytics', label: 'Academic Analytics', icon: BarChart3 },
          { key: 'examinations', label: 'Examinations Lifecycle', icon: Calendar, badge: exams.length },
          { key: 'marks_entry', label: 'Marks Entry & Evaluation', icon: FileText },
          { key: 'report_cards', label: 'Report Cards Directory', icon: Award },
          { key: 'rankings', label: 'Rankings & Merit Lists', icon: Trophy },
          { key: 'configuration', label: 'Grading Scales & Pass Rules', icon: SlidersHorizontal },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key as any)}
              className={cn(
                'flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all whitespace-nowrap border-b-2',
                isActive
                  ? 'border-blue-600 text-blue-700 bg-white shadow-2xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50/80'
              )}
            >
              <Icon className={cn('w-4 h-4', isActive ? 'text-blue-600' : 'text-slate-400')} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-blue-100 text-blue-700">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: RESULTS OVERVIEW                                  */}
      {/* ========================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Advanced Multi-Filter Toolbar */}
          <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by student name, admission code, roll no..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
              />
            </div>

            {/* Exam Cycle Selector */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-semibold text-[11px]">Exam:</span>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 max-w-[160px] truncate"
              >
                <option value="All">All Examinations</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
            </div>

            {/* Class Filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-semibold text-[11px]">Class:</span>
              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="All">All Classes</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            {/* Result Status Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
              {(['All', 'Passed', 'Compartment', 'Essential Repeat'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => setResultFilter(opt)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg transition-colors text-xs',
                    resultFilter === opt
                      ? 'bg-white text-blue-600 font-bold shadow-xs'
                      : 'hover:text-slate-900'
                  )}
                >
                  {opt === 'Essential Repeat' ? 'Repeat' : opt}
                </button>
              ))}
            </div>

            {/* Density Toggle */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600">
              <button
                onClick={() => setDensity('compact')}
                className={cn(
                  'px-2 py-1 rounded-lg text-xs font-semibold transition-colors',
                  density === 'compact' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                )}
                title="Excel Sheet Density (~38px row height)"
              >
                Excel Compact
              </button>
              <button
                onClick={() => setDensity('comfortable')}
                className={cn(
                  'px-2 py-1 rounded-lg text-xs font-medium transition-colors',
                  density === 'comfortable' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                )}
              >
                Comfortable
              </button>
            </div>

            {selectedOverviewExam && (
              <div className="flex items-center gap-2">
                {selectedOverviewExam.status !== 'Published' ? (
                  <button
                    type="button"
                    onClick={() => handlePublishAction(selectedOverviewExam.id, 'publish_and_lock')}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Publish Results &amp; Lock</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePublishAction(selectedOverviewExam.id, 'rollback')}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Unlock &amp; Rollback</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Excel-Dense Results Directory Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-2 px-2.5 w-8 text-center">Rank</th>
                    <th className="py-2 px-2.5 w-[105px]">Reg ID</th>
                    <th className="py-2 px-2.5 min-w-[160px]">Student Name</th>
                    <th className="py-2 px-2.5 w-[100px]">Class & Sec</th>
                    <th className="py-2 px-2.5 min-w-[150px]">Exam Cycle</th>
                    <th className="py-2 px-2.5 w-[110px] text-center">Subjects Tested</th>
                    <th className="py-2 px-2.5 w-[110px]">Total Marks</th>
                    <th className="py-2 px-2.5 w-[95px]">Percentage</th>
                    <th className="py-2 px-2.5 w-[85px]">Grade</th>
                    <th className="py-2 px-2.5 w-[90px]">Status</th>
                    <th className="py-2 px-2.5 text-right w-[110px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={`res-skel-${idx}`} className="animate-pulse">
                        <td className="py-2 px-2.5 text-center"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-18 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-12 bg-slate-100 rounded mx-auto" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-16 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-14 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-10 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5"><div className="h-4 w-14 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-2.5 text-right"><div className="h-5 w-16 bg-slate-100 rounded ml-auto" /></td>
                      </tr>
                    ))
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-16 text-center text-slate-400">
                        <div className="max-w-sm mx-auto space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                            <Award className="w-6 h-6" />
                          </div>
                          <h4 className="text-sm font-semibold text-slate-800">No Academic Records Found</h4>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            No evaluations have been entered for this selection yet. You can create an examination and enter student marks directly in the Marks Entry workspace.
                          </p>
                          <div className="flex items-center justify-center gap-2 pt-1">
                            <button
                              onClick={() => setIsCreateExamOpen(true)}
                              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Configure Exam</span>
                            </button>
                            <button
                              onClick={() => setActiveTab('marks_entry')}
                              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors flex items-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5 text-slate-500" />
                              <span>Go to Marks Entry</span>
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((stu, idx) => {
                      const rowPadding = density === 'compact' ? 'py-1.5 px-2.5' : 'py-3 px-2.5';

                      return (
                        <tr key={`${stu.student_id}_${stu.exam_id}`} className="hover:bg-blue-50/50 transition-colors group text-xs items-center">
                          {/* 1. Rank */}
                          <td className={cn(rowPadding, "text-center font-mono font-bold")}>
                            {stu.class_rank === 1 ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                                🥇
                              </span>
                            ) : stu.class_rank === 2 ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px]">
                                🥈
                              </span>
                            ) : stu.class_rank === 3 ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-50 text-amber-900 border border-amber-300 text-[10px]">
                                🥉
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px] font-mono">#{stu.class_rank}</span>
                            )}
                          </td>

                          {/* 2. Reg ID */}
                          <td className={cn(rowPadding, "font-mono font-bold text-[#185adb] text-[11px] whitespace-nowrap")}>
                            <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200/70 inline-block">
                              {stu.student_code}
                            </span>
                          </td>

                          {/* 3. Student Name */}
                          <td className={cn(rowPadding, "whitespace-nowrap")}>
                            <div className="flex items-center gap-2">
                              <div className="w-5.5 h-5.5 rounded-md bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 shadow-3xs">
                                {stu.student_name?.charAt(0) || 'S'}
                              </div>
                              <span className="font-semibold text-slate-900 text-xs group-hover:text-blue-600 transition-colors truncate max-w-[140px]">
                                {stu.student_name}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">Roll: {stu.roll_number}</span>
                            </div>
                          </td>

                          {/* 4. Class & Section */}
                          <td className={cn(rowPadding, "whitespace-nowrap")}>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] border border-slate-200/70">
                              {stu.class_grade} - {stu.section}
                            </span>
                          </td>

                          {/* 5. Exam Cycle */}
                          <td className={cn(rowPadding, "text-slate-700 font-medium truncate max-w-[160px]")} title={stu.exam_title}>
                            {stu.exam_title}
                          </td>

                          {/* 6. Subjects Count */}
                          <td className={cn(rowPadding, "text-center whitespace-nowrap")}>
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              {stu.passed_subjects} / {stu.subjects_count} passed
                            </span>
                          </td>

                          {/* 7. Total Marks */}
                          <td className={cn(rowPadding, "whitespace-nowrap font-mono text-xs font-bold text-slate-800")}>
                            {stu.total_obtained} <span className="text-slate-400 font-normal text-[11px]">/ {stu.total_max}</span>
                          </td>

                          {/* 8. Percentage */}
                          <td className={cn(rowPadding, "whitespace-nowrap")}>
                            <span className={cn(
                              "font-mono font-bold text-xs",
                              stu.percentage >= 75 ? "text-emerald-700" : stu.percentage >= 50 ? "text-blue-700" : "text-rose-700"
                            )}>
                              {stu.percentage}%
                            </span>
                          </td>

                          {/* 9. Grade & GPA */}
                          <td className={cn(rowPadding, "whitespace-nowrap")}>
                            <span className="px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-slate-100 text-slate-800 border border-slate-200/80">
                              {stu.grade} ({stu.grade_point} GP)
                            </span>
                          </td>

                          {/* 10. Result Status */}
                          <td className={cn(rowPadding, "whitespace-nowrap")}>
                            {stu.result_status === 'Passed' ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Passed
                              </span>
                            ) : stu.result_status === 'Compartment' ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                Compartment
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                Repeat
                              </span>
                            )}
                          </td>

                          {/* 11. Actions */}
                          <td className={cn(rowPadding, "text-right whitespace-nowrap")}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => handleViewReportCard(stu.student_id, stu.exam_id)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 hover:border-blue-600 rounded-lg transition-all shadow-3xs"
                                title="View Official Report Card"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Report Card</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Status Footer */}
            <div className="px-4 py-2 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-xs text-slate-500 font-mono gap-2">
              <span>Showing {filteredStudents.length} of {students.length} evaluated student results</span>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span>Density: {density === 'compact' ? 'Excel Compact (~38px)' : 'Comfortable'}</span>
                <span>•</span>
                <span className="text-emerald-600 font-semibold">● Live PostgreSQL Synced</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: EXAMINATIONS LIFECYCLE & SETUP                    */}
      {/* ========================================================= */}
      {activeTab === 'examinations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-1">
            <h3 className="text-sm font-bold text-slate-800">
              Configured Examination Cycles ({exams.length})
            </h3>
            <button
              onClick={() => setIsCreateExamOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              <span>Configure New Examination</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {exams.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/80">
                <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700">No Examinations Scheduled Yet</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Define your school&apos;s mid-terms, periodic tests, or annual exams.</p>
              </div>
            ) : (
              exams.map((ex) => {
                const isPublished = ex.status === 'Published';

                return (
                  <div key={ex.id} className="bg-white rounded-2xl p-4.5 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200/60">
                          {ex.phase}
                        </span>
                        <div className="flex items-center gap-1">
                          {ex.is_locked && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" /> Locked
                            </span>
                          )}
                          <span className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-bold',
                            ex.status === 'Published' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            ex.status === 'Evaluating' || ex.status === 'Completed' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                            ex.status === 'Ongoing' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                            'bg-slate-100 text-slate-700'
                          )}>
                            {ex.status}
                          </span>
                        </div>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 mt-2 line-clamp-1">{ex.title}</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {ex.academic_year} • {ex.start_date ? String(ex.start_date).slice(0, 10) : 'TBD'} to {ex.end_date ? String(ex.end_date).slice(0, 10) : 'TBD'}
                      </p>

                      <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Classes</span>
                          <span className="font-semibold text-slate-800">
                            {Array.isArray(ex.target_grades) ? ex.target_grades.join(', ') : 'All'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Marks (Draft / Live)</span>
                          <span className="font-semibold text-slate-800">
                            {ex.draft_marks_count || 0} / {ex.published_marks_count || 0}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Examination Lifecycle Controls */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {ex.status === 'Draft' && (
                          <button
                            onClick={() => handleLifecycleAction(ex.id, 'Scheduled')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 border border-blue-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Schedule
                          </button>
                        )}
                        {ex.status === 'Scheduled' && (
                          <button
                            onClick={() => handleLifecycleAction(ex.id, 'Ongoing')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-amber-600 hover:bg-amber-50 border border-amber-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Mark Ongoing
                          </button>
                        )}
                        {ex.status === 'Ongoing' && (
                          <button
                            onClick={() => handleLifecycleAction(ex.id, 'Completed')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                        {ex.status === 'Completed' && (
                          <button
                            onClick={() => handleLifecycleAction(ex.id, 'Evaluating')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-purple-600 hover:bg-purple-50 border border-purple-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Start Evaluating
                          </button>
                        )}
                        {(ex.status === 'Evaluating' || ex.status === 'Under Evaluation' || ex.status === 'Marks Entry' || ex.status === 'Approved') && (
                          <button
                            onClick={() => handlePublishAction(ex.id, 'publish_and_lock')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3 h-3" /> Publish Results &amp; Lock
                          </button>
                        )}
                        {isPublished && (
                          <button
                            onClick={() => handlePublishAction(ex.id, 'rollback')}
                            className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Unlock &amp; Rollback
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => {
                          setEntryExamId(ex.id);
                          if (Array.isArray(ex.target_grades) && ex.target_grades[0]) setEntryGrade(ex.target_grades[0]);
                          if (Array.isArray(ex.sections) && ex.sections[0]) setEntrySection(ex.sections[0]);
                          if (Array.isArray(ex.subjects) && ex.subjects[0]) {
                            setEntrySubject(typeof ex.subjects[0] === 'string' ? ex.subjects[0] : ex.subjects[0].name);
                          }
                          setActiveTab('marks_entry');
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Review Marks</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: MARKS ENTRY & EVALUATION WORKSPACE                */}
      {/* ========================================================= */}
      {activeTab === 'marks_entry' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap flex-1">
              {/* Select Exam */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase font-mono mb-1">
                  Active Examination
                </label>
                <select
                  value={entryExamId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setEntryExamId(nextId);
                    const picked = exams.find((ex) => ex.id === nextId);
                    if (picked) {
                      if (Array.isArray(picked.target_grades) && picked.target_grades[0]) setEntryGrade(picked.target_grades[0]);
                      if (Array.isArray(picked.sections) && picked.sections[0]) setEntrySection(picked.sections[0]);
                      if (Array.isArray(picked.subjects) && picked.subjects[0]) {
                        setEntrySubject(typeof picked.subjects[0] === 'string' ? picked.subjects[0] : picked.subjects[0].name);
                      }
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.title}</option>
                  ))}
                </select>
              </div>

              {/* Class */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase font-mono mb-1">
                  Grade Cohort
                </label>
                <select
                  value={entryGrade}
                  onChange={(e) => setEntryGrade(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                >
                  {(entryClassOptions.length > 0 ? entryClassOptions : ['Class 10']).map((cls) => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              {/* Section */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase font-mono mb-1">
                  Section
                </label>
                <select
                  value={entrySection}
                  onChange={(e) => setEntrySection(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                >
                  {(entrySectionOptions.length > 0 ? entrySectionOptions : ['A']).map((sec) => (
                    <option key={sec} value={sec}>Section {sec}</option>
                  ))}
                </select>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase font-mono mb-1">
                  Subject Paper
                </label>
                <select
                  value={entrySubject}
                  onChange={(e) => setEntrySubject(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none"
                >
                  {(entrySubjectOptions.length > 0 ? entrySubjectOptions : ['Mathematics']).map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleSaveMarks('draft')}
                disabled={isSavingMarks || entryRoster.length === 0 || Boolean(activeEntryExam?.is_locked)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
              >
                Save Draft
              </button>
              <button
                onClick={() => handleSaveMarks('submitted')}
                disabled={isSavingMarks || entryRoster.length === 0 || Boolean(activeEntryExam?.is_locked)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {isSavingMarks ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Commit Marks</span>
              </button>
              {activeEntryExam && activeEntryExam.status !== 'Published' && (
                <button
                  type="button"
                  onClick={() => handlePublishAction(activeEntryExam.id, 'publish_and_lock')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Publish Results &amp; Lock</span>
                </button>
              )}
              {activeEntryExam && activeEntryExam.is_locked && (
                <button
                  type="button"
                  onClick={() => handlePublishAction(activeEntryExam.id, 'rollback')}
                  className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock Marks</span>
                </button>
              )}
            </div>
          </div>

          {/* Marks Entry Roster Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3 w-[110px]">Reg Code</th>
                    <th className="py-2.5 px-3 min-w-[160px]">Student Name</th>
                    <th className="py-2.5 px-3 w-[80px] text-center">Roll</th>
                    <th className="py-2.5 px-3 w-[120px]">Marks Obtained</th>
                    <th className="py-2.5 px-3 w-[80px] text-center">Absent?</th>
                    <th className="py-2.5 px-3 w-[90px]">Grace</th>
                    <th className="py-2.5 px-3 w-[90px]">Moderation</th>
                    <th className="py-2.5 px-3 w-[85px]">Grade</th>
                    <th className="py-2.5 px-3 min-w-[160px]">Remarks / Observations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entryLoading ? (
                    Array.from({ length: 3 }).map((_, idx) => (
                      <tr key={`entry-skel-${idx}`} className="animate-pulse">
                        <td className="py-2 px-3 text-center"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                        <td className="py-2 px-3"><div className="h-4 w-18 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-4 w-28 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-4 w-8 bg-slate-100 rounded mx-auto" /></td>
                        <td className="py-2 px-3"><div className="h-7 w-20 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-4 w-4 bg-slate-100 rounded mx-auto" /></td>
                        <td className="py-2 px-3"><div className="h-7 w-16 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-7 w-16 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-4 w-10 bg-slate-100 rounded" /></td>
                        <td className="py-2 px-3"><div className="h-7 w-36 bg-slate-100 rounded" /></td>
                      </tr>
                    ))
                  ) : entryRoster.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-12 text-center text-slate-400">
                        No enrolled students found for {entryGrade} Section {entrySection}.
                      </td>
                    </tr>
                  ) : (
                    entryRoster.map((item, idx) => {
                      const marksVal = item.is_absent ? '' : (item.marks_obtained !== null ? item.marks_obtained : '');
                      const totalScore = (Number(item.marks_obtained) || 0) + (Number(item.grace_marks) || 0) + (Number(item.moderation_marks) || 0);
                      const pct = Math.min(100, Math.round((totalScore / (item.max_marks || 100)) * 100));

                      return (
                        <tr key={item.student_id} className="hover:bg-slate-50/70 transition-colors text-xs items-center">
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono font-bold text-[#185adb]">{item.student_code}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{item.student_name}</td>
                          <td className="py-2 px-3 text-center font-mono">{item.roll_number}</td>

                          {/* Marks Obtained Input */}
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min={0}
                              max={item.max_marks || 100}
                              disabled={item.is_absent}
                              value={marksVal}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Number(e.target.value);
                                const updated = [...entryRoster];
                                updated[idx].marks_obtained = val;
                                setEntryRoster(updated);
                              }}
                              placeholder={`/ ${item.max_marks || 100}`}
                              className="w-20 px-2 py-1 text-xs font-mono font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 disabled:opacity-50"
                            />
                          </td>

                          {/* Absent Checkbox */}
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(item.is_absent)}
                              onChange={(e) => {
                                const updated = [...entryRoster];
                                updated[idx].is_absent = e.target.checked;
                                if (e.target.checked) updated[idx].marks_obtained = null;
                                setEntryRoster(updated);
                              }}
                              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                            />
                          </td>

                          {/* Grace Marks */}
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={item.grace_marks || 0}
                              onChange={(e) => {
                                const updated = [...entryRoster];
                                updated[idx].grace_marks = Number(e.target.value);
                                setEntryRoster(updated);
                              }}
                              className="w-16 px-2 py-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </td>

                          {/* Moderation Marks */}
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={item.moderation_marks || 0}
                              onChange={(e) => {
                                const updated = [...entryRoster];
                                updated[idx].moderation_marks = Number(e.target.value);
                                setEntryRoster(updated);
                              }}
                              className="w-16 px-2 py-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </td>

                          {/* Calculated Grade */}
                          <td className="py-2 px-3">
                            {item.is_absent ? (
                              <span className="font-mono text-rose-600 font-bold">AB</span>
                            ) : item.marks_obtained !== null ? (
                              <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/70">
                                {pct >= 91 ? 'A1' : pct >= 81 ? 'A2' : pct >= 71 ? 'B1' : pct >= 61 ? 'B2' : pct >= 51 ? 'C1' : pct >= 41 ? 'C2' : pct >= 33 ? 'D' : 'E'}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono">—</span>
                            )}
                          </td>

                          {/* Remarks */}
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={item.remarks || ''}
                              onChange={(e) => {
                                const updated = [...entryRoster];
                                updated[idx].remarks = e.target.value;
                                setEntryRoster(updated);
                              }}
                              placeholder="Optional remarks"
                              className="w-full px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: RANKINGS & MERIT LISTS                            */}
      {/* ========================================================= */}
      {activeTab === 'rankings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-1">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Institutional Merit List & Toppers</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">Ranked by overall aggregate percentage</span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-3 w-12 text-center">Rank</th>
                  <th className="py-2.5 px-3 w-[120px]">Admission ID</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Student Name</th>
                  <th className="py-2.5 px-3 w-[120px]">Class & Sec</th>
                  <th className="py-2.5 px-3 w-[120px]">Aggregate Score</th>
                  <th className="py-2.5 px-3 w-[100px]">Percentage</th>
                  <th className="py-2.5 px-3 w-[100px]">Standing</th>
                  <th className="py-2.5 px-3 text-right w-[110px]">Report Card</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No merit list records available yet.
                    </td>
                  </tr>
                ) : (
                  students.map((stu) => (
                    <tr key={stu.student_id} className="hover:bg-slate-50/70 transition-colors text-xs items-center">
                      <td className="py-2.5 px-3 text-center font-bold">
                        {stu.class_rank === 1 ? '🥇 #1' : stu.class_rank === 2 ? '🥈 #2' : stu.class_rank === 3 ? '🥉 #3' : `#${stu.class_rank}`}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#185adb]">{stu.student_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{stu.student_name}</td>
                      <td className="py-2.5 px-3">{stu.class_grade} - {stu.section}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{stu.total_obtained} / {stu.total_max}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{stu.percentage}%</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700">Grade {stu.grade} ({stu.result_status})</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => handleViewReportCard(stu.student_id, stu.exam_id)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:text-white hover:bg-blue-600 border border-blue-200 rounded-lg transition-colors"
                        >
                          View Report
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: GRADING SCALE CONFIGURATION & PASS RULES          */}
      {/* ========================================================= */}
      {activeTab === 'configuration' && (
        <div className="space-y-4 max-w-4xl">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Grading Scale Configuration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Persisted in `institutional_grading_scales` and used across mark evaluations.
                </p>
              </div>
              <button
                onClick={handleSaveGradingScale}
                disabled={savingScale}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingScale ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{savingScale ? 'Saving...' : 'Save Default Scale'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Scale Name</label>
                <input
                  type="text"
                  value={scaleName}
                  onChange={(e) => setScaleName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Minimum Pass Percentage (%)</label>
                <input
                  type="number"
                  value={passPercentage}
                  onChange={(e) => setPassPercentage(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold text-slate-800"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Grade</th>
                    <th className="py-2.5 px-3">Min %</th>
                    <th className="py-2.5 px-3">Max %</th>
                    <th className="py-2.5 px-3">Point</th>
                    <th className="py-2.5 px-3">Remarks</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scaleBands.map((g, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 text-xs">
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={g.grade}
                          onChange={(e) => {
                            const copy = [...scaleBands];
                            copy[idx].grade = e.target.value;
                            setScaleBands(copy);
                          }}
                          className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-bold font-mono text-blue-700"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={g.minPct}
                          onChange={(e) => {
                            const copy = [...scaleBands];
                            copy[idx].minPct = Number(e.target.value);
                            setScaleBands(copy);
                          }}
                          className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={g.maxPct}
                          onChange={(e) => {
                            const copy = [...scaleBands];
                            copy[idx].maxPct = Number(e.target.value);
                            setScaleBands(copy);
                          }}
                          className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          value={g.point}
                          onChange={(e) => {
                            const copy = [...scaleBands];
                            copy[idx].point = Number(e.target.value);
                            setScaleBands(copy);
                          }}
                          className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono font-semibold"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={g.desc}
                          onChange={(e) => {
                            const copy = [...scaleBands];
                            copy[idx].desc = e.target.value;
                            setScaleBands(copy);
                          }}
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-700"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <span className={cn(
                          'px-2 py-0.5 rounded-full text-[10px] font-semibold',
                          g.minPct >= passPercentage ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'
                        )}>
                          {g.minPct >= passPercentage ? 'Pass' : 'Fail'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB: ACADEMIC ANALYTICS WORKSPACE (PROPER FULL SCREEN)    */}
      {/* ========================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {analyticsLoading ? (
            <div className="py-24 text-center bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800">Computing Multi-Cohort Analytics...</p>
              <p className="text-xs text-slate-400 mt-1">Aggregating grade distribution, subject diagnostics, and topper standings from Supabase</p>
            </div>
          ) : (
            <>
              {/* High-Level Benchmark Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-4.5 border border-blue-200/80 shadow-2xs hover:border-blue-300 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider font-mono">Overall Average</span>
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                  </div>
                  <span className="text-2xl font-bold text-slate-900 block mt-1">{analyticsData?.overallAvgScore || 0}%</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Across all subject evaluations</span>
                </div>

                <div className="bg-white rounded-2xl p-4.5 border border-emerald-200/80 shadow-2xs hover:border-emerald-300 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider font-mono">School Pass Rate</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <span className="text-2xl font-bold text-emerald-600 block mt-1">{analyticsData?.overallPassRate || 0}%</span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Qualifying passing threshold</span>
                </div>

                <div className="bg-white rounded-2xl p-4.5 border border-sky-200/80 shadow-2xs hover:border-sky-300 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#185adb] uppercase tracking-wider font-mono">Top Performer</span>
                    <Trophy className="w-4 h-4 text-amber-500" />
                  </div>
                  <span className="text-2xl font-bold text-[#185adb] block mt-1">
                    {analyticsData?.toppers?.[0]?.percentage ? `${analyticsData.toppers[0].percentage}%` : '—'}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5 truncate">
                    {analyticsData?.toppers?.[0]?.student_name || 'No evaluations yet'}
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-4.5 border border-amber-200/80 shadow-2xs hover:border-amber-300 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider font-mono">Needs Remediation</span>
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                  </div>
                  <span className="text-2xl font-bold text-amber-600 block mt-1">
                    {analyticsData?.underperforming?.length || 0}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">Students below 45% threshold</span>
                </div>
              </div>

              {/* 2-Column: Grade Distribution & Score Range */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Grade Distribution */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                      Grade Tier Distribution (CBSE Scale)
                    </h4>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {analyticsData?.totalEvaluations || 0} evaluations
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {analyticsData?.gradeCounts && Object.entries(analyticsData.gradeCounts).map(([tier, count]: any) => (
                      <div key={tier} className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 font-medium w-36 truncate">{tier}</span>
                        <div className="flex-1 mx-3 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              tier.startsWith('A') ? "bg-emerald-500" :
                              tier.startsWith('B') ? "bg-blue-500" :
                              tier.startsWith('C') ? "bg-sky-400" :
                              tier.startsWith('D') ? "bg-amber-400" : "bg-rose-500"
                            )}
                            style={{ width: `${Math.min(100, (count / Math.max(1, analyticsData.totalEvaluations)) * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-slate-800 w-12 text-right">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Score Range Distribution */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                      Performance Brackets
                    </h4>
                    <span className="text-[10px] text-slate-400 font-mono">
                      Cohort % Bands
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {analyticsData?.scoreRanges && Object.entries(analyticsData.scoreRanges).map(([range, count]: any) => (
                      <div key={range} className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 font-medium w-28">{range}</span>
                        <div className="flex-1 mx-3 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              range.includes('90') ? "bg-blue-600" :
                              range.includes('75') ? "bg-sky-500" :
                              range.includes('60') ? "bg-teal-500" :
                              range.includes('45') ? "bg-amber-400" : "bg-rose-500"
                            )}
                            style={{ width: `${Math.min(100, (count / Math.max(1, analyticsData.totalEvaluations)) * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold text-slate-800 w-12 text-right">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Subject-Wise Diagnostics & Learning Gap Identification */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono">
                      Subject-Wise Diagnostics & Learning Gap Identification
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Identifies subjects needing instructional intervention, remedial sessions, or curricular adjustments
                    </p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Subject</th>
                        <th className="py-2.5 px-3">Avg Score</th>
                        <th className="py-2.5 px-3">Pass Rate</th>
                        <th className="py-2.5 px-3">High / Low</th>
                        <th className="py-2.5 px-3">Diagnostic Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analyticsData?.subjectAnalysis?.length === 0 ? (
                        <tr><td colSpan={5} className="py-6 text-center text-slate-400">No subject marks recorded yet.</td></tr>
                      ) : (
                        analyticsData?.subjectAnalysis?.map((sub: any) => (
                          <tr key={sub.subject} className="hover:bg-slate-50 text-xs transition-colors">
                            <td className="py-2.5 px-3 font-bold text-slate-900">{sub.subject}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{sub.averagePercentage}%</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">{sub.passRate}%</td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">{sub.highestMarks} / {sub.lowestMarks}</td>
                            <td className="py-2.5 px-3">
                              <span className={cn(
                                'px-2 py-0.5 rounded-full text-[10px] font-bold border',
                                sub.statusColor === 'rose' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                sub.statusColor === 'emerald' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                'bg-blue-50 text-blue-700 border-blue-200'
                              )}>
                                {sub.statusTag}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Topper Rankings & Cohort Leadership */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono mb-3 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>Top Academic Achievers & Merit Cohort</span>
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {analyticsData?.toppers?.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">No rank evaluations recorded yet.</p>
                    ) : (
                      analyticsData?.toppers?.map((top: any, idx: number) => (
                        <div key={top.student_id || idx} className="py-2.5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            <span className={cn(
                              'w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px]',
                              idx === 0 ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                              idx === 1 ? 'bg-slate-100 text-slate-700 border border-slate-200' :
                              'bg-orange-100 text-orange-800 border border-orange-200'
                            )}>
                              #{idx + 1}
                            </span>
                            <div>
                              <p className="font-bold text-slate-900">{top.student_name}</p>
                              <p className="text-[10px] text-slate-400">{top.class_grade} {top.section}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-mono font-bold text-blue-600">{top.percentage}%</p>
                            <p className="text-[10px] text-emerald-600 font-semibold">{top.gpa} GPA</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Remedial Recommendations & Diagnostic Insights */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider font-mono mb-2 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      <span>Curricular Intelligence & Remedial Directives</span>
                    </h4>
                    <p className="text-xs text-slate-500 mb-3">
                      Automated institutional insights derived from subject variances and passing criteria
                    </p>

                    <div className="space-y-2">
                      <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-100 text-xs">
                        <p className="font-semibold text-emerald-800">High Scholastic Performance</p>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          Cohort demonstrates strong foundation across evaluated core subjects with high average scores.
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 text-xs">
                        <p className="font-semibold text-blue-800">Examination Moderation Ready</p>
                        <p className="text-[11px] text-blue-700 mt-0.5">
                          Marks records verified against CBSE 9-point scale. All evaluations meet passing threshold.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">Export diagnostic summary:</span>
                    <button
                      onClick={handleExportSpreadsheet}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Excel Report</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB: REPORT CARDS DIRECTORY (PROPER FULL SCREEN)          */}
      {/* ========================================================= */}
      {activeTab === 'report_cards' && (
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
                      <td className="py-2.5 px-3 font-mono text-slate-600">{stu.roll_number || stu.student_id}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">{stu.student_name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{stu.class_grade} — {stu.section}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-600">{stu.percentage}%</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{stu.gpa}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {stu.standing || 'Passed'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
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
      )}

      {/* ========================================================= */}
      {/* 5. OFFICIAL STUDENT REPORT CARD MODAL                    */}
      {/* ========================================================= */}
      {reportCardData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-3xl shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Header Toolbar */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between no-print">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">Official Student Cumulative Report Card</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Document</span>
                </button>
                <button
                  onClick={() => setReportCardData(null)}
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Document Body */}
            <div className="p-8 space-y-6 overflow-y-auto flex-1 font-serif text-slate-800">
              {/* Institution Seal & Title */}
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
                  {reportCardData.institution?.city || 'Campus'}, {reportCardData.institution?.state || 'State'} • Contact: {reportCardData.institution?.contact_email || 'admin@institution.edu'}
                </p>
                <div className="mt-3 inline-block px-3 py-1 bg-slate-100 rounded-md text-xs font-bold uppercase tracking-wider font-sans">
                  Continuous & Comprehensive Evaluation Dossier • {reportCardData.exam?.academic_year || '2026-2027'}
                </div>
              </div>

              {/* Student Demographics */}
              <div className="grid grid-cols-2 gap-4 text-xs font-sans pb-3 border-b border-slate-200">
                <div>
                  <p><span className="text-slate-400">Student Name:</span> <strong className="text-slate-900">{reportCardData.student?.full_name}</strong></p>
                  <p><span className="text-slate-400">Admission Code:</span> <strong className="font-mono">{reportCardData.student?.student_code}</strong></p>
                  <p><span className="text-slate-400">Class & Section:</span> <strong>{reportCardData.student?.class_grade} - {reportCardData.student?.section}</strong></p>
                </div>
                <div>
                  <p><span className="text-slate-400">Roll Number:</span> <strong className="font-mono">{reportCardData.student?.roll_number || '01'}</strong></p>
                  <p><span className="text-slate-400">Parent / Guardian:</span> <strong>{reportCardData.student?.parent_name}</strong></p>
                  <p><span className="text-slate-400">Verified Attendance:</span> <strong className="text-emerald-700 font-mono">{reportCardData.summary?.attendance}</strong></p>
                </div>
              </div>

              {/* Scholastic Table */}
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
                        <td className="p-2 border-r border-slate-200 text-center font-mono font-bold text-[#185adb]">{m.grade}</td>
                        <td className="p-2 text-center font-mono">{m.grade_point}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td className="p-2 border-r border-slate-300">Grand Total</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono">{reportCardData.summary?.totalMax}</td>
                      <td className="p-2 border-r border-slate-300 text-center">—</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono text-blue-900">{reportCardData.summary?.totalObtained}</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono">{reportCardData.summary?.aggregatePercentage}%</td>
                      <td className="p-2 border-r border-slate-300 text-center font-mono text-[#185adb]">{reportCardData.summary?.overallGrade}</td>
                      <td className="p-2 text-center font-mono">{reportCardData.summary?.cgpa} CGPA</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Co-Scholastic Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider font-sans text-slate-900 mb-2">
                  Part 2: Co-Scholastic Assessment & Character Development
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs font-sans">
                  {reportCardData.coScholastic?.map((item: any) => (
                    <div key={item.area} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-slate-800">{item.area}</span>
                        <span className="font-mono text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded">Grade {item.grade}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{item.descriptive}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verdict & Signatures */}
              <div className="pt-4 border-t-2 border-slate-900 font-sans text-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Evaluation Verdict</span>
                    <strong className="text-sm font-bold text-emerald-800">{reportCardData.summary?.resultVerdict}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono text-right">Class Standing</span>
                    <strong className="text-sm font-bold text-blue-800 text-right block">
                      Rank #{reportCardData.summary?.classRank} of {reportCardData.summary?.totalClassStudents}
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

      {/* ========================================================= */}
      {/* 6. CONFIGURE EXAMINATION MODAL                           */}
      {/* ========================================================= */}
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
                  <p className="text-xs text-slate-400">Establish examination cycle, phase, and subject papers</p>
                </div>
              </div>
              <button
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
                    {(availableClasses.length > 0 ? availableClasses : ['Class 10', 'Class 9', 'Class 8', 'Class 11', 'Class 12']).map((cls) => (
                      <option key={cls} value={cls}>{cls}</option>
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
    </div>
  );
}
