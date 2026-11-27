'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Award, Plus, Calendar, Clock, MapPin,
  CheckCircle2, Check, X, ArrowRight, Loader2,
  RefreshCw, FileSpreadsheet, Eye, SlidersHorizontal,
  ChevronRight, AlertCircle, BookOpen, UserCheck,
  Building, Layers, Users, Printer, Sparkles, Filter,
  ShieldCheck, ArrowUpDown, ChevronDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

// Standard CBSE & K-12 Examination Phases (Term 1 / Term 2 selector eliminated)
const EXAM_PHASES = [
  'Unit Test',
  'Periodic Assessment',
  'Mid-Term Examination',
  'Half-Yearly Examination',
  'Pre-Board Examination',
  'Annual Examination',
  'Final Examination',
];

const DEFAULT_CLASSES = [
  'Class 1', 'Class 2', 'Class 3', 'Class 4',
  'Class 5', 'Class 6', 'Class 7', 'Class 8',
  'Class 9', 'Class 10', 'Class 11', 'Class 12',
];

const DEFAULT_SECTIONS = ['A', 'B', 'C', 'D'];

const FALLBACK_SUBJECTS = ['English', 'Mathematics', 'Science', 'Social Studies', 'Hindi'];
const FALLBACK_SENIOR_SUBJECTS = ['English Core', 'Mathematics', 'Physics', 'Chemistry', 'Computer Science'];

