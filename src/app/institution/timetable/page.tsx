'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Calendar, Clock, CheckCircle2, AlertCircle, Sparkles, Send, Download,
  Users, Building, Layers, RefreshCw, X, Loader2, Trash2, Plus, Edit3, Check, Info
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FloatingActionDock } from '@/components/institution/FloatingActionDock';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';
import { TimetablePreflightModal } from '@/components/institution/timetable/TimetablePreflightModal';
import type { TimetablePreflightReport } from '@/lib/timetablePreflight';
import { gradeToRoman, parseSubjectRoman } from '@/lib/subjectGrades';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

const TEMPLATE_8_PERIODS = [
  { slot_order: 1, label: 'Period 1', start_time: '08:30 AM', end_time: '09:15 AM', is_break: false },
  { slot_order: 2, label: 'Period 2', start_time: '09:15 AM', end_time: '10:00 AM', is_break: false },
  { slot_order: 3, label: 'Period 3', start_time: '10:00 AM', end_time: '10:45 AM', is_break: false },
  { slot_order: 4, label: 'Recess', start_time: '10:45 AM', end_time: '11:05 AM', is_break: true, break_name: 'Recess' },
  { slot_order: 5, label: 'Period 4', start_time: '11:05 AM', end_time: '11:50 AM', is_break: false },
  { slot_order: 6, label: 'Period 5', start_time: '11:50 AM', end_time: '12:35 PM', is_break: false },
  { slot_order: 7, label: 'Lunch Break', start_time: '12:35 PM', end_time: '01:15 PM', is_break: true, break_name: 'Lunch Break' },
  { slot_order: 8, label: 'Period 6', start_time: '01:15 PM', end_time: '02:00 PM', is_break: false },
];

