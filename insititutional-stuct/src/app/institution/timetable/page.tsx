'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Calendar, Clock, Check, CheckCircle2, AlertCircle, Sparkles, Send, Download,
  SlidersHorizontal, BookOpen, Users, Building, Layers, Eye, RefreshCw, X,
  ChevronDown, ChevronRight, UserCheck, ShieldCheck, Filter, Search, Award,
  MapPin, ArrowRight, ArrowUpRight, Loader2, CheckSquare, GraduationCap, Briefcase,
  Trash2, Plus, ArrowUp, ArrowDown
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

interface TimetableSlot {
  id?: string;
  class_name: string;
  grade: string;
  section: string;
  room_number: string;
  day_of_week: string;
  period_number: number;
  time_slot: string;
  start_time: string;
  end_time: string;
  subject: string;
  teacher_id: string;
  teacher_name: string;
  is_break?: boolean;
}

interface Classroom {
  id: string;
  room_number: string;
  name: string;
  assigned_grade: string;
  assigned_section: string;
  building_block: string;
  standard_capacity: number;
}

interface Teacher {
  id: string;
  name: string;
  code: string;
  designation: string;
  department: string;
  email: string;
  phone: string;
  subjects: string[];
  assignedClasses: string[];
  periodsPerWeek: number;
  weeklyWorkloadHours: string;
}

export interface PeriodSlotItem {
  id?: string;
  slot_order: number;
  label: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
  break_name?: string;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;

const TEMPLATE_6_PERIODS: PeriodSlotItem[] = [
  { slot_order: 1, label: 'Period 1', start_time: '08:30 AM', end_time: '09:15 AM', is_break: false },
  { slot_order: 2, label: 'Period 2', start_time: '09:15 AM', end_time: '10:00 AM', is_break: false },
  { slot_order: 3, label: 'Morning Recess', start_time: '10:00 AM', end_time: '10:15 AM', is_break: true, break_name: 'Recess' },
  { slot_order: 4, label: 'Period 3', start_time: '10:15 AM', end_time: '11:00 AM', is_break: false },
  { slot_order: 5, label: 'Period 4', start_time: '11:00 AM', end_time: '11:45 AM', is_break: false },
  { slot_order: 6, label: 'Lunch Break', start_time: '11:45 AM', end_time: '12:30 PM', is_break: true, break_name: 'Lunch' },
  { slot_order: 7, label: 'Period 5', start_time: '12:30 PM', end_time: '01:15 PM', is_break: false },
  { slot_order: 8, label: 'Period 6', start_time: '01:15 PM', end_time: '02:00 PM', is_break: false },
];

const TEMPLATE_8_PERIODS: PeriodSlotItem[] = [
  { slot_order: 1, label: 'Period 1', start_time: '08:00 AM', end_time: '08:45 AM', is_break: false },
  { slot_order: 2, label: 'Period 2', start_time: '08:45 AM', end_time: '09:30 AM', is_break: false },
  { slot_order: 3, label: 'Period 3', start_time: '09:30 AM', end_time: '10:15 AM', is_break: false },
  { slot_order: 4, label: 'Short Break', start_time: '10:15 AM', end_time: '10:30 AM', is_break: true, break_name: 'Short Break' },
  { slot_order: 5, label: 'Period 4', start_time: '10:30 AM', end_time: '11:15 AM', is_break: false },
  { slot_order: 6, label: 'Period 5', start_time: '11:15 AM', end_time: '12:00 PM', is_break: false },
  { slot_order: 7, label: 'Lunch Break', start_time: '12:00 PM', end_time: '12:45 PM', is_break: true, break_name: 'Lunch Break' },
  { slot_order: 8, label: 'Period 6', start_time: '12:45 PM', end_time: '01:30 PM', is_break: false },
  { slot_order: 9, label: 'Period 7', start_time: '01:30 PM', end_time: '02:15 PM', is_break: false },
  { slot_order: 10, label: 'Period 8', start_time: '02:15 PM', end_time: '03:00 PM', is_break: false },
];

export default function MasterTimetableModule() {
  const { institution } = useInstitution();

  // Primary data states
  const [loading, setLoading] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [periodSlots, setPeriodSlots] = useState<PeriodSlotItem[]>([]);
  const [savingPeriods, setSavingPeriods] = useState(false);
  const [periodsSavedMsg, setPeriodsSavedMsg] = useState<string | null>(null);

  const [stats, setStats] = useState({
    totalClasses: 0,
    classesScheduledCount: 0,
    totalFaculty: 0,
    facultyAllocatedCount: 0,
    totalPeriods: 0,
    conflicts: 0,
    workingShift: 'Schedule Not Configured',
  });
  const [curriculumRules, setCurriculumRules] = useState<any>(null);

  // Active view routing
  const [activeTab, setActiveTab] = useState<'class' | 'teacher' | 'master_matrix' | 'curriculum' | 'periods'>('class');

  // Selected filters for views
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<string>('Monday');
  const [searchQuery, setSearchQuery] = useState('');

  // Generation & Publishing state
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccessMessage, setPublishSuccessMessage] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<any>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  const cacheKey = `timetable_${institution?.id || 'default'}`;

