'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Award, Plus, Calendar, MapPin, CheckCircle2, X, Loader2, RefreshCw,
  UserCheck, Printer, Sparkles, AlertCircle, Lock, Unlock, Trash2,
  FileSpreadsheet, Users, Building, Pencil, ClipboardCheck, ShieldCheck
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

const EXAM_PHASES = [
  'Unit Test',
  'Periodic Assessment',
  'Mid-Term Examination',
  'Half-Yearly Examination',
  'Pre-Board Examination',
  'Annual Examination',
  'Final Examination',
];

const EXAM_STATUSES = [
  'Draft',
  'Scheduled',
  'Ongoing',
  'Completed',
  'Evaluating',
  'Published',
] as const;

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

export default function ExaminationsModule() {
  const { institution } = useInstitution();
  const [activeTab, setActiveTab] = useState<'exams' | 'datesheet' | 'seating' | 'duties' | 'publish'>('exams');

  // Core data
  const [exams, setExams] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [duties, setDuties] = useState<any[]>([]);
  const [faculty, setFaculty] = useState<any[]>([]);
  const [gradingScales, setGradingScales] = useState<any[]>([]);
  const [classConfigs, setClassConfigs] = useState<any[]>([]);
  const [classSubjects, setClassSubjects] = useState<any[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [availableClasses, setAvailableClasses] = useState<string[]>([]);
  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [datesheetClassFilter, setDatesheetClassFilter] = useState('All');
  const [selectedRoomNumber, setSelectedRoomNumber] = useState('');
  const [seatingPattern, setSeatingPattern] = useState<'alternate_class' | 'alternate_section' | 'sequential'>('alternate_class');
  const [seatingData, setSeatingData] = useState<any[]>([]);
  const [admitInstructions, setAdmitInstructions] = useState('');
  const [publishPreview, setPublishPreview] = useState<{ students: any[]; loading: boolean }>({ students: [], loading: false });

  // UI & Toast
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Modals
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [isPaperModalOpen, setIsPaperModalOpen] = useState(false);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [isDutyModalOpen, setIsDutyModalOpen] = useState(false);

  const currentYear = new Date().getFullYear();
  const yearOptions = [`${currentYear}-${currentYear + 1}`, `${currentYear - 1}-${currentYear}`, `${currentYear + 1}-${currentYear + 2}`];

  // Forms
  const [examForm, setExamForm] = useState({
    title: '',
    academic_year: `${currentYear}-${currentYear + 1}`,
    phase: 'Mid-Term Examination',
    grading_scale_name: 'CBSE 9-Point Scale',
    start_date: '',
    end_date: '',
    instructions: '',
    status: 'Draft',
    target_grades: [] as string[],
    sections: ['A'] as string[],
    subjects: [] as { name: string; code: string; max_marks: number; passing_marks: number }[],
  });
  const [newSubjectInput, setNewSubjectInput] = useState({ name: '', max_marks: 100, passing_marks: 33 });

  const [paperForm, setPaperForm] = useState({
    class_grade: '',
    section: 'A',
    subject: '',
    paper_code: '',
    exam_date: '',
    start_time: '09:00 AM',
    end_time: '12:00 PM',
    duration_minutes: 180,
    max_marks: 100,
    passing_marks: 33,
    exam_mode: 'Written',
    room_number: '',
  });

  const [roomForm, setRoomForm] = useState({
    name: '',
    room_number: '',
    building: '',
    floor: '',
    capacity: 40,
    bench_count: 20,
    students_per_bench: 2,
    row_count: 5,
    col_count: 4,
    arrangement_type: 'alternate_class',
  });

  const [dutyForm, setDutyForm] = useState({
    staff_id: '',
    room_number: '',
    exam_date: '',
    start_time: '09:00 AM',
    end_time: '12:00 PM',
    role: 'Room Invigilator',
  });

  const cacheKey = `exams_v2_${institution?.id || 'default'}`;

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  const applyExamData = (data: any) => {
    const list = data.examinations || [];
    setExams(list);
    setStats(data.stats || null);
    setDuties(data.duties || []);
    setFaculty(data.faculty || []);
    setGradingScales(data.gradingScales || []);
    setClassConfigs(Array.isArray(data.classConfigs) ? data.classConfigs : []);
    setClassSubjects(Array.isArray(data.classSubjects) ? data.classSubjects : []);
    setSubjectsCatalog(Array.isArray(data.subjectsCatalog) ? data.subjectsCatalog : []);
    setAvailableClasses(Array.isArray(data.availableClasses) ? data.availableClasses : []);
    setAvailableSections(Array.isArray(data.availableSections) ? data.availableSections : []);
    if (list.length > 0 && (!selectedExamId || !list.some((e: any) => e.id === selectedExamId))) {
      setSelectedExamId(list[0].id);
    }
  };

  const fetchAll = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          applyExamData(cached);
          setLoading(false);
          return;
        }
      }
      setRefreshing(true);
      const [examRes, roomRes] = await Promise.all([
        fetch('/api/institution/examinations').then((r) => r.json()),
        fetch('/api/institution/examinations/rooms').then((r) => r.json()),
      ]);
      if (examRes.success) {
        applyExamData(examRes);
        setClientNavCache(cacheKey, examRes);
      }
      if (roomRes.success && roomRes.rooms) {
        setRooms(roomRes.rooms);
        if (!selectedRoomNumber && roomRes.rooms.length > 0) {
          setSelectedRoomNumber(roomRes.rooms[0].room_number);
        }
      }
    } catch (err) {
      console.error('Failed to load examinations data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchSeating = async (examId: string) => {
    if (!examId) return;
    try {
      const res = await fetch(`/api/institution/examinations/seating?exam_id=${examId}`);
      const json = await res.json();
      if (json.success) setSeatingData(json.seating || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [institution?.id]);

  useEffect(() => {
    if (selectedExamId) fetchSeating(selectedExamId);
  }, [selectedExamId]);

  const currentExam = useMemo(() => exams.find((e) => e.id === selectedExamId) || exams[0] || null, [exams, selectedExamId]);

  const fetchPublishPreview = async (examId: string) => {
    if (!examId) return;
    setPublishPreview((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch(`/api/institution/results?exam_id=${encodeURIComponent(examId)}`);
      const json = await res.json();
      setPublishPreview({ students: json.success ? json.students || [] : [], loading: false });
    } catch {
      setPublishPreview({ students: [], loading: false });
    }
  };

  useEffect(() => {
    setAdmitInstructions(currentExam?.instructions || '');
    if (activeTab === 'publish' && currentExam?.id) {
      fetchPublishPreview(currentExam.id);
    }
  }, [currentExam?.id, currentExam?.instructions, activeTab]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsExamModalOpen(false);
        setIsPaperModalOpen(false);
        setIsRoomModalOpen(false);
        setIsDutyModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const suggestedClassSubjects = useMemo(() => {
    const set = new Set<string>();
    const grades = new Set(examForm.target_grades.map((g) => g.toLowerCase()));
    classConfigs.forEach((cc) => {
      const cg = String(cc.assigned_grade || '').startsWith('Class') ? cc.assigned_grade : `Class ${cc.assigned_grade}`;
      if (grades.size === 0 || grades.has(String(cg).toLowerCase())) {
        if (Array.isArray(cc.subjects)) {
          cc.subjects.forEach((s: string) => s && set.add(s));
        }
      }
    });
    return Array.from(set).sort();
  }, [classConfigs, examForm.target_grades]);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !q ||
        ex.title?.toLowerCase().includes(q) ||
        ex.phase?.toLowerCase().includes(q) ||
        ex.academic_year?.toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (statusFilter !== 'All' && ex.status !== statusFilter) return false;
      return true;
    });
  }, [exams, searchQuery, statusFilter]);

  const currentExamPapers = useMemo(() => {
    const papers = currentExam?.papers || [];
    if (datesheetClassFilter === 'All') return papers;
    return papers.filter((p: any) => p.class_grade === datesheetClassFilter);
  }, [currentExam, datesheetClassFilter]);

  const roomSeating = useMemo(() => {
    if (!selectedRoomNumber) return seatingData;
    return seatingData.filter((s) => s.room_number === selectedRoomNumber);
  }, [seatingData, selectedRoomNumber]);

  const placeholderDutiesCount = useMemo(
    () => duties.filter((d) => !d.staff_id || d.staff_id === ZERO_UUID).length,
    [duties]
  );

  // Handlers
  const openNewExamModal = () => {
    setEditingExamId(null);
    setExamForm({
      title: '',
      academic_year: `${currentYear}-${currentYear + 1}`,
      phase: 'Mid-Term Examination',
      grading_scale_name: gradingScales[0]?.scale_name || 'CBSE 9-Point Scale',
      start_date: '',
      end_date: '',
      instructions: '',
      status: 'Scheduled',
      target_grades: availableClasses.slice(0, 1),
      sections: availableSections.length > 0 ? [availableSections[0]] : ['A'],
      subjects: [],
    });
    setNewSubjectInput({ name: '', max_marks: 100, passing_marks: 33 });
    setIsExamModalOpen(true);
  };

  const openEditExamModal = (ex: any) => {
    setEditingExamId(ex.id);
    const parsedSubjects = Array.isArray(ex.subjects)
      ? ex.subjects.map((s: any) =>
          typeof s === 'string'
            ? { name: s, code: s.slice(0, 4).toUpperCase(), max_marks: 100, passing_marks: 33 }
            : {
                name: s.name || '',
                code: s.code || String(s.name || 'SUB').slice(0, 4).toUpperCase(),
                max_marks: Number(s.max_marks) || 100,
                passing_marks: s.passing_marks !== undefined ? Number(s.passing_marks) : 33,
              }
        )
      : [];
    setExamForm({
      title: ex.title || '',
      academic_year: ex.academic_year || `${currentYear}-${currentYear + 1}`,
      phase: ex.phase || 'Mid-Term Examination',
      grading_scale_name: ex.grading_scale_name || 'CBSE 9-Point Scale',
      start_date: ex.start_date ? String(ex.start_date).slice(0, 10) : '',
      end_date: ex.end_date ? String(ex.end_date).slice(0, 10) : '',
      instructions: ex.instructions || '',
      status: ex.status || 'Draft',
      target_grades: Array.isArray(ex.target_grades) ? ex.target_grades : [],
      sections: Array.isArray(ex.sections) ? ex.sections : ['A'],
      subjects: parsedSubjects,
    });
    setNewSubjectInput({ name: '', max_marks: 100, passing_marks: 33 });
    setIsExamModalOpen(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examForm.title.trim()) return notify('Examination title is required', 'error');
    if (examForm.target_grades.length === 0) return notify('Select at least one target class', 'error');
    if (examForm.sections.length === 0) return notify('Select at least one section', 'error');
    if (examForm.status !== 'Draft') {
      if (!examForm.start_date || !examForm.end_date) {
        return notify('Start Date and End Date are required when scheduling', 'error');
      }
      if (new Date(examForm.end_date) < new Date(examForm.start_date)) {
        return notify('End Date cannot be earlier than Start Date', 'error');
      }
      const hasClassCurriculum = classConfigs.some((cc) => {
        const g = String(cc.assigned_grade || '').startsWith('Class') ? cc.assigned_grade : `Class ${cc.assigned_grade}`;
        return examForm.target_grades.includes(g) && classSubjects.some((cs) => cs.class_id === cc.id);
      });
      if (examForm.subjects.length === 0 && !hasClassCurriculum) {
        return notify('Map subjects in Class Academics or add at least one subject below', 'error');
      }
    }

    try {
      setBusyAction('create_exam');
      const isEdit = Boolean(editingExamId);
      const res = await fetch('/api/institution/examinations', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editingExamId, ...examForm } : examForm),
      });
      const json = await res.json();
      if (json.success) {
        setIsExamModalOpen(false);
        setEditingExamId(null);
        notify(json.message || (isEdit ? 'Examination updated' : 'Examination created'));
        invalidateClientNavCache('exams_');
        invalidateClientNavCache('results_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Failed to save examination', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePopulateCurriculaPapers = async () => {
    if (!currentExam) return;
    try {
      setBusyAction('populate_papers');
      const res = await fetch('/api/institution/examinations/papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'populate_from_curricula', exam_id: currentExam.id }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Failed to populate papers', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAdmitInstructions = async () => {
    if (!currentExam) return;
    await handleUpdateExam(
      currentExam.id,
      { instructions: admitInstructions },
      'Admit card instructions saved'
    );
  };

  const handleBulkPublishAndLock = async (examId: string) => {
    try {
      setBusyAction(`publish_${examId}`);
      const res = await fetch('/api/institution/results/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam_id: examId, action: 'publish_and_lock', lock_marks: true }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message || 'Results published & locked');
        invalidateClientNavCache('exams_');
        invalidateClientNavCache('results_');
        await fetchAll(true);
        if (activeTab === 'publish') await fetchPublishPreview(examId);
      } else {
        notify(json.error || 'Failed to publish & lock results', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRollbackResults = async (examId: string) => {
    try {
      setBusyAction(`rollback_${examId}`);
      const res = await fetch('/api/institution/results/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam_id: examId, action: 'rollback' }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message || 'Exam unlocked for evaluation');
        invalidateClientNavCache('exams_');
        invalidateClientNavCache('results_');
        await fetchAll(true);
        if (activeTab === 'publish') await fetchPublishPreview(examId);
      } else {
        notify(json.error || 'Failed to unlock results', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateExam = async (examId: string, patch: Record<string, any>, successText?: string) => {
    try {
      setBusyAction(`exam_${examId}`);
      const res = await fetch('/api/institution/examinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: examId, ...patch }),
      });
      const json = await res.json();
      if (json.success) {
        notify(successText || json.message || 'Examination updated');
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Update failed', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteExam = async (examId: string, title: string) => {
    if (!confirm(`Delete "${title}" and all its papers, seating, and duty records?`)) return;
    try {
      setBusyAction(`del_${examId}`);
      const res = await fetch(`/api/institution/examinations?id=${examId}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        notify('Examination deleted');
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Delete failed', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const openEditPaperModal = (p: any) => {
    setEditingPaperId(p.id);
    setPaperForm({
      class_grade: p.class_grade || availableClasses[0] || 'Class 10',
      section: p.section || 'A',
      subject: p.subject || '',
      paper_code: p.paper_code || '',
      exam_date: p.exam_date ? String(p.exam_date).slice(0, 10) : '',
      start_time: p.start_time || '09:00 AM',
      end_time: p.end_time || '12:00 PM',
      duration_minutes: Number(p.duration_minutes) || 180,
      max_marks: Number(p.max_marks) || 100,
      passing_marks: p.passing_marks !== undefined ? Number(p.passing_marks) : 33,
      exam_mode: p.exam_mode || 'Written',
      room_number: p.room_number || '',
    });
    setIsPaperModalOpen(true);
  };

  const handleSavePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExam) return notify('Select an exam first', 'error');
    try {
      setBusyAction('add_paper');
      const isEdit = Boolean(editingPaperId);
      const res = await fetch('/api/institution/examinations/papers', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? { id: editingPaperId, ...paperForm }
            : { ...paperForm, exam_id: currentExam.id }
        ),
      });
      const json = await res.json();
      if (json.success) {
        setIsPaperModalOpen(false);
        setEditingPaperId(null);
        setPaperForm({ ...paperForm, subject: '', paper_code: '' });
        notify(isEdit ? 'Paper updated' : 'Paper scheduled');
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Failed to save paper', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePaper = async (paperId: string) => {
    try {
      const res = await fetch(`/api/institution/examinations/papers?id=${paperId}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        notify('Paper removed');
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      }
    } catch {}
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusyAction('add_room');
      const res = await fetch('/api/institution/examinations/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(roomForm),
      });
      const json = await res.json();
      if (json.success) {
        setIsRoomModalOpen(false);
        setRoomForm({ name: '', room_number: '', building: '', floor: '', capacity: 40, bench_count: 20, students_per_bench: 2, row_count: 5, col_count: 4, arrangement_type: 'alternate_class' });
        notify(json.message || 'Hall added');
        await fetchAll(true);
      } else {
        notify(json.error || 'Failed to create room', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    const res = await fetch(`/api/institution/examinations/rooms?id=${roomId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify('Room deleted');
      await fetchAll(true);
    }
  };

  const handleGenerateSeating = async () => {
    if (!currentExam) return notify('Select an examination first', 'error');
    try {
      setBusyAction('seating');
      const res = await fetch('/api/institution/examinations/seating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam_id: currentExam.id, pattern: seatingPattern }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        await fetchSeating(currentExam.id);
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Seating generation failed', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAssignDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExam) return notify('Select an exam first', 'error');
    try {
      setBusyAction('add_duty');
      const res = await fetch('/api/institution/examinations/duties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...dutyForm, exam_id: currentExam.id }),
      });
      const json = await res.json();
      if (json.success) {
        setIsDutyModalOpen(false);
        notify(json.message);
        invalidateClientNavCache('exams_');
        await fetchAll(true);
      } else {
        notify(json.error || 'Failed to assign duty', 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleReassignDuty = async (dutyId: string, staffId: string) => {
    if (!staffId) return;
    const res = await fetch('/api/institution/examinations/duties', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: dutyId, staff_id: staffId }),
    });
    const json = await res.json();
    if (json.success) {
      notify(json.message);
      invalidateClientNavCache('exams_');
      await fetchAll(true);
    } else {
      notify(json.error || 'Reassignment failed', 'error');
    }
  };

  const handleCleanupPlaceholders = async () => {
    const res = await fetch('/api/institution/examinations/duties?cleanup_placeholders=true', { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify(json.message);
      invalidateClientNavCache('exams_');
      await fetchAll(true);
    }
  };

  const handleDeleteDuty = async (dutyId: string) => {
    const res = await fetch(`/api/institution/examinations/duties?id=${dutyId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      notify('Duty removed');
      invalidateClientNavCache('exams_');
      await fetchAll(true);
    }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* Toast */}
      {toast && (
        <div
          role="alert"
          className={cn(
            'fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-bold border',
            toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
          )}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="flex items-center justify-end gap-2 flex-wrap pb-2 border-b border-slate-200/70">
          <Link
            href="/institution/results?tab=configuration"
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Grading Scales
          </Link>
          <button
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin text-emerald-600')} />
          </button>
          <button
            onClick={openNewExamModal}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Exam</span>
          </button>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
          <span className="text-[10px] font-bold text-slate-400 uppercase">Exams</span>
          <div className="text-xl font-semibold text-slate-900 mt-0.5">{stats?.totalExams ?? exams.length}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
          <span className="text-[10px] font-bold text-emerald-600 uppercase">Published</span>
          <div className="text-xl font-semibold text-emerald-600 mt-0.5">{stats?.publishedCount ?? 0}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
          <span className="text-[10px] font-bold text-blue-600 uppercase">Papers</span>
          <div className="text-xl font-semibold text-blue-600 mt-0.5">{stats?.totalPapers ?? 0}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
          <span className="text-[10px] font-bold text-purple-600 uppercase">Exam Halls</span>
          <div className="text-xl font-semibold text-purple-600 mt-0.5">{rooms.length}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200">
          <span className="text-[10px] font-bold text-amber-600 uppercase">Duties</span>
          <div className="text-xl font-semibold text-amber-600 mt-0.5">{duties.length}</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-slate-200 overflow-x-auto">
        {[
          { id: 'exams', label: '1. Examinations', icon: Award },
          { id: 'datesheet', label: '2. Datesheet', icon: Calendar },
          { id: 'seating', label: '3. Halls & Seating', icon: MapPin },
          { id: 'duties', label: '4. Invigilation Duties', icon: UserCheck },
          { id: 'publish', label: '5. Publish Results', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer',
                activeTab === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: EXAMINATIONS                                       */}
      {/* ========================================================= */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exams..."
              className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
            >
              <option value="All">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Ongoing">Ongoing</option>
              <option value="Completed">Completed</option>
              <option value="Evaluating">Evaluating</option>
              <option value="Published">Published</option>
            </select>
          </div>

          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
              Loading examinations...
            </div>
          ) : filteredExams.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-xs text-slate-500">
              No examinations found. Click &quot;New Exam&quot; to create one.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExams.map((ex) => {
                const grades = Array.isArray(ex.target_grades) ? ex.target_grades : [];
                const secs = Array.isArray(ex.sections) ? ex.sections : [];
                const subs = Array.isArray(ex.subjects) ? ex.subjects : [];
                const startStr = ex.start_date ? String(ex.start_date).slice(0, 10) : 'TBD';
                const endStr = ex.end_date ? String(ex.end_date).slice(0, 10) : 'TBD';

                const nextLifecycle: Record<string, { label: string; next: string; cls: string }> = {
                  Draft: { label: 'Schedule', next: 'Scheduled', cls: 'bg-blue-600 hover:bg-blue-700 text-white' },
                  Scheduled: { label: 'Mark Ongoing', next: 'Ongoing', cls: 'bg-amber-600 hover:bg-amber-700 text-white' },
                  Ongoing: { label: 'Mark Completed', next: 'Completed', cls: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
                  Completed: { label: 'Start Evaluating', next: 'Evaluating', cls: 'bg-purple-600 hover:bg-purple-700 text-white' },
                };
                const step = nextLifecycle[ex.status];

                return (
                  <div key={ex.id} className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {ex.phase}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {ex.is_locked && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" /> Locked
                            </span>
                          )}
                          <select
                            aria-label={`Change status for ${ex.title}`}
                            value={EXAM_STATUSES.includes(ex.status) ? ex.status : 'Evaluating'}
                            onChange={(e) => {
                              const nextSt = e.target.value;
                              if (nextSt === 'Published') {
                                handleBulkPublishAndLock(ex.id);
                              } else {
                                handleUpdateExam(ex.id, { status: nextSt });
                              }
                            }}
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer focus:outline-none',
                              ex.status === 'Published' || ex.status === 'Results Published'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : ex.status === 'Evaluating' || ex.status === 'Completed'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : ex.status === 'Ongoing'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            )}
                          >
                            {EXAM_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 mt-2">{ex.title}</h3>
                      <p className="text-[11px] text-slate-500">
                        {ex.academic_year} • {startStr} to {endStr}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">Classes &amp; Sections</span>
                          <span className="font-semibold text-slate-800 truncate block">
                            {grades.join(', ') || 'None'} ({secs.join(', ') || 'A'})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Papers / Seated</span>
                          <span className="font-semibold text-slate-800">
                            {ex.total_papers_count || 0} / {ex.total_seated_students_count || 0}
                          </span>
                        </div>
                      </div>

                      {subs.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {subs.slice(0, 4).map((s: any, i: number) => {
                            const sName = typeof s === 'string' ? s : s.name;
                            const sMax = typeof s === 'object' ? s.max_marks || 100 : 100;
                            const sPass = typeof s === 'object' ? (s.passing_marks ?? 33) : 33;
                            return (
                              <span key={i} className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-[10px] text-slate-600">
                                {sName} ({sPass}/{sMax})
                              </span>
                            );
                          })}
                          {subs.length > 4 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-50 text-[10px] text-slate-500">+{subs.length - 4}</span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditExamModal(ex)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                          title="Edit exam, subjects & instructions"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => { setSelectedExamId(ex.id); setActiveTab('datesheet'); }}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          Datesheet
                        </button>
                        <button
                          onClick={() => handleUpdateExam(ex.id, { is_locked: !ex.is_locked }, ex.is_locked ? 'Marks unlocked' : 'Marks locked')}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                          title={ex.is_locked ? 'Unlock marks' : 'Lock marks'}
                        >
                          {ex.is_locked ? <Unlock className="w-3.5 h-3.5 text-amber-600" /> : <Lock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDeleteExam(ex.id, ex.title)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 text-red-500 cursor-pointer"
                          title="Delete exam"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div>
                        {step && (
                          <button
                            onClick={() => handleUpdateExam(ex.id, { status: step.next })}
                            className={cn('px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer', step.cls)}
                          >
                            {step.label}
                          </button>
                        )}
                        {(ex.status === 'Evaluating' || ex.status === 'Under Evaluation' || ex.status === 'Marks Entry') && (
                          <button
                            onClick={() => { setSelectedExamId(ex.id); setActiveTab('publish'); }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Review &amp; Publish
                          </button>
                        )}
                        {(ex.status === 'Published' || ex.status === 'Results Published') && (
                          <button
                            onClick={() => { setSelectedExamId(ex.id); setActiveTab('publish'); }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Mark-Sheet
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: DATESHEET                                          */}
      {/* ========================================================= */}
      {activeTab === 'datesheet' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title} ({ex.status})</option>
                ))}
              </select>

              <select
                value={datesheetClassFilter}
                onChange={(e) => setDatesheetClassFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                <option value="All">All Classes</option>
                {availableClasses.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePopulateCurriculaPapers}
                disabled={!currentExam || busyAction === 'populate_papers'}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Generate missing papers using each target class's mapped subjects"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
                <span>{busyAction === 'populate_papers' ? 'Populating...' : 'Populate Class Subjects'}</span>
              </button>

              <button
                onClick={() => {
                  setEditingPaperId(null);
                  setPaperForm({
                    class_grade: availableClasses[0] || 'Class 10',
                    section: availableSections[0] || 'A',
                    subject: '',
                    paper_code: '',
                    exam_date: currentExam?.start_date ? String(currentExam.start_date).slice(0, 10) : '',
                    start_time: '09:00 AM',
                    end_time: '12:00 PM',
                    duration_minutes: 180,
                    max_marks: 100,
                    passing_marks: 33,
                    exam_mode: 'Written',
                    room_number: rooms[0]?.room_number || '',
                  });
                  setIsPaperModalOpen(true);
                }}
                disabled={!currentExam}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Paper</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {currentExamPapers.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No papers scheduled for this exam yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Date & Time</th>
                      <th className="px-4 py-2.5">Class</th>
                      <th className="px-4 py-2.5">Subject &amp; Mode</th>
                      <th className="px-4 py-2.5">Marks (Pass)</th>
                      <th className="px-4 py-2.5">Room</th>
                      <th className="px-4 py-2.5">Invigilator</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentExamPapers.map((p: any) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{p.exam_date ? String(p.exam_date).slice(0, 10) : 'TBD'}</div>
                          <div className="text-[11px] text-slate-500">{p.start_time} – {p.end_time} ({p.duration_minutes || 180}m)</div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-blue-700">{p.class_grade} - {p.section}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{p.subject}</div>
                          <div className="text-[10px] font-mono text-slate-400">{p.paper_code} • {p.exam_mode || 'Written'}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono">{p.max_marks} ({p.passing_marks})</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">{p.room_number || 'TBD'}</td>
                        <td className="px-4 py-2.5 text-slate-600">{p.invigilator_name || 'Unassigned'}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            onClick={() => openEditPaperModal(p)}
                            className="text-slate-500 hover:text-slate-900 p-1 rounded hover:bg-slate-100 mr-1 cursor-pointer"
                            title="Edit paper"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeletePaper(p.id)}
                            className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 cursor-pointer"
                            title="Delete paper"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: HALLS & SEATING                                    */}
      {/* ========================================================= */}
      {activeTab === 'seating' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>

              <select
                value={seatingPattern}
                onChange={(e) => setSeatingPattern(e.target.value as any)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="alternate_class">Alternate Class</option>
                <option value="alternate_section">Alternate Section</option>
                <option value="sequential">Sequential</option>
              </select>

              <select
                value={selectedRoomNumber}
                onChange={(e) => setSelectedRoomNumber(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="">All Halls</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.room_number}>{r.name} ({r.room_number})</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsRoomModalOpen(true)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Hall</span>
              </button>
              <button
                onClick={handleGenerateSeating}
                disabled={busyAction === 'seating' || !currentExam}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                {busyAction === 'seating' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Generate Seating</span>
              </button>
            </div>
          </div>

          {/* Admit Card Instructions Card */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900">Admit Card Instructions</div>
              <button
                type="button"
                onClick={handleSaveAdmitInstructions}
                disabled={!currentExam || busyAction === `exam_${currentExam?.id}`}
                className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {busyAction === `exam_${currentExam?.id}` ? 'Saving...' : 'Save Instructions'}
              </button>
            </div>
            <textarea
              rows={2}
              value={admitInstructions}
              onChange={(e) => setAdmitInstructions(e.target.value)}
              placeholder="e.g. Carry school ID card & blue/black ballpoint pen. Report 15 minutes before start time."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          {/* Configured Rooms List */}
          {rooms.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {rooms.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelectedRoomNumber(r.room_number)}
                  className={cn(
                    'bg-white p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start justify-between',
                    selectedRoomNumber === r.room_number ? 'border-emerald-500 ring-1 ring-emerald-500/20' : 'border-slate-200'
                  )}
                >
                  <div>
                    <div className="font-bold text-slate-900">{r.name}</div>
                    <div className="text-[11px] text-slate-500">{r.room_number} • Cap {r.capacity} ({r.row_count}×{r.col_count})</div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDeleteRoom(r.id); }}
                    className="text-slate-400 hover:text-red-500 p-0.5"
                    title="Delete room"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Visual Seating Grid */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="text-xs font-bold text-slate-900">
                Assigned Seats ({roomSeating.length}) {selectedRoomNumber ? `— ${selectedRoomNumber}` : ''}
              </div>
              {roomSeating.length > 0 && (
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold flex items-center gap-1 hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              )}
            </div>

            {roomSeating.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No seating generated yet. Select an exam and click &quot;Generate Seating&quot;.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5 mt-4">
                {roomSeating.map((seat: any) => {
                  const alt = (Number(seat.row_number || 1) + Number(seat.col_number || 1)) % 2 === 0;
                  return (
                    <div
                      key={seat.id}
                      className={cn(
                        'p-2.5 rounded-xl border text-center',
                        alt ? 'bg-blue-50/70 border-blue-200 text-blue-900' : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      )}
                    >
                      <div className="text-[10px] font-bold opacity-75">{seat.room_number} • {seat.seat_label || `D${seat.desk_number}`}</div>
                      <div className="text-xs font-semibold truncate mt-0.5">{seat.student_name}</div>
                      <div className="text-[10px] font-semibold">{seat.class_grade}-{seat.section} • #{seat.roll_number}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: INVIGILATION DUTIES                                */}
      {/* ========================================================= */}
      {activeTab === 'duties' && (
        <div className="space-y-4">
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800">Invigilation Assignments ({duties.length})</span>
              {placeholderDutiesCount > 0 && (
                <button
                  onClick={handleCleanupPlaceholders}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold hover:bg-amber-100"
                >
                  Clean {placeholderDutiesCount} Unassigned Rows
                </button>
              )}
            </div>

            <button
              onClick={() => {
                setDutyForm({
                  staff_id: faculty[0]?.id || '',
                  room_number: rooms[0]?.room_number || '',
                  exam_date: currentExam?.start_date ? String(currentExam.start_date).slice(0, 10) : '',
                  start_time: '09:00 AM',
                  end_time: '12:00 PM',
                  role: 'Room Invigilator',
                });
                setIsDutyModalOpen(true);
              }}
              disabled={!currentExam || faculty.length === 0}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Assign Faculty</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {duties.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No invigilation duties assigned yet. Assign real faculty members from `institutional_staff`.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Faculty Member</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Exam & Room</th>
                      <th className="px-4 py-2.5">Date & Slot</th>
                      <th className="px-4 py-2.5">Reassign Staff</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {duties.map((d: any) => {
                      const isPlaceholder = !d.staff_id || d.staff_id === ZERO_UUID;
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5">
                            <span className={cn('font-bold', isPlaceholder ? 'text-amber-700' : 'text-slate-900')}>
                              {d.verified_staff_name || d.staff_name}
                            </span>
                            {isPlaceholder && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                Placeholder UUID
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{d.role}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-800">{d.room_number || 'TBD'}</div>
                            <div className="text-[11px] text-slate-500">{d.exam_title}</div>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <div>{d.exam_date ? String(d.exam_date).slice(0, 10) : 'TBD'}</div>
                            <div className="text-[11px] text-slate-500">{d.start_time} – {d.end_time}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <select
                              value={isPlaceholder ? '' : d.staff_id}
                              onChange={(e) => handleReassignDuty(d.id, e.target.value)}
                              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                            >
                              <option value="">Select staff...</option>
                              {faculty.map((f) => (
                                <option key={f.id} value={f.id}>{f.full_name} ({f.staff_code})</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              onClick={() => handleDeleteDuty(d.id)}
                              className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: PUBLISH RESULTS & LOCK                             */}
      {/* ========================================================= */}
      {activeTab === 'publish' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title} ({ex.status})</option>
                ))}
              </select>

              {currentExam && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className={cn(
                    'px-2.5 py-0.5 rounded-full font-semibold border',
                    currentExam.status === 'Published' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                  )}>
                    {currentExam.status}
                  </span>
                  {currentExam.is_locked && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  )}
                  <span className="text-slate-500">
                    Draft: <strong>{currentExam.draft_marks_count || 0}</strong> • Submitted: <strong>{currentExam.submitted_marks_count || 0}</strong> • Published: <strong>{currentExam.published_marks_count || 0}</strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/institution/results?tab=marks_entry"
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Marks Console
              </Link>
              {currentExam && (currentExam.status === 'Published' || currentExam.is_locked) && (
                <button
                  type="button"
                  onClick={() => handleRollbackResults(currentExam.id)}
                  disabled={busyAction === `rollback_${currentExam.id}`}
                  className="px-3.5 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock &amp; Rollback</span>
                </button>
              )}
              {currentExam && currentExam.status !== 'Published' && (
                <button
                  type="button"
                  onClick={() => handleBulkPublishAndLock(currentExam.id)}
                  disabled={busyAction === `publish_${currentExam.id}`}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {busyAction === `publish_${currentExam.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  <span>Publish Results &amp; Lock</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            {publishPreview.loading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600 mx-auto mb-2" />
                Loading class mark-sheet...
              </div>
            ) : publishPreview.students.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No evaluated marks found for this exam yet. Faculty can enter marks via Marks Console or the faculty app.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Student</th>
                      <th className="px-4 py-2.5">Class</th>
                      <th className="px-4 py-2.5">Subjects</th>
                      <th className="px-4 py-2.5">Total</th>
                      <th className="px-4 py-2.5">Percentage</th>
                      <th className="px-4 py-2.5">Grade</th>
                      <th className="px-4 py-2.5">Mark Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {publishPreview.students.map((st: any) => (
                      <tr key={`${st.student_id}_${st.exam_id}`} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{st.student_name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{st.student_code} • Roll #{st.roll_number}</div>
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-700">{st.class_grade}-{st.section}</td>
                        <td className="px-4 py-2.5 font-mono">{st.subjects_count}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{st.total_obtained} / {st.total_max}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-blue-700">{st.percentage}%</td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{st.grade}</td>
                        <td className="px-4 py-2.5">
                          <span className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize border',
                            st.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : st.status === 'submitted' || st.status === 'approved'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          )}>
                            {st.status || 'draft'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: NEW / EDIT EXAM                                    */}
      {/* ========================================================= */}
      {isExamModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingExamId ? 'Edit Examination' : 'Create Examination'}
              </h3>
              <button onClick={() => setIsExamModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={examForm.title}
                  onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  placeholder="e.g. Mid-Term Examination 2026"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session</label>
                  <select
                    value={examForm.academic_year}
                    onChange={(e) => setExamForm({ ...examForm, academic_year: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phase</label>
                  <select
                    value={examForm.phase}
                    onChange={(e) => setExamForm({ ...examForm, phase: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {EXAM_PHASES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grading Scale</label>
                  <select
                    value={examForm.grading_scale_name}
                    onChange={(e) => setExamForm({ ...examForm, grading_scale_name: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="CBSE 9-Point Scale">CBSE 9-Point Scale</option>
                    {gradingScales.map((gs) => (
                      <option key={gs.id} value={gs.scale_name}>{gs.scale_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date {examForm.status !== 'Draft' && '*'}</label>
                  <input
                    type="date"
                    required={examForm.status !== 'Draft'}
                    value={examForm.start_date}
                    onChange={(e) => setExamForm({ ...examForm, start_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Date {examForm.status !== 'Draft' && '*'}</label>
                  <input
                    type="date"
                    required={examForm.status !== 'Draft'}
                    value={examForm.end_date}
                    onChange={(e) => setExamForm({ ...examForm, end_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={examForm.status}
                    onChange={(e) => setExamForm({ ...examForm, status: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    {EXAM_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Target Classes * ({examForm.target_grades.length})</label>
                  <button
                    type="button"
                    onClick={() => setExamForm({
                      ...examForm,
                      target_grades: examForm.target_grades.length === availableClasses.length ? [] : [...availableClasses],
                    })}
                    className="text-[11px] font-semibold text-emerald-600 hover:underline cursor-pointer"
                  >
                    {examForm.target_grades.length === availableClasses.length ? 'Clear' : 'Select All'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableClasses.map((cls) => {
                    const active = examForm.target_grades.includes(cls);
                    return (
                      <button
                        type="button"
                        key={cls}
                        onClick={() => setExamForm({
                          ...examForm,
                          target_grades: active
                            ? examForm.target_grades.filter((g) => g !== cls)
                            : [...examForm.target_grades, cls],
                        })}
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer',
                          active ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sections * ({examForm.sections.length})</label>
                <div className="flex flex-wrap gap-1.5">
                  {availableSections.map((sec) => {
                    const active = examForm.sections.includes(sec);
                    return (
                      <button
                        type="button"
                        key={sec}
                        onClick={() => setExamForm({
                          ...examForm,
                          sections: active ? examForm.sections.filter((s) => s !== sec) : [...examForm.sections, sec],
                        })}
                        className={cn(
                          'px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer',
                          active ? 'bg-blue-50 text-blue-700 border-blue-300' : 'bg-slate-50 text-slate-600 border-slate-200'
                        )}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block font-semibold text-slate-700">
                  Subjects {examForm.status !== 'Draft' && '*'} (Name, Max, Pass)
                </label>
                {suggestedClassSubjects.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {suggestedClassSubjects.map((subName) => {
                      const exists = examForm.subjects.some((s) => s.name.toLowerCase() === subName.toLowerCase());
                      if (exists) return null;
                      return (
                        <button
                          key={subName}
                          type="button"
                          onClick={() =>
                            setExamForm({
                              ...examForm,
                              subjects: [
                                ...examForm.subjects,
                                { name: subName, code: subName.slice(0, 4).toUpperCase(), max_marks: 100, passing_marks: 33 },
                              ],
                            })
                          }
                          className="px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-medium cursor-pointer"
                        >
                          + {subName}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Subject name"
                    value={newSubjectInput.name}
                    onChange={(e) => setNewSubjectInput({ ...newSubjectInput, name: e.target.value })}
                    className="col-span-6 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Max"
                    title="Max Marks"
                    value={newSubjectInput.max_marks}
                    onChange={(e) => setNewSubjectInput({ ...newSubjectInput, max_marks: Number(e.target.value) })}
                    className="col-span-2 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Pass"
                    title="Passing Marks"
                    value={newSubjectInput.passing_marks}
                    onChange={(e) => setNewSubjectInput({ ...newSubjectInput, passing_marks: Number(e.target.value) })}
                    className="col-span-2 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSubjectInput.name.trim()) return;
                      const name = newSubjectInput.name.trim();
                      setExamForm({
                        ...examForm,
                        subjects: [
                          ...examForm.subjects,
                          {
                            name,
                            code: name.slice(0, 4).toUpperCase(),
                            max_marks: newSubjectInput.max_marks || 100,
                            passing_marks: newSubjectInput.passing_marks ?? 33,
                          },
                        ],
                      });
                      setNewSubjectInput({ name: '', max_marks: 100, passing_marks: 33 });
                    }}
                    className="col-span-2 px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                {examForm.subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {examForm.subjects.map((s, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                        {s.name} ({s.passing_marks}/{s.max_marks})
                        <button
                          type="button"
                          onClick={() => setExamForm({ ...examForm, subjects: examForm.subjects.filter((_, i) => i !== idx) })}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block font-semibold text-slate-700 mb-1">Admit Card Instructions</label>
                <textarea
                  rows={2}
                  value={examForm.instructions}
                  onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
                  placeholder="Optional hall ticket rules shown on Student Admit Cards..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsExamModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create_exam'}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'create_exam' ? 'Saving...' : editingExamId ? 'Update Exam' : 'Save Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: SCHEDULE / EDIT PAPER                              */}
      {/* ========================================================= */}
      {isPaperModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingPaperId ? 'Edit Paper Schedule' : 'Schedule Paper'}
              </h3>
              <button onClick={() => setIsPaperModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePaper} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class *</label>
                  <select
                    value={paperForm.class_grade}
                    onChange={(e) => setPaperForm({ ...paperForm, class_grade: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {availableClasses.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Section *</label>
                  <select
                    value={paperForm.section}
                    onChange={(e) => setPaperForm({ ...paperForm, section: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    {availableSections.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    list="exam-paper-subjects"
                    value={paperForm.subject}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matchCatalog = subjectsCatalog.find((s) => s.name.toLowerCase() === val.toLowerCase());
                      setPaperForm((prev) => ({
                        ...prev,
                        subject: val,
                        paper_code: matchCatalog && !prev.paper_code ? `${matchCatalog.code}-${prev.class_grade.replace(/\D/g, '') || '01'}` : prev.paper_code,
                        max_marks: matchCatalog ? Number(matchCatalog.default_max_marks) || prev.max_marks : prev.max_marks,
                        passing_marks: matchCatalog ? Number(matchCatalog.default_passing_marks) ?? prev.passing_marks : prev.passing_marks,
                      }));
                    }}
                    placeholder="e.g. Mathematics"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                  <datalist id="exam-paper-subjects">
                    {Array.from(
                      new Set([
                        ...classSubjects.map((cs) => cs.subject_name),
                        ...subjectsCatalog.map((s) => s.name),
                      ])
                    ).map((subName) => (
                      <option key={subName} value={subName} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Paper Code</label>
                  <input
                    type="text"
                    value={paperForm.paper_code}
                    onChange={(e) => setPaperForm({ ...paperForm, paper_code: e.target.value })}
                    placeholder="MATH-10"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Exam Date *</label>
                  <input
                    type="date"
                    required
                    value={paperForm.exam_date}
                    onChange={(e) => setPaperForm({ ...paperForm, exam_date: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Time</label>
                  <input
                    type="text"
                    value={paperForm.start_time}
                    onChange={(e) => setPaperForm({ ...paperForm, start_time: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Time</label>
                  <input
                    type="text"
                    value={paperForm.end_time}
                    onChange={(e) => setPaperForm({ ...paperForm, end_time: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mins</label>
                  <input
                    type="number"
                    min={15}
                    value={paperForm.duration_minutes}
                    onChange={(e) => setPaperForm({ ...paperForm, duration_minutes: Number(e.target.value) })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mode</label>
                  <select
                    value={paperForm.exam_mode}
                    onChange={(e) => setPaperForm({ ...paperForm, exam_mode: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Written">Written</option>
                    <option value="Practical">Practical</option>
                    <option value="Viva">Viva</option>
                    <option value="Online">Online</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max</label>
                  <input
                    type="number"
                    value={paperForm.max_marks}
                    onChange={(e) => setPaperForm({ ...paperForm, max_marks: Number(e.target.value) })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pass</label>
                  <input
                    type="number"
                    value={paperForm.passing_marks}
                    onChange={(e) => setPaperForm({ ...paperForm, passing_marks: Number(e.target.value) })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Room</label>
                  <select
                    value={paperForm.room_number}
                    onChange={(e) => setPaperForm({ ...paperForm, room_number: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="">TBD</option>
                    {rooms.map((r) => <option key={r.id} value={r.room_number}>{r.room_number}</option>)}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsPaperModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600 cursor-pointer">Cancel</button>
                <button type="submit" disabled={busyAction === 'add_paper'} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-semibold cursor-pointer">
                  {busyAction === 'add_paper' ? 'Saving...' : editingPaperId ? 'Update Paper' : 'Add Paper'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD ROOM                                           */}
      {/* ========================================================= */}
      {isRoomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Add Examination Room</h3>
              <button onClick={() => setIsRoomModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRoom} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Hall Name *</label>
                <input
                  type="text"
                  required
                  value={roomForm.name}
                  onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                  placeholder="e.g. Examination Hall A"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Room Code *</label>
                  <input
                    type="text"
                    required
                    value={roomForm.room_number}
                    onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
                    placeholder="e.g. HALL-A"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Capacity</label>
                  <input
                    type="number"
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rows</label>
                  <input
                    type="number"
                    value={roomForm.row_count}
                    onChange={(e) => setRoomForm({ ...roomForm, row_count: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cols</label>
                  <input
                    type="number"
                    value={roomForm.col_count}
                    onChange={(e) => setRoomForm({ ...roomForm, col_count: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Per Bench</label>
                  <input
                    type="number"
                    min={1}
                    max={3}
                    value={roomForm.students_per_bench}
                    onChange={(e) => setRoomForm({ ...roomForm, students_per_bench: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsRoomModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600">Cancel</button>
                <button type="submit" disabled={busyAction === 'add_room'} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                  Save Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ASSIGN INVIGILATION DUTY                           */}
      {/* ========================================================= */}
      {isDutyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Assign Faculty Invigilator</h3>
              <button onClick={() => setIsDutyModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignDuty} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Faculty Member *</label>
                <select
                  required
                  value={dutyForm.staff_id}
                  onChange={(e) => setDutyForm({ ...dutyForm, staff_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="">Select faculty...</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>{f.full_name} ({f.staff_code} • {f.designation})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hall / Room *</label>
                  <select
                    required
                    value={dutyForm.room_number}
                    onChange={(e) => setDutyForm({ ...dutyForm, room_number: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="">Select room...</option>
                    {rooms.map((r) => <option key={r.id} value={r.room_number}>{r.name} ({r.room_number})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Role</label>
                  <select
                    value={dutyForm.role}
                    onChange={(e) => setDutyForm({ ...dutyForm, role: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="Room Invigilator">Room Invigilator</option>
                    <option value="Chief Invigilator">Chief Invigilator</option>
                    <option value="Flying Squad">Flying Squad</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={dutyForm.exam_date}
                    onChange={(e) => setDutyForm({ ...dutyForm, exam_date: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start</label>
                  <input
                    type="text"
                    value={dutyForm.start_time}
                    onChange={(e) => setDutyForm({ ...dutyForm, start_time: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End</label>
                  <input
                    type="text"
                    value={dutyForm.end_time}
                    onChange={(e) => setDutyForm({ ...dutyForm, end_time: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button type="button" onClick={() => setIsDutyModalOpen(false)} className="px-4 py-2 rounded-xl text-slate-600">Cancel</button>
                <button type="submit" disabled={busyAction === 'add_duty'} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                  Assign Duty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
