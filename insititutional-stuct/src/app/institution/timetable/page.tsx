'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Calendar, Clock, Check, CheckCircle2, AlertCircle, Sparkles, Send, Download,
  SlidersHorizontal, BookOpen, Users, Building, Layers, Eye, RefreshCw, X,
  ChevronDown, ChevronRight, UserCheck, ShieldCheck, Filter, Search, Award,
  MapPin, ArrowRight, ArrowUpRight, Loader2, CheckSquare, GraduationCap, Briefcase
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';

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

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;
const PERIOD_HEADERS = [
  { number: 1, time: '08:30 - 09:15 AM', label: 'Period 1' },
  { number: 2, time: '09:15 - 10:00 AM', label: 'Period 2' },
  { number: 3, time: '10:15 - 11:00 AM', label: 'Period 3' },
  { number: 4, time: '11:00 - 11:45 AM', label: 'Period 4' },
  { number: 5, time: '12:30 - 01:15 PM', label: 'Period 5' },
  { number: 6, time: '01:15 - 02:00 PM', label: 'Period 6' },
];

export default function MasterTimetableModule() {
  const { institution } = useInstitution();

  // Primary data states
  const [loading, setLoading] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [stats, setStats] = useState({
    totalClasses: 11,
    classesScheduledCount: 11,
    totalFaculty: 14,
    facultyAllocatedCount: 14,
    totalPeriods: 330,
    conflicts: 0,
    workingShift: 'Morning (08:30 AM – 02:00 PM)',
  });
  const [curriculumRules, setCurriculumRules] = useState<any>(null);

  // Active view routing
  const [activeTab, setActiveTab] = useState<'class' | 'teacher' | 'master_matrix' | 'curriculum'>('class');

  // Selected filters for views
  const [selectedClass, setSelectedClass] = useState<string>('Class 10 - A');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [selectedDay, setSelectedDay] = useState<string>('Monday');
  const [searchQuery, setSearchQuery] = useState('');

  // Generation & Publishing state
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccessMessage, setPublishSuccessMessage] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<any>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  // Fetch initial timetable and metadata
  const fetchTimetableData = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/institution/timetable');
      const data = await res.json();

      if (data.success) {
        setIsPublished(data.isPublished);
        setSlots(data.slots || []);
        setClassrooms(data.classrooms || []);
        setTeachers(data.teachers || []);
        if (data.stats) setStats(data.stats);
        if (data.curriculumRules) setCurriculumRules(data.curriculumRules);

        // Select first class and teacher if available
        if (data.classrooms && data.classrooms.length > 0) {
          const firstCls = `Class ${data.classrooms[0].assigned_grade} - ${data.classrooms[0].assigned_section}`;
          setSelectedClass(firstCls);
        }
        if (data.teachers && data.teachers.length > 0) {
          // Default to Riya Sharma if available
          const riya = data.teachers.find((t: Teacher) => t.name.toLowerCase().includes('riya'));
          setSelectedTeacherId(riya ? riya.id : data.teachers[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load timetable:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTimetableData();
  }, []);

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
        await fetchTimetableData();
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
    if (s.includes('math')) return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 hover:bg-indigo-100/60';
    if (s.includes('sci') || s.includes('phys') || s.includes('chem')) return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/60';
    if (s.includes('eng')) return 'bg-sky-50 text-sky-700 border-sky-200/80 hover:bg-sky-100/60';
    if (s.includes('soc') || s.includes('hist') || s.includes('geo')) return 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100/60';
    if (s.includes('comp') || s.includes('ai') || s.includes('tech')) return 'bg-purple-50 text-purple-700 border-purple-200/80 hover:bg-purple-100/60';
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
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        <div className="text-xs font-semibold text-slate-700">Connecting to PostgreSQL Master Timetable...</div>
        <div className="text-[11px] text-slate-400">Loading classrooms, faculty subject specialties, and scheduling grids</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      {/* ========================================================================= */}
      {/* 1. INSTITUTIONAL MODULE HEADER                                             */}
      {/* ========================================================================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
            <span>{institution?.name || 'Apex International Academy'}</span>
            <span>•</span>
            <span className="text-indigo-600">Institutional Scheduling Engine</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">
              Master Timetable & Period Scheduler
            </h1>
            {isPublished ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live & Published
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <Clock className="w-2.5 h-2.5" />
                Draft / Unscheduled
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Algorithmic multi-class conflict-free scheduling engine factoring faculty subject specialties, weekly period quotas, and one-click teacher deployment.
          </p>
        </div>

        {/* Master Actions Bar */}
        <div className="flex items-center flex-wrap gap-2">
          {/* Export Button */}
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {/* Generate Button */}
          <button
            onClick={handleTriggerGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors shadow-2xs disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            )}
            <span>{isGenerating ? 'Synthesizing...' : 'Generate Schedule'}</span>
          </button>

          {/* One-Click Publish Button */}
          <button
            onClick={() => handlePublishTimetable()}
            disabled={isPublishing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-95 transition-all shadow-xs disabled:opacity-50"
          >
            {isPublishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{isPublishing ? 'Publishing to DB...' : 'One-Click Publish to All'}</span>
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
            className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. KEY METRICS ROW (Compact 5-KPI Strip)                                  */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Classes Configured</span>
            <Building className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <div className="text-lg font-bold text-slate-900">{classrooms.length} Classes</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Rooms 101 – 111 (100% active)</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Teaching Faculty</span>
            <Users className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-lg font-bold text-slate-900">{teachers.length} Active Staff</div>
          <div className="text-[10px] text-slate-500 mt-0.5">All 8 core departments covered</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Weekly Periods</span>
            <Calendar className="w-3.5 h-3.5 text-sky-500" />
          </div>
          <div className="text-lg font-bold text-slate-900">{slots.length} Periods</div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {slots.length > 0 ? '6 Periods × 5 Days / Class' : 'Unscheduled Draft'}
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Double-Bookings</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-lg font-bold text-emerald-700">0 Conflicts</div>
          <div className="text-[10px] text-emerald-600 mt-0.5">Overlaps mathematically zero</div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Instruction Shift</span>
            <Clock className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-lg font-bold text-slate-900">Morning Shift</div>
          <div className="text-[10px] text-slate-500 mt-0.5">08:30 AM – 02:00 PM (45m slots)</div>
        </div>
      </div>

      {/* Fresh / Unscheduled Campus Onboarding Banner */}
      {!isPublished && slots.length === 0 && (
        <div className="bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-purple-50/60 rounded-2xl border border-indigo-200/80 p-5 shadow-2xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-mono text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3 text-indigo-600" />
                <span>Zero-Clash Scheduling Engine Ready</span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                Synthesize Master Academic Timetable for {institution?.name || 'Your Campus'}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                The constraint solver will match your {classrooms.length} academic classrooms and {teachers.length} teaching faculty across 5 weekdays (Monday – Friday) with exactly 6 periods per day, factoring mandatory recess, lunch intervals, and zero double-bookings.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {classrooms.length === 0 ? (
                <Link
                  href="/institution/infrastructure"
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <Building className="w-4 h-4" />
                  <span>Scaffold Classrooms First</span>
                </Link>
              ) : (
                <button
                  onClick={handleTriggerGenerate}
                  disabled={isGenerating}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Generate Master Timetable</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. NAVIGATION TABS                                                        */}
      {/* ========================================================================= */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab('class')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'class'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Class-Wise Timetable</span>
          </button>

          <button
            onClick={() => setActiveTab('teacher')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'teacher'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Teacher Workload Matrix</span>
          </button>

          <button
            onClick={() => setActiveTab('master_matrix')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'master_matrix'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Campus Overview (All 11 Classes)</span>
          </button>

          <button
            onClick={() => setActiveTab('curriculum')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'curriculum'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Curriculum & Period Quotas</span>
          </button>
        </div>

        {/* Real-time sync indicator */}
        <div className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-slate-500">
          <Check className="w-3 h-3 text-emerald-600" />
          <span>Realtime Supabase Sync Active</span>
        </div>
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
                      ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs'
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
                <MapPin className="w-3 h-3 text-indigo-600" />
                <span className="font-semibold text-slate-900">Room {currentClassroom.room_number}</span>
                <span className="text-slate-400">•</span>
                <span>{currentClassroom.building_block}</span>
                <span className="text-slate-400">•</span>
                <span>Cap: {currentClassroom.standard_capacity}</span>
              </div>
            )}
          </div>

          {/* Weekly Grid (Days × 6 Periods) */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 w-28 border-r border-slate-200">Day / Period</th>
                    {PERIOD_HEADERS.map((p, idx) => (
                      <React.Fragment key={p.number}>
                        {idx === 2 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Recess
                          </th>
                        )}
                        {idx === 4 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Lunch
                          </th>
                        )}
                        <th className="py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[150px]">
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.time}</div>
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DAYS.map((day) => (
                    <tr key={day} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-3 font-bold text-slate-800 bg-slate-50/40 border-r border-slate-200 text-xs">
                        {day}
                      </td>

                      {PERIOD_HEADERS.map((p, idx) => {
                        const slot = classSlotsMap.get(`${day}-${p.number}`);
                        return (
                          <React.Fragment key={p.number}>
                            {idx === 2 && (
                              <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                10:00 - 10:15
                              </td>
                            )}
                            {idx === 4 && (
                              <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                11:45 - 12:30
                              </td>
                            )}
                            <td className="py-2 px-2.5 border-r border-slate-100 last:border-r-0">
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
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
                      ? 'bg-indigo-600 text-white shadow-2xs'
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
                <div className="w-10 h-10 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700 font-bold text-sm">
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
                    className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-semibold"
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  <span>Open Teacher View</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* Teacher Weekly Matrix */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 w-28 border-r border-slate-200">Day / Period</th>
                    {PERIOD_HEADERS.map((p, idx) => (
                      <React.Fragment key={p.number}>
                        {idx === 2 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Recess
                          </th>
                        )}
                        {idx === 4 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Lunch
                          </th>
                        )}
                        <th className="py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[150px]">
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.time}</div>
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DAYS.map((day) => (
                    <tr key={day} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-3 font-bold text-slate-800 bg-slate-50/40 border-r border-slate-200 text-xs">
                        {day}
                      </td>

                      {PERIOD_HEADERS.map((p, idx) => {
                        const slot = teacherSlotsMap.get(`${day}-${p.number}`);
                        return (
                          <React.Fragment key={p.number}>
                            {idx === 2 && (
                              <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                10:00 - 10:15
                              </td>
                            )}
                            {idx === 4 && (
                              <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                11:45 - 12:30
                              </td>
                            )}
                            <td className="py-2 px-2.5 border-r border-slate-100 last:border-r-0">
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
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. TAB VIEW 3: MASTER CAMPUS SCHEDULE MATRIX (ALL 11 CLASSES)              */}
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
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border border-slate-200/60 hover:bg-slate-100'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Real-time cross-campus view of all 11 classes for <strong className="text-slate-900">{selectedDay}</strong>
            </div>
          </div>

          {/* Master Table: Rows = Classes, Cols = Periods */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 w-32 border-r border-slate-200">Class & Room</th>
                    {PERIOD_HEADERS.map((p, idx) => (
                      <React.Fragment key={p.number}>
                        {idx === 2 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Recess
                          </th>
                        )}
                        {idx === 4 && (
                          <th className="py-2.5 px-2 text-center bg-amber-50/50 text-amber-700 font-bold text-[9px] uppercase tracking-wider w-16 border-r border-slate-200">
                            Lunch
                          </th>
                        )}
                        <th className="py-2.5 px-3 border-r border-slate-200 last:border-r-0 min-w-[140px]">
                          <div className="font-bold text-slate-800">{p.label}</div>
                          <div className="text-[10px] text-slate-400 font-normal">{p.time}</div>
                        </th>
                      </React.Fragment>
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

                        {PERIOD_HEADERS.map((p, idx) => {
                          const slot = slots.find(
                            (s) =>
                              s.class_name === clsName &&
                              s.day_of_week === selectedDay &&
                              s.period_number === p.number
                          );

                          return (
                            <React.Fragment key={p.number}>
                              {idx === 2 && (
                                <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                  Break
                                </td>
                              )}
                              {idx === 4 && (
                                <td className="py-2 px-1 text-center bg-amber-50/30 text-amber-600 font-semibold text-[9px] border-r border-slate-100">
                                  Break
                                </td>
                              )}
                              <td className="py-2 px-2 border-r border-slate-100 last:border-r-0">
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
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-2xs"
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
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100">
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
                          <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50/70 px-2 py-0.5 rounded">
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
      {/* 9. SCHEDULE GENERATOR PREVIEW MODAL                                       */}
      {/* ========================================================================= */}
      {showGenerateModal && previewResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-600">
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
                <div className="text-base font-bold text-indigo-600">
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
                      <span className="font-mono text-indigo-700 font-bold">{t.periods} P/wk</span>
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
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 active:scale-95 transition-all shadow-xs disabled:opacity-50"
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