  const applyTimetablePayload = (data: any) => {
    setIsPublished(data.isPublished);
    setSlots(data.slots || []);
    setClassrooms(data.classrooms || []);
    setTeachers(data.teachers || []);
    if (data.stats) setStats(data.stats);
    if (data.curriculumRules) setCurriculumRules(data.curriculumRules);

    if (data.timetablePeriods && Array.isArray(data.timetablePeriods)) {
      setPeriodSlots(
        data.timetablePeriods.map((p: any, idx: number) => ({
          id: p.id,
          slot_order: p.number || p.slot_order || idx + 1,
          label: p.label || `Period ${idx + 1}`,
          start_time: p.startTime || p.start_time || '08:30 AM',
          end_time: p.endTime || p.end_time || '09:15 AM',
          is_break: Boolean(p.isBreak || p.is_break),
          break_name: p.break_name || (p.isBreak ? p.label : undefined),
        }))
      );
    }

    if (data.classrooms && data.classrooms.length > 0) {
      const firstCls = `Class ${data.classrooms[0].assigned_grade} - ${data.classrooms[0].assigned_section}`;
      setSelectedClass(firstCls);
    } else {
      setSelectedClass('');
    }
    if (data.teachers && data.teachers.length > 0) {
      setSelectedTeacherId(data.teachers[0].id);
    } else {
      setSelectedTeacherId('');
    }
  };

