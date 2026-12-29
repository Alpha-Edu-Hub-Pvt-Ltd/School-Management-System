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
import { downloadXlsxFromObjects } from '@/lib/spreadsheet-client';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';
import {
  ResultModals,
} from '@/components/institution/results/ResultModalsAndReports';
import { ResultsConfigurationTab, ResultsAnalyticsTab } from '@/components/institution/results/ResultsSecondaryTabs';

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
  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'examinations' | 'marks_entry' | 'configuration'>('overview');
  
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
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  const showErrorBanner = (msg: string) => {
    setActionErrorMsg(msg);
    setTimeout(() => setActionErrorMsg(null), 5000);
  };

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
  const handleTabChange = (tab: 'overview' | 'analytics' | 'examinations' | 'marks_entry' | 'configuration') => {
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
        showErrorBanner(data.error || 'Failed to save grading scale');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingScale(false);
    }
  };

  const fetchAnalyticsRef = React.useRef<((examId?: string) => void) | null>(null);
  const fetchResultsDataRef = React.useRef<((force?: boolean) => void) | null>(null);
  const fetchMarksRosterRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    setMounted(true);
    fetchGradingScales();
    if (typeof window !== 'undefined') {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (tabParam && ['overview', 'analytics', 'examinations', 'marks_entry', 'configuration'].includes(tabParam)) {
        setActiveTab(tabParam as any);
        if (tabParam === 'analytics') {
          fetchAnalyticsRef.current?.();
        }
      }
    }
  }, []);

  const applyDefaultEntrySelection = React.useCallback((examsList: any[]) => {
    if (!examsList || examsList.length === 0 || entryExamId) return;
    let restored: { examId?: string; grade?: string; section?: string; subject?: string } | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = window.sessionStorage.getItem(`results_entry_sel_${institution?.id || 'default'}`);
        if (raw) restored = JSON.parse(raw);
      } catch {
        // Ignore storage errors
      }
    }
    const matchedExam = restored?.examId ? examsList.find((e) => e.id === restored?.examId) : null;
    const target = matchedExam || examsList[0];
    setEntryExamId(target.id);
    if (matchedExam && restored) {
      if (restored.grade) setEntryGrade(restored.grade);
      if (restored.section) setEntrySection(restored.section);
      if (restored.subject) setEntrySubject(restored.subject);
      return;
    }
    if (Array.isArray(target.target_grades) && target.target_grades[0]) setEntryGrade(target.target_grades[0]);
    if (Array.isArray(target.sections) && target.sections[0]) setEntrySection(target.sections[0]);
    if (Array.isArray(target.subjects) && target.subjects[0]) {
      setEntrySubject(typeof target.subjects[0] === 'string' ? target.subjects[0] : target.subjects[0].name);
    }
  }, [entryExamId, institution?.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || !entryExamId) return;
    try {
      window.sessionStorage.setItem(
        `results_entry_sel_${institution?.id || 'default'}`,
        JSON.stringify({
          examId: entryExamId,
          grade: entryGrade,
          section: entrySection,
          subject: entrySubject,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [institution?.id, entryExamId, entryGrade, entrySection, entrySubject]);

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
          applyDefaultEntrySelection(cached.exams || []);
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

        applyDefaultEntrySelection(data.exams || []);
      }
    } catch (err) {
      console.error('Failed to fetch results:', err);
    } finally {
      setLoading(false);
    }
  };

  fetchResultsDataRef.current = fetchResultsData;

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
        applyDefaultEntrySelection(cached.exams || []);
        setLoading(false);
        return;
      }
    }
    fetchResultsDataRef.current?.();
  }, [institution?.id, selectedExamId, selectedGrade, selectedSection, selectedSubject, entryExamId, applyDefaultEntrySelection]);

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

  fetchMarksRosterRef.current = fetchMarksRoster;

  useEffect(() => {
    if (activeTab === 'marks_entry' && entryExamId) {
      fetchMarksRosterRef.current?.();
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
  fetchAnalyticsRef.current = fetchAnalytics;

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
        showErrorBanner(data.error || 'Failed to save marks');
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
        showErrorBanner(data.error || 'Status transition failed');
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
        showErrorBanner(data.error || 'Publication update failed');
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

    downloadXlsxFromObjects({
      sheetName: 'Results_Summary',
      rows: exportData,
      fileName: `Academic_Results_${institution?.name?.replace(/\s+/g, '_') || 'Campus'}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    });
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
      <div className="space-y-4" suppressHydrationWarning>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 space-y-3">
              <div className="h-3 w-20 skel-bar" />
              <div className="h-6 w-14 skel-bar" />
            </div>
          ))}
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="h-10 bg-slate-50 border-b border-slate-200 px-4 flex items-center gap-6">
            <div className="h-2.5 w-20 skel-bar" />
            <div className="h-2.5 w-32 skel-bar" />
            <div className="h-2.5 w-16 skel-bar ml-auto" />
          </div>
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="px-4 py-3.5 flex items-center gap-6">
                <div className="h-3.5 w-24 skel-bar" />
                <div className="h-3.5 w-36 skel-bar" />
                <div className="h-3.5 w-16 skel-bar ml-auto" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" suppressHydrationWarning>
      {/* Toast Notification Banners */}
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
      {actionErrorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{actionErrorMsg}</span>
          </div>
          <button onClick={() => setActionErrorMsg(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Floating Action Toolbar (bottom-right dock next to Alpha AI Copilot) */}
      <FloatingActionDock>
        {activeTab === 'analytics' ? (
          <>
            <button
              onClick={() => handleTabChange('overview')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-100/80 rounded-full px-2.5 py-1 text-xs">
              <Filter className="w-3 h-3 text-slate-400" />
              <select
                value={selectedExamId}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                  fetchAnalytics(e.target.value);
                }}
                className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer max-w-[130px] truncate"
              >
                <option value="All">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
            </div>

            <button
              onClick={() => fetchAnalytics()}
              disabled={analyticsLoading}
              title="Refresh database records"
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', analyticsLoading && 'animate-spin')} />
            </button>

            <button
              onClick={handleExportSpreadsheet}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export</span>
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => fetchResultsData(true)}
              title="Refresh database records"
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            </button>

            <button
              onClick={handleExportSpreadsheet}
              disabled={students.length === 0}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export (.xlsx)</span>
            </button>

            <button
              onClick={() => setIsCreateExamOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#185adb]" />
              <span>Configure Exam</span>
            </button>

            <button
              onClick={handleOpenAnalytics}
              className="px-3.5 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#185adb] to-[#3e83f7] hover:from-[#1344a8] hover:to-[#185adb] rounded-full shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Analyse Results</span>
              <Sparkles className="w-3 h-3 text-amber-300" />
            </button>
          </>
        )}
      </FloatingActionDock>

      {/* 2. Compact Dashboard-Style KPI Strip */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Evaluated */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-sky-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Evaluated
              </span>
              <div className="w-6 h-6 rounded-md bg-sky-50 text-sky-600 flex items-center justify-center">
                <UserCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-xl font-bold text-slate-900 tabular-nums leading-tight block">
                {kpis.evaluatedCount}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5 truncate">
                {kpis.pendingEvaluations > 0 ? `${kpis.pendingEvaluations} pending` : 'Verified records'}
              </span>
            </div>
          </div>

          {/* Card 2: Average */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-indigo-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Average
              </span>
              <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-xl font-bold text-slate-900 tabular-nums leading-tight block">
                {kpis.evaluatedCount > 0 ? `${kpis.classAverage}%` : '—'}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5 truncate tabular-nums">
                {kpis.evaluatedCount > 0 ? `High ${kpis.highestMarks}% · Low ${kpis.lowestMarks}%` : 'No records yet'}
              </span>
            </div>
          </div>

          {/* Card 3: Pass Rate */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-emerald-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Pass Rate
              </span>
              <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-xl font-bold text-emerald-700 tabular-nums leading-tight block">
                {kpis.evaluatedCount > 0 ? `${kpis.passPercentage}%` : '—'}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5 truncate">
                {kpis.evaluatedCount > 0 ? `${Math.round(kpis.evaluatedCount * (kpis.passPercentage / 100))} qualified` : 'Pass criteria'}
              </span>
            </div>
          </div>

          {/* Card 4: Publication */}
          <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 border-t-2 border-t-amber-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Published
              </span>
              <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-2">
              <span className="text-xl font-bold text-amber-700 tabular-nums leading-tight block">
                {kpis.publishedCount} / {kpis.evaluatedCount}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5 truncate tabular-nums">
                {kpis.evaluatedCount > 0 ? `${Math.round((kpis.publishedCount / kpis.evaluatedCount) * 100)}% live` : 'Pending release'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Clean Single-Row Navigation Tabs (No Horizontal Scrollbar) */}
      <div className="flex items-center flex-wrap gap-1 border-b border-slate-200/80">
        {[
          { key: 'overview', label: 'Overview', icon: FileSpreadsheet },
          { key: 'examinations', label: 'Examinations', icon: Calendar, badge: exams.length },
          { key: 'marks_entry', label: 'Marks Entry', icon: FileText },
          { key: 'analytics', label: 'Analytics', icon: BarChart3 },
          { key: 'configuration', label: 'Grading Rules', icon: SlidersHorizontal },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key as any)}
              className={cn(
                'flex items-center gap-1.5 px-3.5 py-2 text-[11.5px] font-semibold rounded-t-xl transition-all whitespace-nowrap border-b-2 cursor-pointer',
                isActive
                  ? 'border-[#185adb] text-[#185adb] bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50/80'
              )}
            >
              <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-[#185adb]' : 'text-slate-400')} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-sky-100 text-[#185adb]">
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
        <div className="space-y-3.5 pb-16">
          {/* Compact Single-Row Filter Toolbar */}
          <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or code..."
                className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] bg-slate-50 border border-slate-200/90 rounded-lg placeholder:text-slate-400 text-slate-800 focus:outline-none focus:border-[#185adb]"
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11.5px]">
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 font-medium focus:outline-none max-w-[140px] truncate cursor-pointer"
              >
                <option value="All">All Exams</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>

              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 font-medium focus:outline-none cursor-pointer"
              >
                <option value="All">All Classes</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[11px] font-medium text-slate-600">
              {(['All', 'Passed', 'Compartment', 'Essential Repeat'] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => setResultFilter(opt)}
                  className={cn(
                    'px-2 py-1 rounded-md transition-colors cursor-pointer',
                    resultFilter === opt
                      ? 'bg-white text-[#185adb] font-semibold shadow-2xs'
                      : 'hover:text-slate-900'
                  )}
                >
                  {opt === 'Essential Repeat' ? 'Repeat' : opt}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[11px] font-medium text-slate-600">
              <button
                onClick={() => setDensity('compact')}
                className={cn(
                  'px-2 py-1 rounded-md transition-colors cursor-pointer',
                  density === 'compact' ? 'bg-white text-[#185adb] font-semibold shadow-2xs' : 'text-slate-500'
                )}
              >
                Compact
              </button>
              <button
                onClick={() => setDensity('comfortable')}
                className={cn(
                  'px-2 py-1 rounded-md transition-colors cursor-pointer',
                  density === 'comfortable' ? 'bg-white text-[#185adb] font-semibold shadow-2xs' : 'text-slate-500'
                )}
              >
                Comfort
              </button>
            </div>

            {selectedOverviewExam && (
              <div>
                {selectedOverviewExam.status !== 'Published' ? (
                  <button
                    type="button"
                    onClick={() => handlePublishAction(selectedOverviewExam.id, 'publish_and_lock')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Publish</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePublishAction(selectedOverviewExam.id, 'rollback')}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Unlock</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Fit-to-Width Results Table (Zero Side Scroll, Crisp Smaller Fonts) */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[9.5px]">
                  <th className="py-2 px-2 w-11 text-center">Rank</th>
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-2">Student</th>
                  <th className="py-2 px-2">Class</th>
                  <th className="py-2 px-2">Exam</th>
                  <th className="py-2 px-2 text-center">Pass</th>
                  <th className="py-2 px-2 text-right">Marks</th>
                  <th className="py-2 px-2 text-right">%</th>
                  <th className="py-2 px-2 text-center">Grade</th>
                  <th className="py-2 px-2 text-center">Status</th>
                  <th className="py-2 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={`res-skel-${idx}`}>
                      <td colSpan={11} className="py-3 px-3">
                        <div className="h-3.5 w-full skel-bar" />
                      </td>
                    </tr>
                  ))
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-14 text-center text-slate-400">
                      <div className="max-w-sm mx-auto space-y-2.5">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#185adb] flex items-center justify-center mx-auto">
                          <Award className="w-5 h-5" />
                        </div>
                        <h4 className="text-xs font-semibold text-slate-800">No Academic Records Found</h4>
                        <p className="text-[11px] text-slate-400">
                          Configure an exam or enter marks in Marks Entry.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((stu) => {
                    const rowPadding = density === 'compact' ? 'py-1.5 px-2' : 'py-2.5 px-2';

                    return (
                      <tr key={`${stu.student_id}_${stu.exam_id}`} className="hover:bg-sky-50/40 transition-colors group">
                        <td className={cn(rowPadding, 'text-center font-mono font-semibold')}>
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
                            <span className="text-slate-400 text-[10.5px] font-mono">#{stu.class_rank}</span>
                          )}
                        </td>

                        <td className={cn(rowPadding, 'font-mono font-semibold text-[#185adb] whitespace-nowrap')}>
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200/70 text-[10.5px]">
                            {stu.student_code}
                          </span>
                        </td>

                        <td className={cn(rowPadding, 'max-w-[140px]')}>
                          <div className="font-semibold text-slate-900 truncate leading-tight">
                            {stu.student_name}
                          </div>
                          {stu.roll_number && (
                            <div className="text-[10px] text-slate-400 font-mono">
                              Roll {stu.roll_number}
                            </div>
                          )}
                        </td>

                        <td className={cn(rowPadding, 'whitespace-nowrap')}>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[10.5px]">
                            {stu.class_grade}-{stu.section}
                          </span>
                        </td>

                        <td className={cn(rowPadding, 'text-slate-600 font-medium truncate max-w-[110px]')} title={stu.exam_title}>
                          {stu.exam_title}
                        </td>

                        <td className={cn(rowPadding, 'text-center font-mono text-slate-700 whitespace-nowrap')}>
                          {stu.passed_subjects}/{stu.subjects_count}
                        </td>

                        <td className={cn(rowPadding, 'text-right whitespace-nowrap font-mono font-semibold text-slate-800 tabular-nums')}>
                          {stu.total_obtained}<span className="text-slate-400 font-normal">/{stu.total_max}</span>
                        </td>

                        <td className={cn(rowPadding, 'text-right whitespace-nowrap font-mono font-bold tabular-nums')}>
                          <span className={cn(
                            stu.percentage >= 75 ? 'text-emerald-700' : stu.percentage >= 50 ? 'text-[#185adb]' : 'text-rose-700'
                          )}>
                            {stu.percentage}%
                          </span>
                        </td>

                        <td className={cn(rowPadding, 'text-center whitespace-nowrap')}>
                          <span className="px-1.5 py-0.5 rounded font-mono font-semibold text-[10.5px] bg-slate-100 text-slate-800">
                            {stu.grade}
                          </span>
                        </td>

                        <td className={cn(rowPadding, 'text-center whitespace-nowrap')}>
                          {stu.result_status === 'Passed' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full">
                              Passed
                            </span>
                          ) : stu.result_status === 'Compartment' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                              Comp.
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-full">
                              Repeat
                            </span>
                          )}
                        </td>

                        <td className={cn(rowPadding, 'text-right whitespace-nowrap')}>
                          <button
                            onClick={() => handleViewReportCard(stu.student_id, stu.exam_id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold text-[#185adb] hover:text-white hover:bg-[#185adb] border border-sky-200 hover:border-[#185adb] rounded-md transition-colors cursor-pointer"
                            title="View Official Report Card"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* Table Status Footer */}
            <div className="px-3.5 py-2 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-[11px] text-slate-500 font-mono gap-2">
              <span>{filteredStudents.length} of {students.length} evaluated results</span>
              <span className="text-emerald-600 font-semibold">● Live PostgreSQL Synced</span>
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
                      <tr key={`entry-skel-${idx}`}>
                        <td className="py-3 px-3 text-center"><div className="h-3.5 w-4 skel-bar mx-auto" /></td>
                        <td className="py-3 px-3"><div className="h-3.5 w-18 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-3.5 w-28 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-3.5 w-8 skel-bar mx-auto" /></td>
                        <td className="py-3 px-3"><div className="h-6 w-20 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-3.5 w-4 skel-bar mx-auto" /></td>
                        <td className="py-3 px-3"><div className="h-6 w-16 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-6 w-16 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-3.5 w-10 skel-bar" /></td>
                        <td className="py-3 px-3"><div className="h-6 w-36 skel-bar" /></td>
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
                              type="text"
                              inputMode="decimal"
                              disabled={item.is_absent}
                              value={marksVal === '' ? '' : String(marksVal)}
                              onChange={(e) => {
                                const raw = e.target.value.replace(/[^0-9.]/g, '');
                                const maxLim = Number(item.max_marks || 100);
                                let val: number | null = raw === '' ? null : Number(raw);
                                if (val !== null) {
                                  if (!Number.isFinite(val)) return;
                                  val = Math.min(maxLim, Math.max(0, val));
                                }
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
                              type="text"
                              inputMode="decimal"
                              disabled={item.is_absent}
                              value={item.grace_marks ? String(item.grace_marks) : ''}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value.replace(/[^0-9.]/g, '');
                                let val = raw === '' ? 0 : Number(raw);
                                if (!Number.isFinite(val)) return;
                                val = Math.min(10, Math.max(0, val));
                                const updated = [...entryRoster];
                                updated[idx].grace_marks = val;
                                setEntryRoster(updated);
                              }}
                              className="w-16 px-2 py-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 disabled:opacity-50"
                            />
                          </td>

                          {/* Moderation Marks */}
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={item.is_absent}
                              value={item.moderation_marks ? String(item.moderation_marks) : ''}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value.replace(/[^0-9.]/g, '');
                                let val = raw === '' ? 0 : Number(raw);
                                if (!Number.isFinite(val)) return;
                                val = Math.min(10, Math.max(0, val));
                                const updated = [...entryRoster];
                                updated[idx].moderation_marks = val;
                                setEntryRoster(updated);
                              }}
                              className="w-16 px-2 py-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100 disabled:opacity-50"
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

      {activeTab === 'configuration' && (
        <ResultsConfigurationTab
          scaleName={scaleName}
          setScaleName={setScaleName}
          passPercentage={passPercentage}
          setPassPercentage={setPassPercentage}
          scaleBands={scaleBands}
          setScaleBands={setScaleBands}
          savingScale={savingScale}
          handleSaveGradingScale={handleSaveGradingScale}
        />
      )}

      {activeTab === 'analytics' && (
        <ResultsAnalyticsTab
          analyticsLoading={analyticsLoading}
          analyticsData={analyticsData}
          handleExportSpreadsheet={handleExportSpreadsheet}
        />
      )}

      <ResultModals
        reportCardData={reportCardData}
        setReportCardData={setReportCardData}
        isCreateExamOpen={isCreateExamOpen}
        setIsCreateExamOpen={setIsCreateExamOpen}
        newExam={newExam}
        setNewExam={setNewExam}
        availableClasses={availableClasses}
        handleCreateExamSubmit={handleCreateExamSubmit}
      />
    </div>
  );
}