export default function MasterTimetableModule() {
  const { institution } = useInstitution();

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'class' | 'teacher' | 'campus' | 'bells'>('class');
  const [slots, setSlots] = useState<any[]>([]);
  const [localDraftSlots, setLocalDraftSlots] = useState<any[] | null>(null);
  const [pendingCellPrompt, setPendingCellPrompt] = useState<{ day: string; period: any; existing?: any } | null>(null);
  const [classrooms, setClassrooms] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [subjectsCatalog, setSubjectsCatalog] = useState<any[]>([]);
  const [periodSlots, setPeriodSlots] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({ totalClasses: 0, totalFaculty: 0, totalPeriods: 0, publishedCount: 0, draftCount: 0 });
  const [isPublished, setIsPublished] = useState(false);
  const [hasStagedDraft, setHasStagedDraft] = useState(false);
  const [showingDraft, setShowingDraft] = useState(false);
  const [liveSlotsCount, setLiveSlotsCount] = useState(0);
  const [draftMeta, setDraftMeta] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'auto' | 'draft' | 'live'>('auto');
  const [timetableConfig, setTimetableConfig] = useState<{
    working_days: string[];
    saturday_periods_limit: number | null;
    max_consecutive_periods: number;
    lab_rooms: Array<{ keyword: string; room_number: string }>;
  }>({
    working_days: [...DAYS],
    saturday_periods_limit: 4,
    max_consecutive_periods: 3,
    lab_rooms: [],
  });

  // Filters
  const [selectedClassKey, setSelectedClassKey] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [selectedDay, setSelectedDay] = useState('Monday');

  // Action states
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preflight, setPreflight] = useState<TimetablePreflightReport | null>(null);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [preflightLoading, setPreflightLoading] = useState(false);

  // Cell assignment modal
  const [editingCell, setEditingCell] = useState<{ day: string; period: any; existing?: any } | null>(null);
  const [slotForm, setSlotForm] = useState({ subject: '', subject_id: '', teacher_id: '' });
  const [showAllTeachers, setShowAllTeachers] = useState(false);

  const currentClassroom = useMemo(() => {
    const [g, s] = selectedClassKey.split('::');
    return classrooms.find(
      (c) => String(c.assigned_grade).replace(/^Class\s*/i, '') === g && c.assigned_section === s
    ) || classrooms[0] || null;
  }, [classrooms, selectedClassKey]);

  const currentTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || teachers[0] || null,
    [teachers, selectedTeacherId]
  );

  const localDraftKey = `alpha_timetable_local_draft_${institution?.id || 'default'}`;

  const persistLocalDraft = React.useCallback(
    (nextSlots: any[] | null) => {
      setLocalDraftSlots(nextSlots);
      if (typeof window === 'undefined') return;
      try {
        if (nextSlots === null) {
          window.localStorage.removeItem(localDraftKey);
        } else {
          window.localStorage.setItem(localDraftKey, JSON.stringify(nextSlots));
        }
      } catch {
        // Ignore storage errors
      }
    },
    [localDraftKey]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(localDraftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setLocalDraftSlots(parsed);
          return;
        }
      }
    } catch {
      // Ignore parse errors
    }
    setLocalDraftSlots(null);
  }, [localDraftKey]);

  const effectiveSlots = viewMode === 'live' ? slots : (localDraftSlots ?? slots);
  const isLocalDraft = localDraftSlots !== null && viewMode !== 'live';
  const isInDraftMode = isLocalDraft || showingDraft;

  const busyTeachersInEditingSlot = useMemo(() => {
    const busyMap = new Map<string, string>();
    if (!editingCell || !currentClassroom) return busyMap;
    const gClean = String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '').trim().toLowerCase();
    const secClean = String(currentClassroom.assigned_section || '').trim().toUpperCase();
    effectiveSlots.forEach((s) => {
      if (s.is_break || !s.teacher_id) return;
      if (s.day_of_week !== editingCell.day || Number(s.period_number) !== Number(editingCell.period.slot_order)) return;
      const sg = String(s.grade || '').replace(/^Class\s*/i, '').trim().toLowerCase();
      const ss = String(s.section || '').trim().toUpperCase();
      if (sg === gClean && ss === secClean) return;
      busyMap.set(s.teacher_id, s.class_name || `Class ${sg}-${ss}`);
    });
    return busyMap;
  }, [effectiveSlots, editingCell, currentClassroom]);

  const scheduledSubjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!currentClassroom) return counts;
    const gClean = String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '').trim().toLowerCase();
    const secClean = String(currentClassroom.assigned_section || '').trim().toUpperCase();
    effectiveSlots.forEach((s) => {
      if (s.is_break) return;
      const sg = String(s.grade || '').replace(/^Class\s*/i, '').trim().toLowerCase();
      const ss = String(s.section || '').trim().toUpperCase();
      if (sg !== gClean || ss !== secClean) return;
      if (s.subject_id) {
        counts.set(`id:${s.subject_id}`, (counts.get(`id:${s.subject_id}`) || 0) + 1);
      }
      const subName = String(s.subject || '').trim().toLowerCase();
      if (subName) {
        counts.set(`name:${subName}`, (counts.get(`name:${subName}`) || 0) + 1);
      }
    });
    return counts;
  }, [effectiveSlots, currentClassroom]);

  const isTeacherQualifiedForModal = React.useCallback(
    (t: any, subjectName: string, subjectId?: string) => {
      if (subjectId && Array.isArray(t.subjectIds) && t.subjectIds.includes(subjectId)) return true;
      const parsedTarget = parseSubjectRoman(subjectName);
      const targetBase = (parsedTarget.baseSubject || subjectName).trim().toLowerCase();
      if (!targetBase) return false;
      const classRoman = parsedTarget.romanGrade || gradeToRoman(currentClassroom?.assigned_grade);
      const teacherSubs: string[] = Array.isArray(t.subjects) ? t.subjects : [];
      return teacherSubs.some((rawSub) => {
        const parsed = parseSubjectRoman(rawSub);
        const base = parsed.baseSubject.trim().toLowerCase();
        if (!(base === targetBase || base.includes(targetBase) || targetBase.includes(base))) return false;
        if (classRoman && parsed.romanGrade) return parsed.romanGrade === classRoman;
        return true;
      });
    },
    [currentClassroom?.assigned_grade]
  );

  const filteredModalTeachers = useMemo(() => {
    if (showAllTeachers || (!slotForm.subject_id && !slotForm.subject.trim())) {
      return { list: teachers, filtered: false };
    }
    const matched = teachers.filter((t) =>
      isTeacherQualifiedForModal(t, slotForm.subject, slotForm.subject_id)
    );
    if (matched.length === 0) {
      return { list: teachers, filtered: false };
    }
    return { list: matched, filtered: true };
  }, [teachers, showAllTeachers, slotForm.subject_id, slotForm.subject, isTeacherQualifiedForModal]);

  const cacheKey = `timetable_v2_${institution?.id || 'default'}`;

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  };

  const applyPayload = (data: any) => {
    setIsPublished(Boolean(data.isPublished));
    setHasStagedDraft(Boolean(data.hasStagedDraft));
    setShowingDraft(Boolean(data.showingDraft));
    setLiveSlotsCount(Number(data.liveSlotsCount) || 0);
    setDraftMeta(data.draftMeta || null);
    if (data.preflight !== undefined) {
      setPreflight(data.preflight || null);
    }
    if (data.timetableConfig) {
      setTimetableConfig({
        working_days: Array.isArray(data.timetableConfig.working_days) ? data.timetableConfig.working_days : [...DAYS],
        saturday_periods_limit:
          data.timetableConfig.saturday_periods_limit !== undefined ? data.timetableConfig.saturday_periods_limit : 4,
        max_consecutive_periods: Number(data.timetableConfig.max_consecutive_periods) || 3,
        lab_rooms: Array.isArray(data.timetableConfig.lab_rooms) ? data.timetableConfig.lab_rooms : [],
      });
    }
    setSlots(data.slots || []);
    setClassrooms(data.classrooms || []);
    setTeachers(data.teachers || []);
    setSubjectsCatalog(data.subjectsCatalog || []);
    setStats(data.stats || {});
    setPeriodSlots(
      (data.timetablePeriods || []).map((p: any, idx: number) => ({
        id: p.id,
        slot_order: p.slot_order || p.number || idx + 1,
        label: p.label,
        start_time: p.startTime || p.start_time,
        end_time: p.endTime || p.end_time,
        is_break: Boolean(p.isBreak || p.is_break),
        break_name: p.break_name,
      }))
    );

    if (data.classrooms?.length > 0 && !selectedClassKey) {
      const c = data.classrooms[0];
      setSelectedClassKey(`${String(c.assigned_grade).replace(/^Class\s*/i, '')}::${c.assigned_section}`);
    }
    if (data.teachers?.length > 0 && !selectedTeacherId) {
      setSelectedTeacherId(data.teachers[0].id);
    }
  };

  const fetchData = async (force = false, explicitView?: 'auto' | 'draft' | 'live') => {
    const targetView = explicitView || viewMode;
    try {
      if (!force && targetView === 'auto' && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          applyPayload(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch(`/api/institution/timetable?view=${targetView}`);
      const json = await res.json();
      if (json.success) {
        applyPayload(json);
        if (targetView === 'auto') setClientNavCache(cacheKey, json);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchDataRef = React.useRef(fetchData);
  fetchDataRef.current = fetchData;

  useEffect(() => {
    fetchDataRef.current();
  }, [institution?.id]);

  // Sync live when Alpha AI Copilot drafts, edits, or publishes a timetable
  useEffect(() => {
    const onPlatformChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const actionCode = String(detail?.action || '');
      if (actionCode.startsWith('TIMETABLE_') || actionCode === 'BATCH_OPERATIONS_COMPLETED') {
        invalidateClientNavCache(cacheKey);
        if (actionCode === 'TIMETABLE_DRAFT_GENERATED' || actionCode === 'TIMETABLE_DRAFT_UPDATED') {
          setViewMode('draft');
          fetchDataRef.current(true, 'draft');
        } else if (actionCode === 'TIMETABLE_PUBLISHED') {
          setViewMode('live');
          fetchDataRef.current(true, 'live');
        } else {
          fetchDataRef.current(true);
        }
      }
    };
    window.addEventListener('platform-data-changed', onPlatformChange);
    return () => window.removeEventListener('platform-data-changed', onPlatformChange);
  }, [institution?.id, cacheKey]);

  // Map slots for selected class
  const classSlotMap = useMemo(() => {
    const map = new Map<string, any>();
    if (!currentClassroom) return map;
    const g = String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '');
    const sec = currentClassroom.assigned_section;
    effectiveSlots
      .filter((s) => String(s.grade).replace(/^Class\s*/i, '') === g && s.section === sec)
      .forEach((s) => map.set(`${s.day_of_week}-${s.period_number}`, s));
    return map;
  }, [effectiveSlots, currentClassroom]);

  // Map slots for selected teacher (across all classes)
  const teacherSlotMap = useMemo(() => {
    const map = new Map<string, any>();
    if (!currentTeacher) return map;
    effectiveSlots
      .filter((s) => s.teacher_id === currentTeacher.id && !s.is_break)
      .forEach((s) => map.set(`${s.day_of_week}-${s.period_number}`, s));
    return map;
  }, [effectiveSlots, currentTeacher]);

  const launchCellEditor = (day: string, period: any, existing?: any) => {
    if (!currentClassroom) return;
    const mappedList = Array.isArray(currentClassroom.classSubjects) ? currentClassroom.classSubjects : [];
    const firstMapped = mappedList[0];
    setEditingCell({ day, period, existing });
    setShowAllTeachers(false);
    setSlotForm({
      subject: existing?.subject || firstMapped?.subject_name || '',
      subject_id: existing?.subject_id || firstMapped?.subject_id || '',
      teacher_id: existing?.teacher_id || firstMapped?.teacher_id || teachers[0]?.id || '',
    });
  };

  // Open cell editor (prompts to enter Draft Mode if currently viewing Live)
  const openCellEditor = (day: string, period: any, existing?: any) => {
    if (!currentClassroom) return;
    if (isPublished && !isInDraftMode) {
      setPendingCellPrompt({ day, period, existing });
      return;
    }
    launchCellEditor(day, period, existing);
  };

  const confirmSwitchToDraftMode = () => {
    if (!pendingCellPrompt) return;
    const draftCopy = effectiveSlots.map((s) => ({ ...s, status: 'draft' }));
    persistLocalDraft(draftCopy);
    setViewMode('draft');
    const target = pendingCellPrompt;
    setPendingCellPrompt(null);
    launchCellEditor(target.day, target.period, target.existing);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !currentClassroom) return;
    const selectedTeacher = teachers.find((t) => t.id === slotForm.teacher_id);
    const gradeClean = String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '').trim();
    const secClean = String(currentClassroom.assigned_section || '').trim();
    const className = `Class ${gradeClean} - ${secClean}`;
    const roomClean = currentClassroom.room_number || 'TBD';

    // Validate teacher & room clashes locally (zero DB calls while drafting)
    const teacherClash = effectiveSlots.find(
      (s) =>
        !s.is_break &&
        s.teacher_id === slotForm.teacher_id &&
        s.day_of_week === editingCell.day &&
        Number(s.period_number) === Number(editingCell.period.slot_order) &&
        !(String(s.grade).replace(/^Class\s*/i, '').trim() === gradeClean && String(s.section).trim() === secClean)
    );
    if (teacherClash) {
      notify(
        `Faculty clash: ${selectedTeacher?.name || 'Teacher'} is already in ${teacherClash.class_name} (${teacherClash.subject}).`,
        'error'
      );
      return;
    }

    if (roomClean !== 'TBD') {
      const roomClash = effectiveSlots.find(
        (s) =>
          !s.is_break &&
          s.room_number === roomClean &&
          s.day_of_week === editingCell.day &&
          Number(s.period_number) === Number(editingCell.period.slot_order) &&
          !(String(s.grade).replace(/^Class\s*/i, '').trim() === gradeClean && String(s.section).trim() === secClean)
      );
      if (roomClash) {
        notify(`Room clash: Room ${roomClean} is booked by ${roomClash.class_name}.`, 'error');
        return;
      }
    }

    const updatedSlot = {
      id: editingCell.existing?.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      class_id: currentClassroom.id || null,
      class_name: className,
      grade: gradeClean,
      section: secClean,
      room_number: roomClean,
      day_of_week: editingCell.day,
      period_number: editingCell.period.slot_order,
      time_slot: `${editingCell.period.start_time} - ${editingCell.period.end_time}`,
      start_time: editingCell.period.start_time,
      end_time: editingCell.period.end_time,
      subject: slotForm.subject,
      subject_id: slotForm.subject_id || null,
      teacher_id: slotForm.teacher_id,
      teacher_name: selectedTeacher?.name || 'Faculty',
      is_break: false,
      status: 'draft',
    };

    const base = effectiveSlots.filter(
      (s) =>
        !(
          String(s.grade).replace(/^Class\s*/i, '').trim() === gradeClean &&
          String(s.section).trim() === secClean &&
          s.day_of_week === editingCell.day &&
          Number(s.period_number) === Number(editingCell.period.slot_order)
        )
    );
    persistLocalDraft([...base, updatedSlot]);
    setViewMode('draft');
    setEditingCell(null);
    notify('Saved to local draft (click Publish when ready)');
  };

  const handleClearSlot = async () => {
    if (!editingCell || !currentClassroom) return;
    const gradeClean = String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '').trim();
    const secClean = String(currentClassroom.assigned_section || '').trim();
    const nextSlots = effectiveSlots.filter(
      (s) =>
        !(
          String(s.grade).replace(/^Class\s*/i, '').trim() === gradeClean &&
          String(s.section).trim() === secClean &&
          s.day_of_week === editingCell.day &&
          Number(s.period_number) === Number(editingCell.period.slot_order)
        )
    );
    persistLocalDraft(nextSlots);
    setViewMode('draft');
    setEditingCell(null);
    notify('Slot cleared in local draft');
  };

  const refreshPreflight = async (openModal = false) => {
    if (openModal) setPreflightOpen(true);
    try {
      setPreflightLoading(true);
      const res = await fetch('/api/institution/timetable?preflightOnly=1', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.preflight) {
        setPreflight(json.preflight);
      }
    } catch (err) {
      console.error('Failed to run timetable preflight check:', err);
    } finally {
      setPreflightLoading(false);
    }
  };

  const handleGenerateDraft = async () => {
    try {
      setBusy('generate');
      const res = await fetch('/api/institution/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_draft',
          workingDays: timetableConfig.working_days,
          saturdayPeriodsLimit: timetableConfig.saturday_periods_limit,
        }),
      });
      const json = await res.json();
      if (json.success) {
        persistLocalDraft(null);
        setViewMode('draft');
        notify(json.message);
        invalidateClientNavCache('timetable_');
        await fetchData(true, 'draft');
      } else {
        notify(json.error || 'Generation failed', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleDiscardDraft = async () => {
    try {
      setBusy('discard');
      persistLocalDraft(null);
      if (hasStagedDraft) {
        await fetch('/api/institution/timetable', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'discard_draft' }),
        });
      }
      setViewMode('auto');
      notify('Draft discarded');
      invalidateClientNavCache('timetable_');
      await fetchData(true, 'auto');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setBusy('config');
      const res = await fetch('/api/institution/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_config', ...timetableConfig }),
      });
      const json = await res.json();
      if (json.success) {
        notify(json.message);
        invalidateClientNavCache('timetable_');
        await fetchData(true);
      } else {
        notify(json.error || 'Failed to save configuration', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async () => {
    try {
      setBusy('publish');
      const res = await fetch('/api/institution/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish',
          ...(localDraftSlots !== null ? { slots: localDraftSlots } : {}),
        }),
      });
      const json = await res.json();
      if (json.success) {
        persistLocalDraft(null);
        setViewMode('live');
        notify(json.message);
        invalidateClientNavCache('timetable_');
        invalidateClientNavCache('notices_');
        await fetchData(true, 'live');
      } else {
        notify(json.error || 'Publish blocked due to conflict', 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleSaveBells = async () => {
    try {
      setBusy('bells');
      const res = await fetch('/api/institution/timetable/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periods: periodSlots }),
      });
      const json = await res.json();
      if (json.success) {
        notify('Bell timings saved');
        invalidateClientNavCache('timetable_');
        await fetchData(true);
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-xs text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-[#185adb] mx-auto mb-2" />
        Loading Master Timetable...
      </div>
    );
  }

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

      {/* Timetable Status Pills */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className={cn(
          'px-2.5 py-1 rounded-full text-[11px] font-medium border',
          isInDraftMode
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : isPublished
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-slate-100 text-slate-600 border-slate-200'
        )}>
          {isLocalDraft
            ? `Local Draft (${effectiveSlots.length} periods)`
            : showingDraft
            ? `Draft Staged (${effectiveSlots.length} periods)`
            : isPublished
            ? `Live Published (${liveSlotsCount})`
            : 'Unscheduled'}
        </span>

        {(hasStagedDraft || localDraftSlots !== null) && (
          <div className="flex items-center gap-1 bg-white p-0.5 rounded-xl border border-slate-200 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setViewMode('draft');
                if (localDraftSlots === null) fetchData(true, 'draft');
              }}
              className={cn('px-2.5 py-1 rounded-lg font-medium cursor-pointer', isInDraftMode ? 'bg-amber-100 text-amber-900' : 'text-slate-600')}
            >
              Preview Draft
            </button>
            <button
              type="button"
              onClick={() => { setViewMode('live'); fetchData(true, 'live'); }}
              className={cn('px-2.5 py-1 rounded-lg font-medium cursor-pointer', !isInDraftMode ? 'bg-emerald-100 text-emerald-900' : 'text-slate-600')}
            >
              View Live ({liveSlotsCount})
            </button>
          </div>
        )}
      </div>

      {/* Floating Action Dock */}
      <FloatingActionDock>
        <button
          onClick={() => fetchData(true)}
          className="p-2 rounded-full hover:bg-slate-100 text-slate-700 cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
        {(hasStagedDraft || localDraftSlots !== null) && (
          <button
            type="button"
            onClick={handleDiscardDraft}
            disabled={busy === 'discard'}
            className="px-3 py-1.5 rounded-full text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
          >
            Discard
          </button>
        )}
        <button
          type="button"
          onClick={() => refreshPreflight(true)}
          title="AI Draft Preflight Checklist"
          aria-label="Check AI timetable preflight parameters"
          className={cn(
            'relative w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer',
            preflight?.status === 'blocked'
              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              : preflight?.status === 'warning'
              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              : preflight?.status === 'ready'
              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'text-slate-700 hover:bg-slate-100'
          )}
        >
          <Info className="w-3.5 h-3.5" />
          {preflight && (
            <span
              className={cn(
                'absolute top-0.5 right-0.5 w-2 h-2 rounded-full ring-2 ring-white',
                preflight.status === 'blocked'
                  ? 'bg-rose-500'
                  : preflight.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              )}
            />
          )}
        </button>
        <button
          onClick={handleGenerateDraft}
          disabled={busy === 'generate'}
          className="px-3 py-1.5 rounded-full bg-sky-50 hover:bg-sky-100 text-[#185adb] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          {busy === 'generate' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>Generate ({timetableConfig.working_days.length}d)</span>
        </button>
        <button
          onClick={handlePublish}
          disabled={busy === 'publish' || effectiveSlots.length === 0}
          className="px-3.5 py-1.5 rounded-full bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          {busy === 'publish' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>Publish</span>
        </button>
      </FloatingActionDock>

      {/* Draft Shortfall & Substitution Alerts */}
      {showingDraft && draftMeta && ((draftMeta.shortfalls?.length || 0) > 0 || (draftMeta.conflictDetails?.length || 0) > 0) && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 space-y-1.5 text-xs text-amber-900">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Draft Diagnostics: {draftMeta.shortfalls?.length || 0} unscheduled period notice(s)
            </span>
          </div>
          {Array.isArray(draftMeta.shortfalls) && draftMeta.shortfalls.slice(0, 3).map((msg: string, idx: number) => (
            <div key={`sf-${idx}`} className="text-[11px] text-amber-800 pl-5">• {msg}</div>
          ))}
          {Array.isArray(draftMeta.conflictDetails) && draftMeta.conflictDetails.slice(0, 3).map((msg: string, idx: number) => (
            <div key={`cd-${idx}`} className="text-[11px] text-amber-800 pl-5">• {msg}</div>
          ))}
        </div>
      )}

      {/* Dashboard-Style Colored KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 border-t-2 border-t-sky-500 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Classrooms</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{classrooms.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
            <Building className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 border-t-2 border-t-indigo-500 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Teachers</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{teachers.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 border-t-2 border-t-violet-500 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Bell Slots</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{periodSlots.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 border-t-2 border-t-emerald-500 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex items-center justify-between">
          <div>
            <span className="text-[10.5px] font-bold text-emerald-600 uppercase tracking-wider">Assigned Periods</span>
            <div className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{effectiveSlots.length}</div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Layers className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-slate-200 overflow-x-auto">
        {[
          { id: 'class', label: 'Class View', icon: Building },
          { id: 'teacher', label: 'Faculty View', icon: Users },
          { id: 'campus', label: 'Campus Matrix', icon: Layers },
          { id: 'bells', label: 'Bell Timings', icon: Clock },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer',
                activeTab === tab.id ? 'bg-[#185adb] text-white' : 'text-slate-600 hover:bg-slate-50'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: CLASS VIEW (WITH CLICK-TO-ASSIGN + CLASH CHECKS)   */}
      {/* ========================================================= */}
      {activeTab === 'class' && (
        <div className="space-y-3">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {classrooms.length === 0 ? (
                <span className="text-xs text-slate-500">No classrooms configured in Infrastructure yet.</span>
              ) : (
                classrooms.map((c) => {
                  const key = `${String(c.assigned_grade).replace(/^Class\s*/i, '')}::${c.assigned_section}`;
                  const active = currentClassroom?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setSelectedClassKey(key)}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border',
                        active ? 'bg-sky-50 text-[#185adb] border-sky-200' : 'bg-slate-50 text-slate-600 border-slate-200'
                      )}
                    >
                      Class {String(c.assigned_grade).replace(/^Class\s*/i, '')}-{c.assigned_section}
                    </button>
                  );
                })
              )}
            </div>
            {currentClassroom && (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                {currentClassroom.room_number && currentClassroom.room_number !== 'TBD' ? (
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-mono">
                    Room {currentClassroom.room_number} (Full Year)
                  </span>
                ) : (
                  <Link
                    href="/institution/classes"
                    className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                  >
                    Set Room in Classes → Academics
                  </Link>
                )}
              </div>
            )}
          </div>

          {periodSlots.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
              <p className="text-xs font-bold text-slate-700">No Bell Timings Configured</p>
              <button onClick={() => setActiveTab('bells')} className="px-4 py-2 rounded-xl bg-[#185adb] text-white text-xs font-bold">
                Configure Bell Slots
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full table-fixed text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-2.5 w-[68px] border-r border-slate-200">Day</th>
                    {periodSlots.map((p) => (
                      <th key={p.slot_order} className={cn('py-2 px-1.5 border-r border-slate-200 last:border-r-0', p.is_break ? 'bg-amber-50/70 text-amber-800 text-center w-[54px]' : '')}>
                        <div className="truncate font-medium">{p.label}</div>
                        <div className="text-[10px] font-normal text-slate-400 truncate">
                          {String(p.start_time || '').replace(/\s*(AM|PM)/gi, '')}–{String(p.end_time || '').replace(/\s*(AM|PM)/gi, '')}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DAYS.filter((d) => timetableConfig.working_days.includes(d)).map((day) => {
                    const nonBreakSlots = periodSlots.filter((ps) => !ps.is_break);
                    return (
                      <tr key={day}>
                        <td className="py-2 px-2.5 font-medium text-slate-700 bg-slate-50/40 border-r border-slate-200 whitespace-nowrap" title={day}>
                          {day.slice(0, 3)}
                        </td>
                        {periodSlots.map((p) => {
                          if (p.is_break) {
                            return (
                              <td key={p.slot_order} className="py-2 px-1 text-center bg-amber-50/30 text-[10px] font-medium text-amber-700 border-r border-slate-100 truncate">
                                {p.break_name || 'Break'}
                              </td>
                            );
                          }
                          const nonBreakIdx = nonBreakSlots.findIndex((ps) => ps.slot_order === p.slot_order);
                          const isSatHalfDayOff =
                            day === 'Saturday' &&
                            timetableConfig.saturday_periods_limit !== null &&
                            nonBreakIdx >= timetableConfig.saturday_periods_limit;
                          const slot = classSlotMap.get(`${day}-${p.slot_order}`);
                          if (isSatHalfDayOff && !slot) {
                            return (
                              <td key={p.slot_order} className="py-1.5 px-1.5 border-r border-slate-100 last:border-r-0 bg-slate-50/60 text-center text-[10px] text-slate-400">
                                Off
                              </td>
                            );
                          }
                          return (
                            <td
                              key={p.slot_order}
                              onClick={() => openCellEditor(day, p, slot)}
                              className="p-1.5 border-r border-slate-100 last:border-r-0 cursor-pointer hover:bg-sky-50/40 transition-colors"
                            >
                              {slot ? (
                                <div className={cn('px-2 py-1.5 rounded-lg border', slot.status === 'published' ? 'bg-sky-50/70 border-sky-200' : 'bg-amber-50/50 border-amber-200')}>
                                  <div className="text-[11px] font-medium text-slate-900 truncate">{slot.subject}</div>
                                  <div className="text-[10px] font-normal text-slate-500 truncate mt-0.5">
                                    {slot.teacher_name}
                                  </div>
                                </div>
                              ) : (
                                <div className="px-2 py-1.5 rounded-lg border border-dashed border-slate-200 text-center text-[10px] font-normal text-slate-400 hover:border-sky-300 hover:text-[#185adb]">
                                  + Assign
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: FACULTY VIEW (FROM SAME TIMETABLE MASTER ROWS)     */}
      {/* ========================================================= */}
      {activeTab === 'teacher' && (
        <div className="space-y-3">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {teachers.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeacherId(t.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border',
                    currentTeacher?.id === t.id ? 'bg-[#185adb] text-white border-[#185adb]' : 'bg-slate-50 text-slate-700 border-slate-200'
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {currentTeacher && (
              <div className="text-xs text-slate-600 flex items-center gap-3">
                <span>Homeroom: <strong>{currentTeacher.homeroomClass || 'None'}</strong></span>
                <span>Load: <strong>{teacherSlotMap.size} periods/wk</strong></span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full table-fixed text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-medium text-slate-600">
                  <th className="py-2 px-2.5 w-[68px] border-r border-slate-200">Day</th>
                  {periodSlots.map((p) => (
                    <th key={p.slot_order} className={cn('py-2 px-1.5 border-r border-slate-200 last:border-r-0', p.is_break ? 'bg-amber-50/70 text-amber-800 text-center w-[54px]' : '')}>
                      <div className="truncate font-medium">{p.label}</div>
                      <div className="text-[10px] font-normal text-slate-400 truncate">
                        {String(p.start_time || '').replace(/\s*(AM|PM)/gi, '')}–{String(p.end_time || '').replace(/\s*(AM|PM)/gi, '')}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DAYS.filter((d) => timetableConfig.working_days.includes(d)).map((day) => (
                  <tr key={day}>
                    <td className="py-2 px-2.5 font-medium text-slate-700 bg-slate-50/40 border-r border-slate-200 whitespace-nowrap" title={day}>
                      {day.slice(0, 3)}
                    </td>
                    {periodSlots.map((p) => {
                      if (p.is_break) {
                        return (
                          <td key={p.slot_order} className="py-2 px-1 text-center bg-amber-50/30 text-[10px] font-medium text-amber-700 border-r border-slate-100 truncate">
                            {p.break_name || 'Break'}
                          </td>
                        );
                      }
                      const slot = teacherSlotMap.get(`${day}-${p.slot_order}`);
                      return (
                        <td key={p.slot_order} className="p-1.5 border-r border-slate-100 last:border-r-0">
                          {slot ? (
                            <div className="px-2 py-1.5 rounded-lg border bg-sky-50/70 border-sky-200">
                              <div className="text-[11px] font-medium text-slate-900 truncate">{slot.subject}</div>
                              <div className="text-[10px] font-normal text-slate-500 flex items-center justify-between gap-1 mt-0.5">
                                <span className="truncate">{slot.class_name}</span>
                                <span className="font-mono shrink-0">R-{slot.room_number}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="px-2 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/50 text-center text-[10px] font-medium text-emerald-700">
                              Free
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: CAMPUS MATRIX                                      */}
      {/* ========================================================= */}
      {activeTab === 'campus' && (
        <div className="space-y-3">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center gap-1.5 overflow-x-auto">
            {DAYS.filter((d) => timetableConfig.working_days.includes(d)).map((day) => (
              <button
                key={day}
                onClick={() => setSelectedDay(day)}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-bold border',
                  selectedDay === day ? 'bg-[#185adb] text-white border-[#185adb]' : 'bg-slate-50 text-slate-700 border-slate-200'
                )}
              >
                {day}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3 w-32 border-r border-slate-200">Class</th>
                  {periodSlots.map((p) => (
                    <th key={p.slot_order} className={cn('py-2.5 px-2.5 border-r border-slate-200 last:border-r-0', p.is_break ? 'bg-amber-50/70 text-center w-20' : 'min-w-[130px]')}>
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classrooms.map((cls) => {
                  const g = String(cls.assigned_grade).replace(/^Class\s*/i, '');
                  return (
                    <tr key={cls.id}>
                      <td className="py-2.5 px-3 font-bold text-slate-900 bg-slate-50/40 border-r border-slate-200">
                        Class {g}-{cls.assigned_section}
                      </td>
                      {periodSlots.map((p) => {
                        if (p.is_break) {
                          return <td key={p.slot_order} className="py-2 px-1 text-center bg-amber-50/30 text-[10px] text-amber-700 border-r border-slate-100">Break</td>;
                        }
                        const slot = effectiveSlots.find(
                          (s) => String(s.grade).replace(/^Class\s*/i, '') === g && s.section === cls.assigned_section && s.day_of_week === selectedDay && s.period_number === p.slot_order
                        );
                        return (
                          <td key={p.slot_order} className="py-2 px-2 border-r border-slate-100 last:border-r-0">
                            {slot ? (
                              <div className="p-1.5 rounded-lg border bg-sky-50/60 border-sky-200">
                                <div className="font-bold truncate">{slot.subject}</div>
                                <div className="text-[10px] text-slate-600 truncate">{slot.teacher_name}</div>
                              </div>
                            ) : (
                              <div className="text-center text-[10px] text-slate-300">—</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: BELL TIMINGS & SCHEDULER RULES                     */}
      {/* ========================================================= */}
      {activeTab === 'bells' && (
        <div className="space-y-4">
          {/* Working Days, Half-Day Saturday & Lab Rules */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Working Days, Faculty Caps &amp; Shared Labs</h3>
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={busy === 'config'}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{busy === 'config' ? 'Saving...' : 'Save Scheduler Rules'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Active Working Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((d) => {
                    const active = timetableConfig.working_days.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? timetableConfig.working_days.filter((x) => x !== d)
                            : DAYS.filter((x) => x === d || timetableConfig.working_days.includes(x));
                          if (next.length > 0) setTimetableConfig({ ...timetableConfig, working_days: next });
                        }}
                        className={cn(
                          'px-2.5 py-1 rounded-lg border font-medium cursor-pointer',
                          active ? 'bg-sky-50 text-[#185adb] border-sky-300' : 'bg-slate-50 text-slate-500 border-slate-200'
                        )}
                      >
                        {d.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Saturday Schedule Mode</label>
                <select
                  value={timetableConfig.saturday_periods_limit === null ? 'full' : String(timetableConfig.saturday_periods_limit)}
                  onChange={(e) =>
                    setTimetableConfig({
                      ...timetableConfig,
                      saturday_periods_limit: e.target.value === 'full' ? null : Number(e.target.value),
                    })
                  }
                  disabled={!timetableConfig.working_days.includes('Saturday')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-50"
                >
                  <option value="full">Full Day (All Periods)</option>
                  <option value="3">Half-Day (First 3 Periods)</option>
                  <option value="4">Half-Day (First 4 Periods)</option>
                  <option value="5">Half-Day (First 5 Periods)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Max Consecutive Periods / Teacher</label>
                <select
                  value={timetableConfig.max_consecutive_periods}
                  onChange={(e) =>
                    setTimetableConfig({ ...timetableConfig, max_consecutive_periods: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value={2}>2 consecutive periods</option>
                  <option value={3}>3 consecutive periods (Recommended)</option>
                  <option value={4}>4 consecutive periods</option>
                  <option value={6}>No cap</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Dedicated Shared Lab / Activity Rooms</span>
                <button
                  type="button"
                  onClick={() =>
                    setTimetableConfig({
                      ...timetableConfig,
                      lab_rooms: [...timetableConfig.lab_rooms, { keyword: '', room_number: '' }],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  + Add Lab Rule
                </button>
              </div>
              {timetableConfig.lab_rooms.map((lr, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Subject keyword (e.g. Computer, Physics)"
                    value={lr.keyword}
                    onChange={(e) => {
                      const next = [...timetableConfig.lab_rooms];
                      next[idx] = { ...next[idx], keyword: e.target.value };
                      setTimetableConfig({ ...timetableConfig, lab_rooms: next });
                    }}
                    className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="Dedicated Room (e.g. COMP-LAB-1)"
                    value={lr.room_number}
                    onChange={(e) => {
                      const next = [...timetableConfig.lab_rooms];
                      next[idx] = { ...next[idx], room_number: e.target.value };
                      setTimetableConfig({ ...timetableConfig, lab_rooms: next });
                    }}
                    className="w-44 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTimetableConfig({
                        ...timetableConfig,
                        lab_rooms: timetableConfig.lab_rooms.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">Bell Schedule ({periodSlots.length} slots)</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPeriodSlots(TEMPLATE_8_PERIODS)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50"
              >
                Load Standard Template
              </button>
              <button
                onClick={() => setPeriodSlots([
                  ...periodSlots,
                  { slot_order: periodSlots.length + 1, label: `Period ${periodSlots.length + 1}`, start_time: '08:30 AM', end_time: '09:15 AM', is_break: false },
                ])}
                className="px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-[#185adb] text-xs font-bold"
              >
                + Add Slot
              </button>
              <button
                onClick={handleSaveBells}
                disabled={busy === 'bells'}
                className="px-4 py-1.5 rounded-xl bg-[#185adb] text-white text-xs font-bold flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{busy === 'bells' ? 'Saving...' : 'Save Bells'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                <tr>
                  <th className="py-2 px-3 w-12">#</th>
                  <th className="py-2 px-3 w-28">Type</th>
                  <th className="py-2 px-3">Label</th>
                  <th className="py-2 px-3">Start</th>
                  <th className="py-2 px-3">End</th>
                  <th className="py-2 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodSlots.map((p, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-mono font-bold">{p.slot_order}</td>
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          const copy = [...periodSlots];
                          copy[idx].is_break = !copy[idx].is_break;
                          setPeriodSlots(copy);
                        }}
                        className={cn(
                          'px-2 py-0.5 rounded text-[10px] font-bold border',
                          p.is_break ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-sky-50 text-[#185adb] border-sky-200'
                        )}
                      >
                        {p.is_break ? 'Break' : 'Period'}
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={p.label}
                        onChange={(e) => {
                          const copy = [...periodSlots];
                          copy[idx].label = e.target.value;
                          setPeriodSlots(copy);
                        }}
                        className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={p.start_time}
                        onChange={(e) => {
                          const copy = [...periodSlots];
                          copy[idx].start_time = e.target.value;
                          setPeriodSlots(copy);
                        }}
                        className="w-28 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={p.end_time}
                        onChange={(e) => {
                          const copy = [...periodSlots];
                          copy[idx].end_time = e.target.value;
                          setPeriodSlots(copy);
                        }}
                        className="w-28 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={() => setPeriodSlots(periodSlots.filter((_, i) => i !== idx).map((x, i) => ({ ...x, slot_order: i + 1 })))}
                        className="text-red-500 p-1 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
      {/* PROMPT: SWITCH FROM LIVE TO LOCAL DRAFT MODE              */}
      {/* ========================================================= */}
      {pendingCellPrompt && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Switch to Draft Mode?</h3>
              <button
                type="button"
                onClick={() => setPendingCellPrompt(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                This timetable is currently <span className="font-semibold text-emerald-700">Live</span>. Editing in Draft Mode keeps your changes locally without affecting the live schedule until you click <span className="font-semibold text-[#185adb]">Publish</span>.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingCellPrompt(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmSwitchToDraftMode}
                  className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold cursor-pointer"
                >
                  Switch to Draft Mode
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ASSIGN / EDIT TIMETABLE SLOT                       */}
      {/* ========================================================= */}
      {editingCell && currentClassroom && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Class {String(currentClassroom.assigned_grade).replace(/^Class\s*/i, '')}-{currentClassroom.assigned_section} • {editingCell.day}
                </h3>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px] text-slate-500">
                  <span>
                    {editingCell.period.label} ({editingCell.period.start_time} – {editingCell.period.end_time})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                    {currentClassroom.room_number && currentClassroom.room_number !== 'TBD'
                      ? `Room ${currentClassroom.room_number} (Year-long)`
                      : 'Room assigned under Classes → Academics'}
                  </span>
                </div>
              </div>
              <button onClick={() => setEditingCell(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700">Subject *</label>
                  {Array.isArray(currentClassroom.classSubjects) && currentClassroom.classSubjects.length > 0 && (
                    <span className="text-[10px] text-slate-400">
                      Quick-pick (Scheduled / Target p/wk)
                    </span>
                  )}
                </div>

                {Array.isArray(currentClassroom.classSubjects) && currentClassroom.classSubjects.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {currentClassroom.classSubjects.map((cs: any) => {
                        const scheduledCount =
                          scheduledSubjectCounts.get(`id:${cs.subject_id}`) ??
                          scheduledSubjectCounts.get(`name:${String(cs.subject_name || '').trim().toLowerCase()}`) ??
                          0;
                        const targetCount = cs.periods_per_week !== null && cs.periods_per_week !== undefined ? Number(cs.periods_per_week) : null;
                        const selected =
                          slotForm.subject_id === cs.subject_id ||
                          String(slotForm.subject || '').trim().toLowerCase() ===
                            String(cs.subject_name || '').trim().toLowerCase();
                        const quotaMet = targetCount !== null && scheduledCount >= targetCount;

                        return (
                          <button
                            key={cs.id || cs.subject_id}
                            type="button"
                            onClick={() => {
                              const qualifiedFree = teachers.find(
                                (t) =>
                                  !busyTeachersInEditingSlot.has(t.id) &&
                                  isTeacherQualifiedForModal(t, cs.subject_name, cs.subject_id)
                              );
                              const mappedFree =
                                cs.teacher_id && !busyTeachersInEditingSlot.has(cs.teacher_id)
                                  ? cs.teacher_id
                                  : qualifiedFree?.id || cs.teacher_id || slotForm.teacher_id;
                              setSlotForm({
                                subject_id: cs.subject_id,
                                subject: cs.subject_name,
                                teacher_id: mappedFree,
                              });
                            }}
                            className={cn(
                              'px-2.5 py-1.5 rounded-xl border text-left transition-all flex items-center gap-1.5 cursor-pointer',
                              selected
                                ? 'bg-[#185adb] text-white border-[#185adb] shadow-xs'
                                : quotaMet
                                ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:border-emerald-300'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-300 hover:bg-sky-50/60'
                            )}
                          >
                            <span className="font-semibold">{cs.subject_name}</span>
                            <span
                              className={cn(
                                'text-[10px] font-mono px-1.5 py-0.2 rounded-md',
                                selected
                                  ? 'bg-white/20 text-white'
                                  : quotaMet
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-white text-slate-500 border border-slate-200/70'
                              )}
                            >
                              {scheduledCount}/{targetCount ?? '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <select
                      required
                      value={slotForm.subject_id || slotForm.subject}
                      onChange={(e) => {
                        const val = e.target.value;
                        const mapped = currentClassroom.classSubjects.find(
                          (cs: any) => cs.subject_id === val || cs.subject_name === val
                        );
                        if (mapped) {
                          setSlotForm((prev) => ({
                            ...prev,
                            subject_id: mapped.subject_id,
                            subject: mapped.subject_name,
                            teacher_id: mapped.teacher_id || prev.teacher_id,
                          }));
                        } else {
                          setSlotForm((prev) => ({ ...prev, subject_id: '', subject: val }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    >
                      <option value="">Select class subject...</option>
                      {currentClassroom.classSubjects.map((cs: any) => (
                        <option key={cs.id} value={cs.subject_id}>
                          {cs.subject_name} ({cs.subject_code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {Array.isArray(currentClassroom.subjects) && currentClassroom.subjects.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {currentClassroom.subjects.map((subName: string) => {
                          const active = String(slotForm.subject || '').toLowerCase() === String(subName).toLowerCase();
                          return (
                            <button
                              key={subName}
                              type="button"
                              onClick={() => {
                                const qualifiedFree = teachers.find(
                                  (t) =>
                                    !busyTeachersInEditingSlot.has(t.id) &&
                                    isTeacherQualifiedForModal(t, subName)
                                );
                                setSlotForm((prev) => ({
                                  ...prev,
                                  subject: subName,
                                  subject_id: '',
                                  teacher_id: qualifiedFree?.id || prev.teacher_id,
                                }));
                              }}
                              className={cn(
                                'px-2.5 py-1 rounded-xl border font-semibold cursor-pointer transition-colors',
                                active
                                  ? 'bg-[#185adb] text-white border-[#185adb]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-300'
                              )}
                            >
                              {subName}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <input
                      type="text"
                      required
                      list="tt-subjects-catalog"
                      value={slotForm.subject}
                      onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value, subject_id: '' })}
                      placeholder="e.g. Mathematics"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                    <datalist id="tt-subjects-catalog">
                      {subjectsCatalog.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">
                    Faculty Member *{' '}
                    <span className="font-normal text-[10px] text-slate-500">
                      {filteredModalTeachers.filtered ? '(Level-qualified for subject)' : '(All teachers)'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAllTeachers((prev) => !prev)}
                    className="text-[11px] font-semibold text-[#185adb] hover:underline cursor-pointer"
                  >
                    {showAllTeachers ? 'Only Qualified' : 'Show All'}
                  </button>
                </div>
                <select
                  required
                  value={slotForm.teacher_id}
                  onChange={(e) => setSlotForm({ ...slotForm, teacher_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                >
                  <option value="">Select teacher...</option>
                  {filteredModalTeachers.list.map((t) => {
                    const maxP = t.maxPeriodsPerWeek || 30;
                    const load = t.periodsPerWeek || 0;
                    const overload = load >= maxP ? ' ⚠ Cap' : '';
                    const busyIn = busyTeachersInEditingSlot.get(t.id);
                    return (
                      <option key={t.id} value={t.id} disabled={Boolean(busyIn)}>
                        {t.name} ({load}/{maxP}p{overload}){busyIn ? ` — Booked: ${busyIn}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                {editingCell.existing ? (
                  <button
                    type="button"
                    onClick={handleClearSlot}
                    disabled={busy === 'delete_slot'}
                    className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-bold"
                  >
                    Clear Slot
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditingCell(null)} className="px-4 py-2 rounded-xl text-slate-600">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy === 'save_slot'}
                    className="px-5 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold disabled:opacity-50"
                  >
                    {busy === 'save_slot' ? 'Checking...' : 'Save Slot'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <TimetablePreflightModal
        open={preflightOpen}
        onClose={() => setPreflightOpen(false)}
        preflight={preflight}
        loading={preflightLoading}
        onRefresh={() => refreshPreflight(false)}
        onGenerateDraft={handleGenerateDraft}
        generating={busy === 'generate'}
        onSelectFixHref={(href) => {
          if (href === '/institution/timetable') {
            setActiveTab('bells');
            return true;
          }
          return false;
        }}
      />
    </div>
  );
}