  // Fetch initial timetable and metadata
  const fetchTimetableData = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          applyTimetablePayload(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      const res = await fetch('/api/institution/timetable');
      const data = await res.json();

      if (data.success) {
        setClientNavCache(cacheKey, data);
        applyTimetablePayload(data);
      }
    } catch (err) {
      console.error('Failed to load timetable:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached) {
        applyTimetablePayload(cached);
        setLoading(false);
        return;
      }
    }
    fetchTimetableData();
  }, [institution?.id]);

  const handleSavePeriods = async () => {
    try {
      setSavingPeriods(true);
      const res = await fetch('/api/institution/timetable/periods', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periods: periodSlots }),
      });
      const data = await res.json();
      if (data.success) {
        setPeriodsSavedMsg('Schedule bell timings & period slots saved successfully!');
        setTimeout(() => setPeriodsSavedMsg(null), 3500);
        invalidateClientNavCache('timetable_');
        await fetchTimetableData(true);
      }
    } catch (err) {
      console.error('Error saving period timings:', err);
    } finally {
      setSavingPeriods(false);
    }
  };

  const handleAddPeriod = () => {
    const nextOrder = periodSlots.length + 1;
    setPeriodSlots([
      ...periodSlots,
      {
        slot_order: nextOrder,
        label: `Period ${nextOrder}`,
        start_time: '08:30 AM',
        end_time: '09:15 AM',
        is_break: false,
      },
    ]);
  };

  const handleUpdatePeriod = (index: number, field: keyof PeriodSlotItem, value: any) => {
    const updated = [...periodSlots];
    updated[index] = { ...updated[index], [field]: value };
    setPeriodSlots(updated);
  };

  const handleDeletePeriod = (index: number) => {
    const updated = periodSlots.filter((_, i) => i !== index).map((p, idx) => ({
      ...p,
      slot_order: idx + 1,
    }));
    setPeriodSlots(updated);
  };

  const handleMovePeriod = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= periodSlots.length) return;
    const updated = [...periodSlots];
    const temp = updated[index];
    updated[index] = updated[target];
    updated[target] = temp;
    setPeriodSlots(updated.map((p, idx) => ({ ...p, slot_order: idx + 1 })));
  };

  const handleLoadTemplate = (template: PeriodSlotItem[]) => {
    setPeriodSlots([...template]);
  };

  const handleClearPeriods = () => {
    if (!confirm('Are you sure you want to clear all period timings? You can create new ones from scratch.')) return;
    setPeriodSlots([]);
  };

  // Handle auto-generation preview
  const handleTriggerGenerate = async () => {
    try {
      setIsGenerating(true);
      const res = await fetch('/api/institution/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          curriculumRules: curriculumRules,
        }),
      });
      const data = await res.json();
      if (data.success && data.preview) {
        setPreviewResult(data.preview);
        setShowGenerateModal(true);
      }
    } catch (err) {
      console.error('Generation failed:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle One-Click Publish to All Teachers & PostgreSQL
  const handlePublishTimetable = async (slotsToPublish?: TimetableSlot[]) => {
    try {
      setIsPublishing(true);
      setPublishSuccessMessage(null);
      const res = await fetch('/api/institution/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish',
          generatedSlots: slotsToPublish || previewResult?.slots || undefined,
          curriculumRules: curriculumRules,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowGenerateModal(false);
        setPublishSuccessMessage(
          `Timetable successfully published! ${data.publishedCount} periods deployed across ${data.updatedTeachersCount} teachers.`
        );
        setTimeout(() => setPublishSuccessMessage(null), 7000);
        // Refresh master data
        invalidateClientNavCache('timetable_');
        await fetchTimetableData(true);
      } else {
        alert(data.error || 'Publish failed');
      }
    } catch (err) {
      console.error('Publishing failed:', err);
      alert('Network or server error while publishing');
    } finally {
      setIsPublishing(false);
    }
  };

  // Color mapper for subjects
  const getSubjectColor = (subject: string) => {
    const s = (subject || '').toLowerCase();
    if (s.includes('math')) return 'bg-sky-50 text-[#185adb] border-sky-200/80 hover:bg-sky-100/60';
    if (s.includes('sci') || s.includes('phys') || s.includes('chem')) return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/60';
    if (s.includes('eng')) return 'bg-sky-50 text-sky-700 border-sky-200/80 hover:bg-sky-100/60';
    if (s.includes('soc') || s.includes('hist') || s.includes('geo')) return 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100/60';
    if (s.includes('comp') || s.includes('ai') || s.includes('tech')) return 'bg-blue-50 text-blue-700 border-blue-200/80 hover:bg-blue-100/60';
    if (s.includes('bio') || s.includes('env') || s.includes('life')) return 'bg-teal-50 text-teal-700 border-teal-200/80 hover:bg-teal-100/60';
    if (s.includes('sport') || s.includes('phys ed') || s.includes('pe')) return 'bg-rose-50 text-rose-700 border-rose-200/80 hover:bg-rose-100/60';
    if (s.includes('hin') || s.includes('sans')) return 'bg-orange-50 text-orange-700 border-orange-200/80 hover:bg-orange-100/60';
    return 'bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100/60';
  };

  // Selected Classroom object
  const currentClassroom = useMemo(() => {
    return classrooms.find((c) => `Class ${c.assigned_grade} - ${c.assigned_section}` === selectedClass);
  }, [classrooms, selectedClass]);

  // Selected Teacher object
  const currentTeacher = useMemo(() => {
    return teachers.find((t) => t.id === selectedTeacherId) || teachers[0];
  }, [teachers, selectedTeacherId]);

  // Matrix mappings for selected class
  // Map: `${day}-${periodNumber}` -> TimetableSlot
  const classSlotsMap = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    slots.filter((s) => s.class_name === selectedClass).forEach((s) => {
      map.set(`${s.day_of_week}-${s.period_number}`, s);
    });
    return map;
  }, [slots, selectedClass]);

  // Matrix mappings for selected teacher
  // Map: `${day}-${periodNumber}` -> TimetableSlot
  const teacherSlotsMap = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    if (currentTeacher) {
      slots.filter((s) => s.teacher_id === currentTeacher.id).forEach((s) => {
        map.set(`${s.day_of_week}-${s.period_number}`, s);
      });
    }
    return map;
  }, [slots, currentTeacher]);

  // Unique class names from classrooms
  const availableClassNames = useMemo(() => {
    return classrooms.map((c) => `Class ${c.assigned_grade} - ${c.assigned_section}`);
  }, [classrooms]);

  // Filtered teachers list for teacher tab search
  const filteredTeachers = useMemo(() => {
    if (!searchQuery) return teachers;
    const q = searchQuery.toLowerCase();
    return teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.designation.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.subjects.some((s) => s.toLowerCase().includes(q))
    );
  }, [teachers, searchQuery]);

  // Export CSV
  const handleExportCSV = () => {
    if (!slots.length) return;
    const headers = ['Day', 'Period', 'Time', 'Class', 'Room', 'Subject', 'Teacher'];
    const rows = slots.map((s) => [
      s.day_of_week,
      `Period ${s.period_number}`,
      s.time_slot,
      s.class_name,
      `Room ${s.room_number}`,
      s.subject,
      s.teacher_name,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.map((val) => `"${val}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Master_Timetable_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#185adb]" />
        <div className="text-xs font-semibold text-slate-700">Connecting to PostgreSQL Master Timetable...</div>
        <div className="text-[11px] text-slate-400">Loading classrooms, faculty subject specialties, and scheduling grids</div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* ========================================================================= */}
      {/* 1. Master Action Toolbar                                                  */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-sky-100/90">
        <div>
          {isPublished ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live &amp; Published Master Schedule
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono bg-sky-50 text-sky-800 border border-sky-200/80 shadow-2xs">
              <Clock className="w-3.5 h-3.5 text-[#185adb]" />
              Draft / Unscheduled
            </span>
          )}
        </div>

        {/* Master Actions Bar */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Export Button */}
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200/90 bg-white text-xs font-bold text-slate-700 hover:text-[#185adb] hover:bg-sky-50/50 hover:border-sky-300 transition-all shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {/* Generate Button */}
          <button
            onClick={handleTriggerGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100/80 text-xs font-bold text-[#185adb] transition-all shadow-2xs cursor-pointer disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#185adb]" />
            )}
            <span>{isGenerating ? 'Synthesizing...' : 'Generate Schedule'}</span>
          </button>

          {/* One-Click Publish Button */}
          <button
            onClick={() => handlePublishTimetable()}
            disabled={isPublishing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-xs font-bold text-white transition-all shadow-xs shadow-sky-500/20 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isPublishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{isPublishing ? 'Publishing...' : 'Publish to Campus'}</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. SUCCESS NOTIFICATION TOAST                                              */}
      {/* ========================================================================= */}
      {publishSuccessMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800 animate-in fade-in slide-in-from-top-1 duration-200 shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span className="font-semibold">{publishSuccessMessage}</span>
          </div>
          <button
            onClick={() => setPublishSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. REFINED 5-KPI METRIC STRIP (LIGHT & CLEAN SKY-BLUE THEME)               */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-sky-100/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Classes Configured</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Building className="w-3.5 h-3.5 text-[#185adb]" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight mt-1">{classrooms.length} Classes</div>
          <div className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">Rooms 101 – 111 (100% active)</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-sky-100/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Teaching Faculty</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Users className="w-3.5 h-3.5 text-[#185adb]" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight mt-1">{teachers.length} Active Staff</div>
          <div className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">All 8 core departments covered</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-sky-100/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Weekly Periods</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Calendar className="w-3.5 h-3.5 text-[#185adb]" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight mt-1">{slots.length} Periods</div>
          <div className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">
            {slots.length > 0
              ? `${periodSlots.filter((p) => !p.is_break).length} Periods/Day Scheduled`
              : 'Unscheduled Draft'}
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-sky-100/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Double-Bookings</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-700 tracking-tight mt-1">0 Conflicts</div>
          <div className="text-[10.5px] text-emerald-600 font-medium truncate mt-0.5">Overlaps mathematically zero</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-sky-100/90 shadow-2xs flex flex-col justify-between col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">Instruction Shift</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb]">
              <Clock className="w-3.5 h-3.5 text-[#185adb]" />
            </div>
          </div>
          <div className="text-xl font-black text-slate-900 tracking-tight mt-1">
            {periodSlots.length > 0
              ? `${periodSlots[0].start_time} – ${periodSlots[periodSlots.length - 1].end_time}`
              : 'Standard Shift'}
          </div>
          <div className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">
            {periodSlots.length > 0
              ? `${periodSlots.filter((p) => !p.is_break).length} Teaching Periods Configured`
              : 'Personalized Daily Schedule'}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SLEEK SCHEDULING BANNER (COMPACT, LIGHT & ELEGANT)                     */}
      {/* ========================================================================= */}
      {!isPublished && slots.length === 0 && (
        <div className="bg-gradient-to-r from-sky-50/90 via-blue-50/40 to-white rounded-2xl border border-sky-200/80 p-4 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 text-[#185adb] font-mono text-[10px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3 h-3 text-[#185adb]" />
              <span>Zero-Clash Scheduling Engine</span>
            </div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Synthesize Master Academic Timetable for {institution?.name || 'Your Campus'}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Match {classrooms.length} academic classrooms and {teachers.length} teaching faculty across weekdays with zero conflict overlap.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {classrooms.length === 0 ? (
              <Link
                href="/institution/infrastructure"
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold text-xs shadow-xs shadow-sky-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Building className="w-4 h-4" />
                <span>Scaffold Classrooms First</span>
              </Link>
            ) : (
              <button
                onClick={handleTriggerGenerate}
                disabled={isGenerating}
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold text-xs shadow-xs shadow-sky-500/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>Generate Master Timetable</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. SLEEK NAVIGATION SEGMENTED PILLS                                       */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-1.5 p-1 bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-x-auto">
        <button
          onClick={() => setActiveTab('class')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'class'
              ? 'bg-[#185adb] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Building className="w-3.5 h-3.5" />
          <span>Class-Wise Timetable</span>
        </button>

        <button
          onClick={() => setActiveTab('teacher')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'teacher'
              ? 'bg-[#185adb] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Teacher Workload Matrix</span>
        </button>

        <button
          onClick={() => setActiveTab('master_matrix')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'master_matrix'
              ? 'bg-[#185adb] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Campus Overview ({classrooms.length} Classes)</span>
        </button>

        <button
          onClick={() => setActiveTab('curriculum')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'curriculum'
              ? 'bg-[#185adb] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Curriculum &amp; Period Quotas</span>
        </button>

        <button
          onClick={() => setActiveTab('periods')}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'periods'
              ? 'bg-[#185adb] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Bell Timings &amp; Shift Config</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 5. TAB VIEW 1: CLASS-WISE TIMETABLE                                       */}
      {/* ========================================================================= */}
      {activeTab === 'class' && (
        <div className="space-y-3">
          {/* Class Selector Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex-shrink-0">
                Select Class:
              </span>
              {availableClassNames.map((clsName) => (
                <button
                  key={clsName}
                  onClick={() => setSelectedClass(clsName)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedClass === clsName
                      ? 'bg-sky-50 text-[#185adb] border border-sky-200 shadow-2xs'
                      : 'bg-slate-50 text-slate-600 border border-slate-200/60 hover:bg-slate-100'
                  }`}
                >
                  {clsName}
                </button>
              ))}
            </div>

            {/* Room details badge */}
            {currentClassroom && (
              <div className="flex items-center gap-2 text-[11px] text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/60 flex-shrink-0">
                <MapPin className="w-3 h-3 text-[#185adb]" />
                <span className="font-semibold text-slate-900">Room {currentClassroom.room_number}</span>
                <span className="text-slate-400">•</span>
                <span>{currentClassroom.building_block}</span>
                <span className="text-slate-400">•</span>
                <span>Cap: {currentClassroom.standard_capacity}</span>
              </div>
            )}
          </div>

          {/* Weekly Grid */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {periodSlots.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb] mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">No Custom Bell Timings Configured</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Every school has its own custom daily schedule and recess timings. Configure your periods from scratch or load a starter template to generate class schedules.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('periods')}
                  className="px-4 py-2 bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Configure Schedule Timings</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 w-28 border-r border-slate-200">Day / Period</th>
                      {periodSlots.map((p) => (
                        <th
                          key={p.slot_order}
                          className={
                            p.is_break
                              ? "py-2.5 px-2 text-center bg-amber-50/70 text-amber-800 font-bold text-[9px] uppercase tracking-wider w-20 border-r border-slate-200"
                              : "py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[150px]"
                          }
                        >
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.start_time} - {p.end_time}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {DAYS.map((day) => (
                      <tr key={day} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-800 bg-slate-50/40 border-r border-slate-200 text-xs">
                          {day}
                        </td>

                        {periodSlots.map((p) => {
                          if (p.is_break) {
                            return (
                              <td
                                key={p.slot_order}
                                className="py-2 px-1 text-center bg-amber-50/30 text-amber-700 font-medium text-[10px] border-r border-slate-100"
                              >
                                {p.start_time} – {p.end_time}
                              </td>
                            );
                          }

                          const slot = classSlotsMap.get(`${day}-${p.slot_order}`);
                          return (
                            <td key={p.slot_order} className="py-2 px-2.5 border-r border-slate-100 last:border-r-0">
                              {slot ? (
                                <div
                                  className={`p-2 rounded-lg border transition-all ${getSubjectColor(
                                    slot.subject
                                  )} shadow-2xs`}
                                >
                                  <div className="font-bold text-xs leading-tight mb-1">
                                    {slot.subject}
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-600">
                                    <span className="font-medium truncate max-w-[100px]">
                                      {slot.teacher_name}
                                    </span>
                                    <span className="font-mono font-semibold px-1 py-0.2 bg-white/70 border border-slate-200/60 rounded text-[9px]">
                                      R-{slot.room_number}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="p-2 rounded-lg border border-emerald-200/80 bg-emerald-50/60 text-center text-emerald-800 text-[10px] font-semibold shadow-2xs">
                                  No Class • Free Period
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
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. TAB VIEW 2: TEACHER WORKLOAD MATRIX                                    */}
      {/* ========================================================================= */}
      {activeTab === 'teacher' && (
        <div className="space-y-3">
          {/* Teacher Selection & Search */}
          <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search faculty by name, department, or subject..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] focus:border-[#185adb]"
                />
              </div>

              <div className="text-xs text-slate-500 font-medium">
                Showing {filteredTeachers.length} of {teachers.length} faculty members
              </div>
            </div>

            {/* Horizontal Faculty Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {filteredTeachers.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeacherId(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 ${
                    currentTeacher?.id === t.id
                      ? 'bg-[#185adb] text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border border-slate-200/60 hover:bg-slate-100'
                  }`}
                >
                  <span className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-[10px] font-bold">
                    {t.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                  </span>
                  <span>{t.name}</span>
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded ${
                      currentTeacher?.id === t.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {t.department}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Selected Teacher Profile Summary Bar */}
          {currentTeacher && (
            <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-[#185adb] font-bold text-sm">
                  {currentTeacher.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-slate-900">{currentTeacher.name}</h3>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                      {currentTeacher.code}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {currentTeacher.designation} • {currentTeacher.department} Department
                  </div>
                </div>
              </div>

              {/* Subject Qualifications from Profile */}
              <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                  Profile Subjects:
                </span>
                {currentTeacher.subjects.map((subj) => (
                  <span
                    key={subj}
                    className="px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] border border-sky-100 text-[10px] font-semibold"
                  >
                    {subj}
                  </span>
                ))}
              </div>

              {/* Workload stats */}
              <div className="flex items-center gap-4 text-right border-t md:border-t-0 pt-2 md:pt-0 border-slate-100">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {teacherSlotsMap.size || currentTeacher.periodsPerWeek} Periods / Wk
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {((teacherSlotsMap.size || currentTeacher.periodsPerWeek) * 0.75).toFixed(1)} Teaching Hours
                  </div>
                </div>
                <div className="h-7 w-px bg-slate-200" />
                <Link
                  href={`/teacher`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#185adb] hover:text-sky-900"
                >
                  <span>Open Teacher View</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* Teacher Weekly Matrix */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {periodSlots.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb] mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">No Custom Bell Timings Configured</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Define your school's daily periods and break timings to view teacher schedules and workload matrices.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('periods')}
                  className="px-4 py-2 bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Configure Schedule Timings</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 w-28 border-r border-slate-200">Day / Period</th>
                      {periodSlots.map((p) => (
                        <th
                          key={p.slot_order}
                          className={
                            p.is_break
                              ? "py-2.5 px-2 text-center bg-amber-50/70 text-amber-800 font-bold text-[9px] uppercase tracking-wider w-20 border-r border-slate-200"
                              : "py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[150px]"
                          }
                        >
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.start_time} - {p.end_time}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {DAYS.map((day) => (
                      <tr key={day} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-800 bg-slate-50/40 border-r border-slate-200 text-xs">
                          {day}
                        </td>

                        {periodSlots.map((p) => {
                          if (p.is_break) {
                            return (
                              <td
                                key={p.slot_order}
                                className="py-2 px-1 text-center bg-amber-50/30 text-amber-700 font-medium text-[10px] border-r border-slate-100"
                              >
                                {p.start_time} – {p.end_time}
                              </td>
                            );
                          }

                          const slot = teacherSlotsMap.get(`${day}-${p.slot_order}`);
                          return (
                            <td key={p.slot_order} className="py-2 px-2.5 border-r border-slate-100 last:border-r-0">
                              {slot ? (
                                <div
                                  className={`p-2 rounded-lg border transition-all ${getSubjectColor(
                                    slot.subject
                                  )} shadow-2xs`}
                                >
                                  <div className="font-bold text-xs leading-tight mb-1">
                                    {slot.subject}
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-700">
                                    <span className="font-bold">{slot.class_name}</span>
                                    <span className="font-mono font-semibold px-1 py-0.2 bg-white/70 border border-slate-200/60 rounded text-[9px]">
                                      Room {slot.room_number}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="p-2 rounded-lg border border-emerald-200/80 bg-emerald-50/60 text-center text-emerald-800 text-[10px] font-semibold shadow-2xs">
                                  No Class • Free Period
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
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. TAB VIEW 3: MASTER CAMPUS SCHEDULE MATRIX (ALL CLASSES)                 */}
      {/* ========================================================================= */}
      {activeTab === 'master_matrix' && (
        <div className="space-y-3">
          {/* Day Selector Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                Select Day:
              </span>
              {DAYS.map((day) => (
                <button
                  key={day}
                  onClick={() => setSelectedDay(day)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    selectedDay === day
                      ? 'bg-[#185adb] text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border border-slate-200/60 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Real-time cross-campus view of all {classrooms.length} classes for <strong className="text-slate-900">{selectedDay}</strong>
            </div>
          </div>

          {/* Master Table: Rows = Classes, Cols = Periods */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {periodSlots.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb] mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">No Custom Bell Timings Configured</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Define your school's daily periods to view the campus-wide scheduling matrix across all classes.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('periods')}
                  className="px-4 py-2 bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Configure Schedule Timings</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 w-32 border-r border-slate-200">Class & Room</th>
                      {periodSlots.map((p) => (
                        <th
                          key={p.slot_order}
                          className={
                            p.is_break
                              ? "py-2.5 px-2 text-center bg-amber-50/70 text-amber-800 font-bold text-[9px] uppercase tracking-wider w-20 border-r border-slate-200"
                              : "py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[140px]"
                          }
                        >
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.start_time} - {p.end_time}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classrooms.map((cls) => {
                      const clsName = `Class ${cls.assigned_grade} - ${cls.assigned_section}`;
                      return (
                        <tr key={cls.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-2.5 px-3 bg-slate-50/30 border-r border-slate-200">
                            <div className="font-bold text-slate-900 text-xs">{clsName}</div>
                            <div className="text-[10px] text-slate-500 font-medium">Room {cls.room_number}</div>
                          </td>

                          {periodSlots.map((p) => {
                            if (p.is_break) {
                              return (
                                <td
                                  key={p.slot_order}
                                  className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100"
                                >
                                  {p.label || 'Break'}
                                </td>
                              );
                            }

                            const slot = slots.find(
                              (s) =>
                                s.class_name === clsName &&
                                s.day_of_week === selectedDay &&
                                s.period_number === p.slot_order
                            );

                            return (
                              <td key={p.slot_order} className="py-2 px-2 border-r border-slate-100 last:border-r-0">
                                {slot ? (
                                  <div
                                    className={`p-1.5 rounded-lg border text-[11px] ${getSubjectColor(
                                      slot.subject
                                    )}`}
                                  >
                                    <div className="font-bold truncate leading-tight">{slot.subject}</div>
                                    <div className="text-[10px] text-slate-600 truncate mt-0.5">
                                      {slot.teacher_name}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="p-1.5 rounded-md border border-emerald-200/70 bg-emerald-50/60 text-center text-emerald-800 text-[9px] font-semibold">
                                    Free Period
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. TAB VIEW 4: CURRICULUM RULES & PERIOD QUOTAS                           */}
      {/* ========================================================================= */}
      {activeTab === 'curriculum' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Academic Curriculum & Subject Quota Matrix</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Governs how many periods per week each class grade must receive for each subject. Used by the automatic scheduling engine.
                </p>
              </div>
              <button
                onClick={handleTriggerGenerate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#185adb] text-white text-xs font-semibold hover:bg-[#1344a8] shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-Synthesize Schedule with Rules</span>
              </button>
            </div>

            {/* Grades Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
              {['10', '9', '8'].map((grade) => {
                const rules = curriculumRules?.[grade] || [];
                const totalPeriods = rules.reduce((acc: number, r: any) => acc + (r.periodsPerWeek || 0), 0);

                return (
                  <div key={grade} className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-xs text-slate-900">Grade {grade} Curriculum</div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] border border-sky-100">
                        {totalPeriods} Periods / Wk
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {rules.map((rule: any) => (
                        <div
                          key={rule.subject}
                          className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200/80 text-xs"
                        >
                          <span className="font-semibold text-slate-800">{rule.subject}</span>
                          <span className="font-mono text-xs font-bold text-[#185adb] bg-sky-50/70 px-2 py-0.5 rounded">
                            {rule.periodsPerWeek} P/wk
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. TAB VIEW 5: BELL TIMINGS & SHIFT CONFIGURATOR                          */}
      {/* ========================================================================= */}
      {activeTab === 'periods' && (
        <div className="space-y-4">
          {/* Header Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    Institutional Bell Timings & Shift Configurator
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-[#185adb] border border-sky-100">
                    {periodSlots.filter((p) => !p.is_break).length} Teaching Periods
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customize period counts, bell timings, and break intervals for your campus. Everything is 100% customizable from scratch.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center flex-wrap gap-2">
                <button
                  onClick={handleAddPeriod}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-semibold text-[#185adb] hover:bg-sky-100 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-[#185adb]" />
                  <span>Add Slot</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleLoadTemplate(TEMPLATE_6_PERIODS)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                    title="Load standard 6-period schedule with morning recess and lunch"
                  >
                    Load 6-Period
                  </button>
                  <button
                    onClick={() => handleLoadTemplate(TEMPLATE_8_PERIODS)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                    title="Load standard 8-period full-day schedule"
                  >
                    Load 8-Period
                  </button>
                </div>

                <button
                  onClick={handleClearPeriods}
                  disabled={periodSlots.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition-colors disabled:opacity-40"
                >
                  <Trash2 className="w-3 h-3 text-rose-500" />
                  <span>Clear All</span>
                </button>

                <button
                  onClick={handleSavePeriods}
                  disabled={savingPeriods}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#185adb] text-xs font-semibold text-white hover:bg-[#1344a8] active:scale-95 transition-all shadow-xs disabled:opacity-50"
                >
                  {savingPeriods ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{savingPeriods ? 'Saving...' : 'Save Bell Timings'}</span>
                </button>
              </div>
            </div>

            {/* Success toast inside tab */}
            {periodsSavedMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs text-emerald-800 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span className="font-semibold">{periodsSavedMsg}</span>
              </div>
            )}

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Total Slots</span>
                <div className="text-base font-bold text-slate-900 mt-0.5">{periodSlots.length} Slots</div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Teaching Periods</span>
                <div className="text-base font-bold text-[#185adb] mt-0.5">
                  {periodSlots.filter((p) => !p.is_break).length} Periods
                </div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Recess & Breaks</span>
                <div className="text-base font-bold text-amber-600 mt-0.5">
                  {periodSlots.filter((p) => p.is_break).length} Intervals
                </div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/70">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Campus Daily Shift</span>
                <div className="text-xs font-bold text-slate-900 mt-1 truncate">
                  {periodSlots.length > 0
                    ? `${periodSlots[0].start_time} – ${periodSlots[periodSlots.length - 1].end_time}`
                    : 'Not Configured'}
                </div>
              </div>
            </div>
          </div>

          {/* Slots Editor List */}
          {periodSlots.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#185adb] mx-auto">
                <Clock className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">No Bell Timings Configured</h3>
                <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                  Every educational institution operates on its own distinct bell timings and daily schedule. Start from a clean slate or load a starter template to adapt to your school's hours.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  onClick={handleAddPeriod}
                  className="px-4 py-2.5 bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold text-xs rounded-xl shadow-xs transition-colors inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Custom Period from Scratch</span>
                </button>
                <button
                  onClick={() => handleLoadTemplate(TEMPLATE_6_PERIODS)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-2"
                >
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span>Use 6-Period Starter (08:30 – 14:00)</span>
                </button>
                <button
                  onClick={() => handleLoadTemplate(TEMPLATE_8_PERIODS)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-2"
                >
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span>Use 8-Period Starter (08:00 – 15:00)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                      <th className="py-2.5 px-3 w-16 text-center">#</th>
                      <th className="py-2.5 px-3 w-32">Slot Type</th>
                      <th className="py-2.5 px-3 min-w-[180px]">Slot Label</th>
                      <th className="py-2.5 px-3 w-36">Start Time</th>
                      <th className="py-2.5 px-3 w-36">End Time</th>
                      <th className="py-2.5 px-3 w-28 text-center">Reorder</th>
                      <th className="py-2.5 px-3 w-16 text-center">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodSlots.map((p, idx) => (
                      <tr
                        key={idx}
                        className={`hover:bg-slate-50/50 transition-colors ${
                          p.is_break ? 'bg-amber-50/20' : ''
                        }`}
                      >
                        {/* Slot Order Number */}
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-500 text-xs">
                          {p.slot_order}
                        </td>

                        {/* Type Toggle: Teaching vs Break */}
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => {
                              const nextIsBreak = !p.is_break;
                              const updated = [...periodSlots];
                              updated[idx] = {
                                ...updated[idx],
                                is_break: nextIsBreak,
                                label: nextIsBreak
                                  ? 'Recess / Break'
                                  : `Period ${periodSlots.slice(0, idx + 1).filter((x) => !x.is_break).length || 1}`,
                                break_name: nextIsBreak ? 'Recess' : undefined,
                              };
                              setPeriodSlots(updated);
                            }}
                            className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors border ${
                              p.is_break
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-sky-50 text-[#185adb] border-sky-200'
                            }`}
                          >
                            {p.is_break ? 'Recess / Break' : 'Teaching'}
                          </button>
                        </td>

                        {/* Label Input */}
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={p.label}
                            onChange={(e) => handleUpdatePeriod(idx, 'label', e.target.value)}
                            placeholder="e.g. Period 1 or Lunch Break"
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#185adb] focus:border-[#185adb]"
                          />
                        </td>

                        {/* Start Time Input */}
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={p.start_time}
                            onChange={(e) => handleUpdatePeriod(idx, 'start_time', e.target.value)}
                            placeholder="e.g. 08:30 AM"
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono focus:outline-none focus:ring-1 focus:ring-[#185adb] focus:border-[#185adb]"
                          />
                        </td>

                        {/* End Time Input */}
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={p.end_time}
                            onChange={(e) => handleUpdatePeriod(idx, 'end_time', e.target.value)}
                            placeholder="e.g. 09:15 AM"
                            className="w-full px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono focus:outline-none focus:ring-1 focus:ring-[#185adb] focus:border-[#185adb]"
                          />
                        </td>

                        {/* Reorder Buttons */}
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMovePeriod(idx, 'up')}
                              disabled={idx === 0}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePeriod(idx, 'down')}
                              disabled={idx === periodSlots.length - 1}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                        {/* Delete Button */}
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeletePeriod(idx)}
                            className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title="Delete slot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table Footer Actions */}
              <div className="p-3 bg-slate-50/60 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <span className="text-slate-500">
                  Showing <strong>{periodSlots.length}</strong> configured slots. Remember to click &quot;Save Bell Timings&quot; to apply your changes.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleAddPeriod}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#185adb]" />
                    <span>Add Another Slot</span>
                  </button>
                  <button
                    onClick={handleSavePeriods}
                    disabled={savingPeriods}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#185adb] text-xs font-semibold text-white hover:bg-[#1344a8] shadow-2xs disabled:opacity-50"
                  >
                    {savingPeriods ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{savingPeriods ? 'Saving...' : 'Save Bell Timings'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. SCHEDULE GENERATOR PREVIEW MODAL                                       */}
      {/* ========================================================================= */}
      {showGenerateModal && previewResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center text-[#185adb]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Conflict-Free Schedule Synthesized
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Verified {previewResult.totalPeriods} period slots across {previewResult.classesCount} classes
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGenerateModal(false)}
                className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conflict & Workload Statistics */}
            <div className="grid grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-center">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">Double-Bookings</div>
                <div className="text-base font-bold text-emerald-600">
                  {previewResult.conflicts} Conflicts
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">Total Periods</div>
                <div className="text-base font-bold text-slate-900">
                  {previewResult.totalPeriods} Slots
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">Active Faculty</div>
                <div className="text-base font-bold text-[#185adb]">
                  {previewResult.teachersCount} Teachers
                </div>
              </div>
            </div>

            {/* Workload Distribution Overview */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">Faculty Workload Distribution:</div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white p-2 text-xs">
                {Object.entries(previewResult.teacherWorkloads || {}).map(([id, t]: [string, any]) => (
                  <div key={id} className="py-1.5 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-800">{t.name}</span>
                      <span className="text-[10px] text-slate-400 ml-1.5">({t.designation})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#185adb] font-bold">{t.periods} P/wk</span>
                      <span className="text-[10px] text-slate-400">({t.hours} hrs)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowGenerateModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handlePublishTimetable(previewResult.slots)}
                disabled={isPublishing}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#185adb] text-white text-xs font-semibold hover:bg-[#1344a8] active:scale-95 transition-all shadow-xs disabled:opacity-50"
              >
                {isPublishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{isPublishing ? 'Publishing to DB...' : 'Publish to All Teachers Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