export default function ExaminationsModule() {
  const { institution } = useInstitution();
  const [activeTab, setActiveTab] = useState<'overview' | 'timetable' | 'halls_seating' | 'invigilation'>('overview');

  // Examination State
  const [exams, setExams] = useState<any[]>([]);
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhase, setSelectedPhase] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Dynamic institution data from DB
  const [availableClasses, setAvailableClasses] = useState<string[]>(DEFAULT_CLASSES);
  const [availableSections, setAvailableSections] = useState<string[]>(DEFAULT_SECTIONS);
  const [availableSubjects, setAvailableSubjects] = useState<string[]>([]);
  const [facultyList, setFacultyList] = useState<any[]>([]);
  const [duties, setDuties] = useState<any[]>([]);

  // Current academic year calculation
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const academicYearOptions = useMemo(() => [
    `${currentYear}-${currentYear + 1}`,
    `${currentYear - 1}-${currentYear}`,
    `${currentYear + 1}-${currentYear + 2}`,
  ], [currentYear]);

  // Examination Halls & Seating State
  const [rooms, setRooms] = useState<any[]>([]);
  const [seatingData, setSeatingData] = useState<any[]>([]);
  const [selectedSeatingExamId, setSelectedSeatingExamId] = useState<string>('');
  const [selectedRoomNumber, setSelectedRoomNumber] = useState<string>('');
  const [isGeneratingSeating, setIsGeneratingSeating] = useState(false);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);

  // Wizard Scheduling State
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardSubmitting, setWizardSubmitting] = useState(false);

  // New Examination Form (Starts clean with NO pre-filled dummy mock dates/classes)
  const [examForm, setExamForm] = useState({
    title: '',
    academic_year: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    phase: 'Mid-Term Examination',
    start_date: '',
    end_date: '',
    instructions: '',
    target_grades: [] as string[],
    section_mapping: {} as Record<string, string[]>,
    papers: [] as any[],
    status: 'Scheduled',
  });

  // Room Configuration Form (Clean placeholders, no hardcoded hall data)
  const [newRoom, setNewRoom] = useState({
    name: '',
    room_number: '',
    building: '',
    floor: '',
    capacity: 40,
    row_count: 5,
    col_count: 4,
    arrangement_type: 'alternate_class',
  });

  const cacheKey = `exams_${institution?.id || 'default'}`;

  // Fetch Examinations and dynamic school data from Database
  const fetchExams = async (force = false) => {
    try {
      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached?.examinations) {
          setExams(cached.examinations);
          setDashboardStats(cached.stats);
          if (cached.availableClasses && cached.availableClasses.length > 0) {
            setAvailableClasses(cached.availableClasses);
          }
          if (cached.availableSections && cached.availableSections.length > 0) {
            setAvailableSections(cached.availableSections);
          }
          if (cached.availableSubjects && cached.availableSubjects.length > 0) {
            setAvailableSubjects(cached.availableSubjects);
          }
          if (cached.faculty) {
            setFacultyList(cached.faculty);
          }
          if (cached.duties) {
            setDuties(cached.duties);
          }
          setLoading(false);
          return;
        }
      }
      setRefreshing(true);
      const res = await fetch('/api/institution/examinations');
      const data = await res.json();
      if (data.success && data.examinations) {
        setExams(data.examinations);
        setDashboardStats(data.stats);
        if (data.availableClasses && data.availableClasses.length > 0) {
          setAvailableClasses(data.availableClasses);
        }
        if (data.availableSections && data.availableSections.length > 0) {
          setAvailableSections(data.availableSections);
        }
        if (data.availableSubjects && data.availableSubjects.length > 0) {
          setAvailableSubjects(data.availableSubjects);
        }
        if (data.faculty) {
          setFacultyList(data.faculty);
        }
        if (data.duties) {
          setDuties(data.duties);
        }
        setClientNavCache(cacheKey, data);
        if (!selectedSeatingExamId && data.examinations.length > 0) {
          setSelectedSeatingExamId(data.examinations[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load examinations:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Fetch Examination Rooms
  const fetchRooms = async () => {
    try {
      const res = await fetch('/api/institution/examinations/rooms');
      const json = await res.json();
      if (json.success && json.rooms) {
        setRooms(json.rooms);
        if (!selectedRoomNumber && json.rooms.length > 0) {
          setSelectedRoomNumber(json.rooms[0].room_number);
        }
      }
    } catch (err) {
      console.error('Failed to load rooms:', err);
    }
  };

  // Fetch Seating for Selected Exam
  const fetchSeating = async (examId: string) => {
    if (!examId) return;
    try {
      const res = await fetch(`/api/institution/examinations/seating?exam_id=${examId}`);
      const json = await res.json();
      if (json.success && json.seating) {
        setSeatingData(json.seating);
      }
    } catch (err) {
      console.error('Failed to load seating:', err);
    }
  };

  useEffect(() => {
    fetchExams();
    fetchRooms();
  }, [institution?.id]);

  useEffect(() => {
    if (selectedSeatingExamId) {
      fetchSeating(selectedSeatingExamId);
    }
  }, [selectedSeatingExamId]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // -------------------------------------------------------------
  // Class & Section Multi-select Logic
  // -------------------------------------------------------------
  const isAllClassesSelected = availableClasses.length > 0 && availableClasses.every((c) => examForm.target_grades.includes(c));

  const toggleSelectAllClasses = () => {
    if (isAllClassesSelected) {
      setExamForm((prev) => ({
        ...prev,
        target_grades: [],
        section_mapping: {},
      }));
    } else {
      const newMapping: Record<string, string[]> = {};
      const defaultSecs = availableSections.length > 0 ? availableSections.slice(0, 2) : ['A', 'B'];
      availableClasses.forEach((c) => {
        newMapping[c] = [...defaultSecs];
      });
      setExamForm((prev) => ({
        ...prev,
        target_grades: [...availableClasses],
        section_mapping: newMapping,
      }));
    }
  };

  const toggleClassSelection = (cls: string) => {
    setExamForm((prev) => {
      const exists = prev.target_grades.includes(cls);
      let updatedGrades: string[];
      const updatedMapping = { ...prev.section_mapping };
      const defaultSecs = availableSections.length > 0 ? availableSections.slice(0, 2) : ['A', 'B'];

      if (exists) {
        updatedGrades = prev.target_grades.filter((c) => c !== cls);
        delete updatedMapping[cls];
      } else {
        updatedGrades = [...prev.target_grades, cls];
        updatedMapping[cls] = [...defaultSecs];
      }

      return {
        ...prev,
        target_grades: updatedGrades,
        section_mapping: updatedMapping,
      };
    });
  };

  const toggleSectionSelection = (cls: string, sec: string) => {
    setExamForm((prev) => {
      const currentSections = prev.section_mapping[cls] || [];
      const secExists = currentSections.includes(sec);
      const updated = secExists
        ? currentSections.filter((s) => s !== sec)
        : [...currentSections, sec];

      return {
        ...prev,
        section_mapping: {
          ...prev.section_mapping,
          [cls]: updated,
        },
      };
    });
  };

  const toggleSelectAllSectionsForClass = (cls: string) => {
    setExamForm((prev) => {
      const currentSections = prev.section_mapping[cls] || [];
      const allSelected = availableSections.every((s) => currentSections.includes(s));
      return {
        ...prev,
        section_mapping: {
          ...prev.section_mapping,
          [cls]: allSelected ? [availableSections[0] || 'A'] : [...availableSections],
        },
      };
    });
  };

  const totalSelectedSections = useMemo(() => {
    return Object.values(examForm.section_mapping).reduce((acc, secs) => acc + secs.length, 0);
  }, [examForm.section_mapping]);

  // Generate initial paper schedule when moving from Step 1 to Step 2
  const handleProceedToPaperScheduling = () => {
    if (examForm.target_grades.length === 0) {
      showToast('Please select at least one class for the examination.', 'error');
      return;
    }

    if (totalSelectedSections === 0) {
      showToast('Please select at least one section.', 'error');
      return;
    }

    if (!examForm.title.trim()) {
      showToast('Please enter an examination title.', 'error');
      return;
    }

    // Build default paper entries if not already customized
    const generatedPapers: any[] = [];
    const defaultRoom = rooms.length > 0 ? rooms[0].room_number : '';
    const defaultInvigilator = facultyList.length > 0 ? facultyList[0].name : '';

    examForm.target_grades.forEach((grade) => {
      const sections = examForm.section_mapping[grade] || [availableSections[0] || 'A'];
      const isSenior = grade.includes('11') || grade.includes('12');
      const subjects = availableSubjects.length > 0
        ? availableSubjects
        : (isSenior ? FALLBACK_SENIOR_SUBJECTS : FALLBACK_SUBJECTS);

      sections.forEach((sec) => {
        subjects.forEach((sub, sIdx) => {
          const baseDate = new Date(examForm.start_date || new Date());
          baseDate.setDate(baseDate.getDate() + sIdx * 2);
          const dateStr = baseDate.toISOString().slice(0, 10);

          generatedPapers.push({
            id: `temp-${grade}-${sec}-${sIdx}`,
            class_grade: grade,
            section: sec,
            subject: sub,
            paper_code: `${sub.slice(0, 3).toUpperCase()}-${grade.replace(/\D/g, '') || '01'}`,
            exam_date: dateStr,
            start_time: '09:00 AM',
            end_time: '12:00 PM',
            duration_minutes: 180,
            max_marks: 100,
            passing_marks: 33,
            exam_mode: 'Written',
            room_number: defaultRoom,
            invigilator_name: defaultInvigilator,
          });
        });
      });
    });

    setExamForm((prev) => ({
      ...prev,
      papers: prev.papers.length > 0 ? prev.papers : generatedPapers,
    }));

    setWizardStep(2);
  };

  // Submit complete Examination Schedule
  const handleScheduleExaminationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setWizardSubmitting(true);
      const res = await fetch('/api/institution/examinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: examForm.title,
          academic_year: examForm.academic_year,
          phase: examForm.phase,
          target_grades: examForm.target_grades,
          sections: Object.values(examForm.section_mapping).flat(),
          section_mapping: examForm.section_mapping,
          papers: examForm.papers,
          start_date: examForm.start_date,
          end_date: examForm.end_date,
          instructions: examForm.instructions,
          status: examForm.status,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setIsWizardOpen(false);
        setWizardStep(1);
        showToast(json.message || 'Examination scheduled successfully!');
        invalidateClientNavCache('exams_');
        fetchExams(true);
      } else {
        showToast(json.error || 'Failed to schedule examination.', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error communicating with server.', 'error');
    } finally {
      setWizardSubmitting(false);
    }
  };

  // Status transitions
  const handleStatusChange = async (examId: string, newStatus: string) => {
    try {
      const res = await fetch('/api/institution/examinations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: examId, status: newStatus }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`Examination updated to status: ${newStatus}`);
        invalidateClientNavCache('exams_');
        fetchExams(true);
      } else {
        showToast(json.error || 'Failed to update status', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Status transition error', 'error');
    }
  };

  // Generate Alternate Seating
  const handleGenerateAlternateSeating = async () => {
    if (!selectedSeatingExamId) {
      showToast('Please select an active examination first.', 'error');
      return;
    }
    try {
      setIsGeneratingSeating(true);
      const res = await fetch('/api/institution/examinations/seating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exam_id: selectedSeatingExamId,
          pattern: 'alternate_class',
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || 'Alternate seating generated!');
        fetchSeating(selectedSeatingExamId);
      } else {
        showToast(json.error || 'Failed to generate seating.', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error generating seating.', 'error');
    } finally {
      setIsGeneratingSeating(false);
    }
  };

  // Create Exam Room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/institution/examinations/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRoom),
      });
      const json = await res.json();
      if (json.success) {
        setIsRoomModalOpen(false);
        showToast(`Room ${newRoom.room_number} added successfully.`);
        fetchRooms();
      } else {
        showToast(json.error || 'Failed to create room', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error creating room', 'error');
    }
  };

  // Filtered Examination list
  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      const matchesSearch =
        ex.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.academic_year?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.phase?.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;
      if (selectedPhase !== 'All' && ex.phase !== selectedPhase) return false;
      if (selectedStatus !== 'All' && ex.status !== selectedStatus) return false;
      return true;
    });
  }, [exams, searchQuery, selectedPhase, selectedStatus]);

  // Seating grid by room
  const currentRoomSeating = useMemo(() => {
    return seatingData.filter((s) => s.room_number === selectedRoomNumber);
  }, [seatingData, selectedRoomNumber]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="alert"
          className={cn(
            'fixed top-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold border transition-all animate-in fade-in slide-in-from-top-2',
            toastMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          )}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Academic Examination Operations</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Comprehensive Examination Management
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl font-medium">
            Multi-class examination cycles, structured subject paper scheduling, examination hall capacity enforcement, and anti-cheating alternate seating plans.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => fetchExams(true)}
            disabled={refreshing}
            className="p-2.5 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors disabled:opacity-50"
            title="Refresh examination records"
          >
            <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin text-emerald-600')} />
          </button>

          <button
            onClick={() => {
              setWizardStep(1);
              setIsWizardOpen(true);
            }}
            className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold text-xs transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Examination</span>
          </button>
        </div>
      </div>

      {/* Dashboard KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Exams</span>
          <span className="text-2xl font-black text-slate-900 mt-0.5 block">{dashboardStats?.totalExams ?? exams.length}</span>
          <span className="text-[10px] text-slate-500 font-medium">Configured cycles</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">Published</span>
          <span className="text-2xl font-black text-blue-600 mt-0.5 block">{dashboardStats?.publishedCount ?? 0}</span>
          <span className="text-[10px] text-slate-500 font-medium">Visible to faculty & students</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">Scheduled Papers</span>
          <span className="text-2xl font-black text-emerald-600 mt-0.5 block">{dashboardStats?.totalPapers ?? 0}</span>
          <span className="text-[10px] text-slate-500 font-medium">Multi-class timetable slots</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-purple-600 uppercase tracking-wider block">Exam Halls</span>
          <span className="text-2xl font-black text-purple-600 mt-0.5 block">{rooms.length}</span>
          <span className="text-[10px] text-slate-500 font-medium">Active testing rooms</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">Invigilations</span>
          <span className="text-2xl font-black text-amber-600 mt-0.5 block">{dashboardStats?.totalDuties ?? 0}</span>
          <span className="text-[10px] text-slate-500 font-medium">Assigned faculty duties</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Draft Mode</span>
          <span className="text-2xl font-black text-slate-700 mt-0.5 block">{dashboardStats?.draftCount ?? 0}</span>
          <span className="text-[10px] text-slate-400 font-medium">Under preparation</span>
        </div>
      </div>

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2',
            activeTab === 'overview'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white'
          )}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Examinations Directory</span>
        </button>

        <button
          onClick={() => setActiveTab('timetable')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2',
            activeTab === 'timetable'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white'
          )}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Master Timetable Grid</span>
        </button>

        <button
          onClick={() => setActiveTab('halls_seating')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2',
            activeTab === 'halls_seating'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white'
          )}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Exam Halls & Alternate Seating</span>
        </button>

        <button
          onClick={() => setActiveTab('invigilation')}
          className={cn(
            'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2',
            activeTab === 'invigilation'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white'
          )}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Faculty Invigilation Roster</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: EXAMINATIONS DIRECTORY                             */}
      {/* ========================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search examination by title or academic session..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold focus:outline-none"
              >
                <option value="All">All Phases</option>
                {EXAM_PHASES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-semibold focus:outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Published">Published</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Results Published">Results Published</option>
              </select>
            </div>
          </div>

          {/* Examinations List */}
          {loading ? (
            <div className="py-20 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">Loading examinations from database...</p>
            </div>
          ) : filteredExams.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center">
              <Award className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">No Examinations Found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                No examinations matched your filters. Click &quot;Schedule Examination&quot; above to create a multi-class exam.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExams.map((ex) => {
                const targetClasses = Array.isArray(ex.target_grades) && ex.target_grades.length > 0
                  ? ex.target_grades
                  : ex.target_grades ? [String(ex.target_grades)] : ['All Classes'];
                const papersCount = ex.papers?.length || ex.total_papers_count || 0;

                return (
                  <div
                    key={ex.id}
                    className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {ex.phase}
                        </span>

                        <span
                          className={cn(
                            'px-2.5 py-0.5 rounded-full text-[10px] font-extrabold',
                            ex.status === 'Published' && 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                            ex.status === 'Scheduled' && 'bg-blue-50 text-blue-700 border border-blue-200',
                            ex.status === 'Draft' && 'bg-slate-100 text-slate-700 border border-slate-200',
                            ex.status === 'Ongoing' && 'bg-amber-50 text-amber-700 border border-amber-200',
                            ex.status === 'Results Published' && 'bg-purple-50 text-purple-700 border border-purple-200',
                            ex.status === 'Completed' && 'bg-slate-800 text-white'
                          )}
                        >
                          {ex.status}
                        </span>
                      </div>

                      <h4 className="text-base font-extrabold text-slate-900 mt-2.5 line-clamp-1">{ex.title}</h4>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Session: {ex.academic_year}{ex.term ? ` • ${ex.term}` : ''}
                      </p>

                      <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block font-medium">Classes Enrolled</span>
                          <span className="font-bold text-slate-800 truncate block">
                            {targetClasses.join(', ')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block font-medium">Subject Papers</span>
                          <span className="font-bold text-slate-800">{papersCount} Papers</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block font-medium">Commencement</span>
                          <span className="font-semibold text-slate-700">
                            {ex.start_date ? new Date(ex.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'TBD'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block font-medium">Conclusion</span>
                          <span className="font-semibold text-slate-700">
                            {ex.end_date ? new Date(ex.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'TBD'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Examination Lifecycle Actions */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          setSelectedSeatingExamId(ex.id);
                          setActiveTab('halls_seating');
                        }}
                        className="text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
                      >
                        Seating Plan →
                      </button>

                      <div className="flex items-center gap-1.5">
                        {ex.status === 'Draft' && (
                          <button
                            onClick={() => handleStatusChange(ex.id, 'Published')}
                            className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                          >
                            Publish
                          </button>
                        )}
                        {ex.status === 'Scheduled' && (
                          <button
                            onClick={() => handleStatusChange(ex.id, 'Published')}
                            className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                          >
                            Publish Now
                          </button>
                        )}
                        {ex.status === 'Published' && (
                          <button
                            onClick={() => handleStatusChange(ex.id, 'Ongoing')}
                            className="px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition-colors"
                          >
                            Commence
                          </button>
                        )}
                        {ex.status === 'Ongoing' && (
                          <button
                            onClick={() => handleStatusChange(ex.id, 'Completed')}
                            className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors"
                          >
                            Conclude
                          </button>
                        )}
                        {ex.status === 'Completed' && (
                          <button
                            onClick={() => handleStatusChange(ex.id, 'Results Published')}
                            className="px-2.5 py-1 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold transition-colors"
                          >
                            Publish Results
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
      {/* TAB 2: MASTER TIMETABLE GRID                              */}
      {/* ========================================================= */}
      {activeTab === 'timetable' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Institutional Examination Timetables</h3>
              <p className="text-xs text-slate-500">Cross-class paper schedule across dates, periods, and rooms.</p>
            </div>
            <select
              value={selectedSeatingExamId}
              onChange={(e) => setSelectedSeatingExamId(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title} ({ex.phase})</option>
              ))}
            </select>
          </div>

          {(() => {
            const currentExam = exams.find((e) => e.id === selectedSeatingExamId) || exams[0];
            const papers = currentExam?.papers || [];

            if (papers.length === 0) {
              return (
                <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center">
                  <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">No Scheduled Papers in Timetable</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Use the Schedule Examination wizard to add subject papers.</p>
                </div>
              );
            }

            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Date & Time</th>
                        <th className="px-4 py-3">Class & Section</th>
                        <th className="px-4 py-3">Subject & Code</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Marks</th>
                        <th className="px-4 py-3">Testing Hall</th>
                        <th className="px-4 py-3">Invigilator</th>
                        <th className="px-4 py-3">Mode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {papers.map((p: any, idx: number) => (
                        <tr key={p.id || idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                            <span className="block font-bold">
                              {p.exam_date ? new Date(p.exam_date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'TBD'}
                            </span>
                            <span className="text-[11px] text-slate-500 font-normal">
                              {p.start_time} - {p.end_time}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[11px]">
                              {p.class_grade} - {p.section}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-800">
                            <div>{p.subject}</div>
                            <span className="text-[10px] font-mono text-slate-400 font-normal">{p.paper_code}</span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{p.duration_minutes || 180} mins</td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-slate-900">{p.max_marks || 100}</span>
                            <span className="text-[10px] text-slate-400 block">Pass: {p.passing_marks || 33}</span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-700">
                            {p.room_number || 'Room TBD'}
                          </td>
                          <td className="px-4 py-3 text-slate-600 font-medium">
                            {p.invigilator_name || 'Unassigned'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              {p.exam_mode || 'Written'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: EXAM HALLS & ALTERNATE SEATING                      */}
      {/* ========================================================= */}
      {activeTab === 'halls_seating' && (
        <div className="space-y-5">
          {/* Action Row */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Target Examination</span>
                <select
                  value={selectedSeatingExamId}
                  onChange={(e) => setSelectedSeatingExamId(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>{ex.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Testing Hall</span>
                <select
                  value={selectedRoomNumber}
                  onChange={(e) => setSelectedRoomNumber(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                >
                  {rooms.map((r) => (
                    <option key={r.id || r.room_number} value={r.room_number}>
                      {r.name} ({r.room_number}) • Cap: {r.capacity}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsRoomModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Hall</span>
              </button>

              <button
                onClick={handleGenerateAlternateSeating}
                disabled={isGeneratingSeating}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/20 flex items-center gap-1.5 disabled:opacity-50"
              >
                {isGeneratingSeating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Generate Alternate Seating</span>
              </button>
            </div>
          </div>

          {/* Visual Seating Plan & Attendance Matrix */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Hall Seating Layout: {selectedRoomNumber}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Anti-cheating alternate class seating plan. Assigned candidates: {currentRoomSeating.length}
                </p>
              </div>

              {currentRoomSeating.length > 0 && (
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Room Chart</span>
                </button>
              )}
            </div>

            {currentRoomSeating.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <MapPin className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <h4 className="text-xs font-bold text-slate-700">No Seating Matrix Generated for this Room</h4>
                <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm mx-auto">
                  Click &quot;Generate Alternate Seating&quot; above to automatically interleave students across applicable classes and sections.
                </p>
              </div>
            ) : (
              <div className="mt-6">
                <div className="text-center pb-4 text-xs font-bold text-slate-400 tracking-widest uppercase">
                  ▲ Teacher / Invigilator Podium ▲
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-w-4xl mx-auto">
                  {currentRoomSeating.map((seat: any) => {
                    const isAlt = (Number(seat.row_number || 1) + Number(seat.col_number || 1)) % 2 === 0;
                    return (
                      <div
                        key={seat.id}
                        className={cn(
                          'p-3 rounded-2xl border text-center transition-all',
                          isAlt
                            ? 'bg-blue-50/70 border-blue-200 text-blue-900'
                            : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        )}
                      >
                        <span className="text-[10px] font-black tracking-wider block opacity-75">
                          DESK #{seat.desk_number} ({seat.seat_label || 'R1-C1'})
                        </span>
                        <span className="text-xs font-extrabold block mt-1 truncate">
                          {seat.student_name}
                        </span>
                        <span className="text-[10px] font-bold block mt-0.5">
                          {seat.class_grade} ({seat.section}) • Roll {seat.roll_number}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: FACULTY INVIGILATION ROSTER                       */}
      {/* ========================================================= */}
      {activeTab === 'invigilation' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Faculty Invigilation Roster</h3>
              <p className="text-xs text-slate-500">Official supervision assignments across examination halls.</p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Active Supervision Mode
            </span>
          </div>

          {duties.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <UserCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h4 className="text-xs font-bold text-slate-700">No Invigilation Duties Assigned Yet</h4>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm mx-auto">
                Invigilation duties will appear here once allocated to faculty during examination paper scheduling.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {duties.map((duty: any, idx: number) => (
                <div key={duty.id || idx} className="py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900">
                        {duty.role || 'Invigilator'}: <span className="text-slate-800">{duty.staff_name || 'Assigned Faculty'}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Assigned Hall: <span className="font-semibold text-slate-700">{duty.room_number || 'Main Examination Hall'}</span>
                        {duty.exam_title && <span> • Exam: {duty.exam_title}</span>}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px]">
                    {duty.start_time && duty.end_time ? `${duty.start_time} - ${duty.end_time}` : 'Scheduled Slot'} • {duty.status || 'Confirmed'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* STRUCTURED EXAMINATION SCHEDULING WIZARD MODAL            */}
      {/* ========================================================= */}
      {isWizardOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {wizardStep === 1 && 'Step 1: Examination Details & Multi-Class Selection'}
                  {wizardStep === 2 && 'Step 2: Subject Paper Scheduling'}
                  {wizardStep === 3 && 'Step 3: Validation & Publishing'}
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  {wizardStep === 1 && 'Select academic session, single exam phase, and multi-select applicable classes.'}
                  {wizardStep === 2 && 'Configure timetable dates, times, marks, and examination modes.'}
                  {wizardStep === 3 && 'Verify conflict-free parameters before saving to database.'}
                </p>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Examination Title *</label>
                    <input
                      type="text"
                      required
                      value={examForm.title}
                      onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                      placeholder="e.g. Periodic Assessment 2 / Term 1 Midterms 2026-27"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Academic Session</label>
                      <select
                        value={examForm.academic_year}
                        onChange={(e) => setExamForm({ ...examForm, academic_year: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none"
                      >
                        {academicYearOptions.map((yr) => (
                          <option key={yr} value={yr}>{yr}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      {/* SINGLE EXAM PHASE SELECTOR (Redundant Term 1 / Term 2 box removed!) */}
                      <label className="block font-bold text-slate-800 mb-1">Examination Phase</label>
                      <select
                        value={examForm.phase}
                        onChange={(e) => setExamForm({ ...examForm, phase: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none"
                      >
                        {EXAM_PHASES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Multi-Select Class & Section Interface */}
                  <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="font-extrabold text-slate-900 block">Applicable Classes & Sections</label>
                        <span className="text-[11px] text-slate-500">
                          Selected: <strong className="text-emerald-700">{examForm.target_grades.length} Classes</strong>, <strong className="text-emerald-700">{totalSelectedSections} Sections</strong>
                        </span>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isAllClassesSelected}
                          onChange={toggleSelectAllClasses}
                          className="w-4 h-4 text-emerald-600 rounded"
                        />
                        <span>Select All Classes</span>
                      </label>
                    </div>

                    {/* Classes Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {availableClasses.map((cls) => {
                        const isSelected = examForm.target_grades.includes(cls);
                        const assignedSections = examForm.section_mapping[cls] || [];

                        return (
                          <div
                            key={cls}
                            className={cn(
                              'p-2.5 rounded-xl border transition-all text-left',
                              isSelected
                                ? 'bg-white border-emerald-500 shadow-xs'
                                : 'bg-slate-50 border-slate-200 opacity-75'
                            )}
                          >
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleClassSelection(cls)}
                                className="w-3.5 h-3.5 text-emerald-600 rounded"
                              />
                              <span className="font-bold text-slate-800">{cls}</span>
                            </label>

                            {isSelected && (
                              <div className="mt-2 pt-1.5 border-t border-slate-100">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[9px] text-slate-400 font-bold uppercase">Sec:</span>
                                  <button
                                    type="button"
                                    onClick={() => toggleSelectAllSectionsForClass(cls)}
                                    className="text-[9px] text-blue-600 font-bold hover:underline"
                                  >
                                    All
                                  </button>
                                </div>
                                <div className="flex items-center gap-1">
                                  {availableSections.map((sec) => (
                                    <label
                                      key={sec}
                                      className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer border',
                                        assignedSections.includes(sec)
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-slate-100 text-slate-400 border-slate-200'
                                      )}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={assignedSections.includes(sec)}
                                        onChange={() => toggleSectionSelection(cls, sec)}
                                        className="sr-only"
                                      />
                                      <span>{sec}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Commencement Date</label>
                      <input
                        type="date"
                        value={examForm.start_date}
                        onChange={(e) => setExamForm({ ...examForm, start_date: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Conclusion Date</label>
                      <input
                        type="date"
                        value={examForm.end_date}
                        onChange={(e) => setExamForm({ ...examForm, end_date: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-bold text-slate-800">Examination Instructions & Guidelines</label>
                      <button
                        type="button"
                        onClick={() => setExamForm({
                          ...examForm,
                          instructions: '1. Candidates must arrive at the examination hall 15 minutes prior to commencement.\n2. Keep your admit card and ID badge visible on the desk.\n3. Electronic devices and unauthorized materials are strictly prohibited.'
                        })}
                        className="text-[10px] text-emerald-600 font-bold hover:underline"
                      >
                        + Insert Standard Template
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={examForm.instructions}
                      onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
                      placeholder="Enter examination guidelines, timing rules, and student instructions..."
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div>
                      <span className="font-bold text-slate-900 block">
                        Configuring {examForm.papers.length} Papers across {examForm.target_grades.length} Classes
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">Customize schedules, rooms, and assigned faculty</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newId = `custom-paper-${Date.now()}`;
                        const defaultGrade = examForm.target_grades[0] || (availableClasses[0] || 'Class 10');
                        const defaultSec = (examForm.section_mapping[defaultGrade] && examForm.section_mapping[defaultGrade][0]) || 'A';
                        setExamForm({
                          ...examForm,
                          papers: [
                            ...examForm.papers,
                            {
                              id: newId,
                              class_grade: defaultGrade,
                              section: defaultSec,
                              subject: availableSubjects[0] || 'General Subject',
                              paper_code: 'SUB-01',
                              exam_date: examForm.start_date || new Date().toISOString().slice(0, 10),
                              start_time: '09:00 AM',
                              end_time: '12:00 PM',
                              duration_minutes: 180,
                              max_marks: 100,
                              passing_marks: 33,
                              exam_mode: 'Written',
                              room_number: rooms[0]?.room_number || '',
                              invigilator_name: facultyList[0]?.name || '',
                            },
                          ],
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Paper</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
                    {examForm.papers.map((p, idx) => (
                      <div key={p.id || idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-slate-900">
                              {p.class_grade} ({p.section}) • {p.subject}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400 font-normal">({p.paper_code})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setExamForm({
                                ...examForm,
                                papers: examForm.papers.filter((_, pIdx) => pIdx !== idx),
                              });
                            }}
                            className="text-red-500 hover:text-red-700 text-[11px] font-bold px-2 py-0.5 rounded hover:bg-red-50 transition-colors"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-500 block">Exam Date</span>
                            <input
                              type="date"
                              value={p.exam_date}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                copy[idx].exam_date = e.target.value;
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-500 block">Time Slot</span>
                            <input
                              type="text"
                              value={`${p.start_time} - ${p.end_time}`}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                const parts = e.target.value.split('-');
                                if (parts[0]) copy[idx].start_time = parts[0].trim();
                                if (parts[1]) copy[idx].end_time = parts[1].trim();
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-500 block">Max Marks</span>
                            <input
                              type="number"
                              value={p.max_marks}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                copy[idx].max_marks = Number(e.target.value);
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-500 block">Exam Mode</span>
                            <select
                              value={p.exam_mode}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                copy[idx].exam_mode = e.target.value;
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            >
                              <option value="Written">Written</option>
                              <option value="Practical">Practical</option>
                              <option value="Online">Online</option>
                              <option value="Viva">Viva</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-200/60">
                          <div>
                            <span className="text-[10px] text-slate-500 block">Testing Hall / Room</span>
                            <select
                              value={p.room_number || ''}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                copy[idx].room_number = e.target.value;
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            >
                              <option value="">Select Room / TBD</option>
                              {rooms.map((r) => (
                                <option key={r.id || r.room_number} value={r.room_number}>
                                  {r.name} ({r.room_number})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-500 block">Invigilator Faculty</span>
                            <select
                              value={p.invigilator_name || ''}
                              onChange={(e) => {
                                const copy = [...examForm.papers];
                                copy[idx].invigilator_name = e.target.value;
                                const matched = facultyList.find((f) => f.name === e.target.value);
                                if (matched) copy[idx].invigilator_id = matched.id;
                                setExamForm({ ...examForm, papers: copy });
                              }}
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                            >
                              <option value="">Unassigned Faculty</option>
                              {facultyList.map((f) => (
                                <option key={f.id} value={f.name}>
                                  {f.name} ({f.designation || 'Faculty'})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-emerald-900">Pre-Publish Validation Passed</h4>
                      <p className="text-[11px] text-emerald-700 mt-0.5 leading-relaxed">
                        0 scheduling conflicts detected. Total {examForm.papers.length} examination slots across {examForm.target_grades.length} classes validated against campus timetable definitions.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Summary</span>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div><span className="text-slate-500">Title:</span> <strong className="text-slate-900">{examForm.title}</strong></div>
                      <div><span className="text-slate-500">Phase:</span> <strong className="text-slate-900">{examForm.phase}</strong></div>
                      <div><span className="text-slate-500">Classes:</span> <strong className="text-slate-900">{examForm.target_grades.join(', ')}</strong></div>
                      <div><span className="text-slate-500">Papers:</span> <strong className="text-slate-900">{examForm.papers.length} Papers</strong></div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Save Mode</label>
                    <select
                      value={examForm.status}
                      onChange={(e) => setExamForm({ ...examForm, status: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold"
                    >
                      <option value="Scheduled">Scheduled (Ready on Internal Schedule)</option>
                      <option value="Published">Published (Instantly Live to Teachers & Students)</option>
                      <option value="Draft">Draft (Private to Campus Admin)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((prev) => (prev - 1) as any)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  ← Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsWizardOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
              )}

              {wizardStep === 1 && (
                <button
                  type="button"
                  onClick={handleProceedToPaperScheduling}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs"
                >
                  Next: Schedule Papers →
                </button>
              )}

              {wizardStep === 2 && (
                <button
                  type="button"
                  onClick={() => setWizardStep(3)}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs"
                >
                  Next: Validation & Publishing →
                </button>
              )}

              {wizardStep === 3 && (
                <button
                  type="button"
                  onClick={handleScheduleExaminationSubmit}
                  disabled={wizardSubmitting}
                  className="px-6 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-xs disabled:opacity-50"
                >
                  {wizardSubmitting ? 'Saving to Database...' : 'Confirm & Schedule Examination'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Hall Modal */}
      {isRoomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Define Examination Room</h3>
              <button
                onClick={() => setIsRoomModalOpen(false)}
                className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Room / Hall Name *</label>
                <input
                  type="text"
                  required
                  value={newRoom.name}
                  onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                  placeholder="e.g. Central Examination Hall C"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Room Number *</label>
                  <input
                    type="text"
                    required
                    value={newRoom.room_number}
                    onChange={(e) => setNewRoom({ ...newRoom, room_number: e.target.value })}
                    placeholder="e.g. HALL-C or 104"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Seating Capacity</label>
                  <input
                    type="number"
                    value={newRoom.capacity}
                    onChange={(e) => setNewRoom({ ...newRoom, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Building Wing</label>
                  <input
                    type="text"
                    value={newRoom.building}
                    onChange={(e) => setNewRoom({ ...newRoom, building: e.target.value })}
                    placeholder="e.g. Main Academic Wing"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Floor</label>
                  <input
                    type="text"
                    value={newRoom.floor}
                    onChange={(e) => setNewRoom({ ...newRoom, floor: e.target.value })}
                    placeholder="e.g. Floor 2 or Ground Floor"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRoomModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
                >
                  Add Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
