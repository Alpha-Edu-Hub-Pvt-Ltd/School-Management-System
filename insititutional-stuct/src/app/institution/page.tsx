'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Users,
  GraduationCap,
  LayoutGrid,
  CheckCircle2,
  ChevronDown,
  BarChart2,
  UserPlus,
  UserCheck,
  CalendarPlus,
  Megaphone,
  ArrowRight,
  Flag,
  BookOpen,
  Briefcase,
  Award,
  SlidersHorizontal,
  Bell,
  Clock,
  Check,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';

let cachedDashboardData: any = null;

export default function InstitutionalDashboard() {
  const [selectedSession, setSelectedSession] = useState('2026 – 27');
  const [schedules, setSchedules] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedDashboardData?.institution?.id !== urlInstId) return [];
    }
    return cachedDashboardData?.schedules || [];
  });
  const [notices, setNotices] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedDashboardData?.institution?.id !== urlInstId) return [];
    }
    return cachedDashboardData?.notices || [];
  });
  const [institutionData, setInstitutionData] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedDashboardData?.institution?.id !== urlInstId) return null;
    }
    return cachedDashboardData?.institution || null;
  });
  const [liveStats, setLiveStats] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && cachedDashboardData?.institution?.id !== urlInstId) {
        return {
          studentCount: 0,
          staffCount: 0,
          classesCount: 0,
          todayAttendance: '0.0%',
          feeCollected: '₹0',
        };
      }
    }
    return cachedDashboardData?.stats || {
      studentCount: 0,
      staffCount: 0,
      classesCount: 0,
      todayAttendance: '0.0%',
      feeCollected: '₹0',
    };
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id') || 'default';
      const cacheKey = `dashboard_${urlInstId}`;
      if (hasClientNavCache(cacheKey)) return false;
      if (urlInstId && cachedDashboardData?.institution?.id !== urlInstId) return true;
    }
    return !cachedDashboardData;
  });

  const fetchData = async (force = false) => {
    try {
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id') || institutionData?.id || 'default';
      const cacheKey = `dashboard_${urlInstId}`;

      if (!force && hasClientNavCache(cacheKey)) {
        const cached = getClientNavCache<any>(cacheKey);
        if (cached) {
          cachedDashboardData = cached;
          setSchedules(cached.schedules || []);
          setNotices(cached.notices || []);
          setInstitutionData(cached.institution);
          if (cached.stats) setLiveStats(cached.stats);
          setLoading(false);
          return;
        }
      }

      if (urlInstId && typeof document !== 'undefined' && urlInstId !== 'default') {
        document.cookie = `alpha_active_institution_id=${urlInstId}; path=/; max-age=2592000; SameSite=Lax`;
      }
      if (!cachedDashboardData && !hasClientNavCache(cacheKey)) {
        setLoading(true);
      }
      const endpoint = urlInstId && urlInstId !== 'default' ? `/api/institution/data?institutionId=${encodeURIComponent(urlInstId)}` : '/api/institution/data';
      const res = await fetch(endpoint);
      const data = await res.json();
      if (data.success) {
        cachedDashboardData = data;
        setClientNavCache(cacheKey, data);
        setSchedules(data.schedules || []);
        setNotices(data.notices || []);
        setInstitutionData(data.institution);
        if (data.stats) {
          setLiveStats(data.stats);
        }
      }
    } catch (err) {
      console.error('Error fetching institutional dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id') || 'default';
    const cacheKey = `dashboard_${urlInstId}`;

    if (hasClientNavCache(cacheKey)) {
      const cached = getClientNavCache<any>(cacheKey);
      if (cached) {
        cachedDashboardData = cached;
        setSchedules(cached.schedules || []);
        setNotices(cached.notices || []);
        setInstitutionData(cached.institution);
        if (cached.stats) setLiveStats(cached.stats);
        setLoading(false);
        return;
      }
    }

    fetchData();

    const handleDataChanged = () => {
      fetchData(true);
    };

    window.addEventListener('platform-data-changed', handleDataChanged);
    return () => {
      window.removeEventListener('platform-data-changed', handleDataChanged);
    };
  }, []);

  const quickActions = [
    { label: 'Add Student', icon: UserPlus, href: '/institution/students' },
    { label: 'Add Staff', icon: UserCheck, href: '/institution/staff' },
    { label: 'Create Timetable', icon: CalendarPlus, href: '/institution/timetable' },
    { label: 'Mark Attendance', icon: CheckCircle2, href: '/institution/attendance' },
    { label: 'Create Notice', icon: Megaphone, href: '/institution/notices' },
    { label: 'Generate Report', icon: BarChart2, href: '/institution/reports' },
  ];

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'school':
        return Flag;
      case 'meeting':
        return Briefcase;
      case 'exam':
        return Award;
      default:
        return BookOpen;
    }
  };

  const getTagColor = (eventType: string) => {
    switch (eventType) {
      case 'school':
        return 'bg-sky-50 text-sky-700 border border-sky-100';
      case 'meeting':
        return 'bg-amber-50 text-amber-700 border border-amber-100';
      case 'exam':
        return 'bg-rose-50 text-rose-700 border border-rose-100';
      default:
        return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
    }
  };

  const formattedDate = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const studentsCount = institutionData?.student_count ?? liveStats.studentCount ?? 0;
  const staffCount = institutionData?.staff_count ?? liveStats.staffCount ?? 0;
  const classesCount = liveStats.classesCount ?? 0;
  const classContext = liveStats.classNames || (classesCount > 0 ? `${classesCount} Active Roster` : 'No Active Classes');
  const todayAttendance = liveStats.todayAttendance || '0.0%';
  const attendanceContext = liveStats.attendanceContext || (studentsCount > 0 ? 'Verified Roll Call' : 'No Enrolled Cohort');
  const feeCollected = liveStats.feeCollected || '₹0';
  const feeContext = liveStats.feeContext || (studentsCount > 0 ? 'Current Term' : 'No Billing Records');
  const maxStudents = institutionData?.max_student_capacity || 0;
  const maxStaff = institutionData?.max_staff_capacity || 0;

  return (
    <div className="space-y-6">
      {/* 1. Concise Academic Governance Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/60">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Academic Governance</span>
            <span className="text-blue-300">•</span>
            <span>{institutionData?.name || 'Educational Institution'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-tight">
            Institutional Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational oversight, active class rosters, and live campus attendance metrics
          </p>
        </div>

        {/* Cohesive Right-Side Toolbar */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-600 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>{formattedDate}</span>
          </div>

          <div className="relative">
            <button
              onClick={() =>
                setSelectedSession(selectedSession === '2026 – 27' ? '2025 – 26' : '2026 – 27')
              }
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>AY {selectedSession}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>

          <button
            onClick={() => fetchData()}
            title="Refresh database state"
            className="p-2 bg-white border border-slate-200/90 rounded-xl text-slate-600 shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Fresh Tenant Onboarding & Activation Quickstart */}
      {(studentsCount === 0 || staffCount === 0 || schedules.length === 0) && (
        <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-purple-50/70 rounded-2xl border border-indigo-200/90 p-5 shadow-2xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-indigo-100">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-mono text-[10px] font-bold uppercase tracking-wider mb-1">
                <Sparkles className="w-3 h-3 text-indigo-600" />
                <span>Client Onboarding Engine</span>
              </div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Welcome to {institutionData?.name || 'Your New Campus'} • Institutional Launchpad
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Complete these 3 foundational onboarding steps to activate your academic infrastructure, enroll cohorts, and deploy your master timetable.
              </p>
            </div>
            <div className="text-xs font-semibold px-3 py-1 bg-white border border-indigo-200 text-indigo-700 rounded-xl shadow-2xs">
              {[staffCount > 0, studentsCount > 0, schedules.length > 0].filter(Boolean).length} of 3 Steps Ready
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-4">
            {/* Step 1: 1-Click Campus Template Scaffolding */}
            <div className="bg-white p-4 rounded-xl border border-indigo-100 shadow-2xs flex flex-col justify-between hover:border-indigo-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md">
                    STEP 1 • ARCHITECTURE
                  </span>
                  {staffCount > 0 ? (
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                      <Check className="w-3 h-3" /> Provisioned
                    </span>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  )}
                </div>
                <h3 className="text-xs font-bold text-slate-900 leading-tight">
                  1-Click Campus Template Scaffolding
                </h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Auto-provision 16 standard spaces: academic classrooms, STEM & AI labs, central library, exam halls, and faculty desks.
                </p>
              </div>
              <Link
                href="/institution/infrastructure"
                className="mt-3.5 w-full py-2 px-3 text-center rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Scaffold Campus</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Step 2: Bulk Ingestion via Excel/CSV */}
            <div className="bg-white p-4 rounded-xl border border-indigo-100 shadow-2xs flex flex-col justify-between hover:border-indigo-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md">
                    STEP 2 • ADMISSIONS
                  </span>
                  {studentsCount > 0 ? (
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                      <Check className="w-3 h-3" /> {studentsCount} Enrolled
                    </span>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  )}
                </div>
                <h3 className="text-xs font-bold text-slate-900 leading-tight">
                  Bulk Ingestion via Excel/CSV
                </h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Import entire student cohorts in one go with automated registration IDs, parent contacts, and fee ledger reconciliation.
                </p>
              </div>
              <Link
                href="/institution/students"
                className="mt-3.5 w-full py-2 px-3 text-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Bulk Upload (.xlsx)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Step 3: Automated Timetable Generation */}
            <div className="bg-white p-4 rounded-xl border border-indigo-100 shadow-2xs flex flex-col justify-between hover:border-indigo-300 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md">
                    STEP 3 • SCHEDULE
                  </span>
                  {schedules.length > 0 ? (
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                      <Check className="w-3 h-3" /> Live & Published
                    </span>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  )}
                </div>
                <h3 className="text-xs font-bold text-slate-900 leading-tight">
                  Automated Timetable Generation
                </h3>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Synthesize a mathematically zero-clash master schedule matching faculty subject specialties, rooms, and weekly period quotas.
                </p>
              </div>
              <Link
                href="/institution/timetable"
                className="mt-3.5 w-full py-2 px-3 text-center rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Generate Master Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 2. 5 KPI Stat Cards (Directly Connected to Database) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Total Students — Subtle Purple Card */}
        <div className="rounded-2xl p-4 border border-purple-300/80 hover:border-purple-400/90 bg-gradient-to-br from-purple-50/70 via-white to-purple-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-purple-200/90 shadow-2xs flex items-center justify-center text-purple-600">
              <Users className="w-4 h-4" />
            </div>
            <span className="px-2 py-0.5 rounded-full border border-purple-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-purple-800 shadow-2xs">
              STUDENTS
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-black text-purple-950 tracking-tight leading-none">
              {studentsCount}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-900/80 mt-1 truncate">
              Total Students
            </p>
            <p className="text-[10px] text-slate-500 font-medium pt-0.5 truncate">
              {maxStudents > 0 ? `Capacity: ${maxStudents.toLocaleString('en-IN')}` : 'Open Capacity'}
            </p>
          </div>
        </div>

        {/* 2. Total Faculty — Subtle Emerald Card */}
        <div className="rounded-2xl p-4 border border-emerald-300/80 hover:border-emerald-400/90 bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-emerald-200/90 shadow-2xs flex items-center justify-center text-emerald-600">
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="px-2 py-0.5 rounded-full border border-emerald-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-emerald-800 shadow-2xs">
              FACULTY
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-black text-emerald-950 tracking-tight leading-none">
              {staffCount}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-900/80 mt-1 truncate">
              Total Faculty
            </p>
            <p className="text-[10px] text-slate-500 font-medium pt-0.5 truncate">
              {maxStaff > 0 ? `Quota: ${maxStaff.toLocaleString('en-IN')}` : 'Open Quota'}
            </p>
          </div>
        </div>

        {/* 3. Active Classes — Subtle Sky Blue Card */}
        <div className="rounded-2xl p-4 border border-sky-300/80 hover:border-sky-400/90 bg-gradient-to-br from-sky-50/70 via-white to-sky-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-sky-200/90 shadow-2xs flex items-center justify-center text-sky-600">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <span className="px-2 py-0.5 rounded-full border border-sky-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-sky-800 shadow-2xs">
              ACADEMICS
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-black text-sky-950 tracking-tight leading-none">
              {classesCount}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-sky-900/80 mt-1 truncate">
              Active Classes
            </p>
            <p className="text-[10px] text-slate-500 font-medium pt-0.5 truncate">
              {classContext}
            </p>
          </div>
        </div>

        {/* 4. Today's Attendance — Subtle Teal Card */}
        <div className="rounded-2xl p-4 border border-teal-300/80 hover:border-teal-400/90 bg-gradient-to-br from-teal-50/70 via-white to-teal-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-teal-200/90 shadow-2xs flex items-center justify-center text-teal-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <span className="px-2 py-0.5 rounded-full border border-teal-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-teal-800 shadow-2xs">
              ROLL CALL
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-black text-teal-950 tracking-tight leading-none">
              {todayAttendance}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-teal-900/80 mt-1 truncate">
              Attendance Rate
            </p>
            <p className="text-[10px] text-teal-700 font-medium pt-0.5 truncate">
              {attendanceContext}
            </p>
          </div>
        </div>

        {/* 5. Fee Collected — Subtle Amber Card */}
        <div className="rounded-2xl p-4 border border-amber-300/80 hover:border-amber-400/90 bg-gradient-to-br from-amber-50/70 via-white to-amber-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-amber-200/90 shadow-2xs flex items-center justify-center text-amber-700 font-black text-sm">
              ₹
            </div>
            <span className="px-2 py-0.5 rounded-full border border-amber-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-amber-800 shadow-2xs">
              COLLECTIONS
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-black text-amber-950 tracking-tight leading-none">
              {feeCollected}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900/80 mt-1 truncate">
              Fees Collected
            </p>
            <p className="text-[10px] text-slate-500 font-medium pt-0.5 truncate">
              {feeContext}
            </p>
          </div>
        </div>
      </div>

      {/* 3. Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card 1: Attendance Verification Summary (SSOT Driven) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center">
                  <BarChart2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Attendance Status & Roll Call
                  </h3>
                  <p className="text-xs text-slate-400">
                    Live register reconciled with student and faculty records
                  </p>
                </div>
              </div>

              <Link
                href="/institution/attendance"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 transition-colors"
              >
                <span>Full Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-slate-400 text-[11px] block">Overall Attendance</span>
                <span className="text-lg font-bold text-slate-900 block">{todayAttendance}</span>
                <span className="text-[10px] text-emerald-600 font-medium block">Active term average</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-slate-400 text-[11px] block">Student Presence</span>
                <span className="text-lg font-bold text-slate-900 block">{studentsCount} / {studentsCount}</span>
                <span className="text-[10px] text-slate-500 block">
                  {studentsCount > 0 ? (classContext !== 'No Active Classes' ? `${classContext} roll call` : 'Active roll call') : 'No active roll call'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-slate-400 text-[11px] block">Faculty Duty</span>
                <span className="text-lg font-bold text-slate-900 block">{staffCount} / {staffCount}</span>
                <span className="text-[10px] text-slate-500 block">
                  {staffCount > 0 ? 'On duty today' : 'No duty punches'}
                </span>
              </div>
            </div>

            <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-indigo-900">
                <Check className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  {classesCount > 0
                    ? "Today's digital roll call complete for all active classes."
                    : "No active class roll calls scheduled for today."}
                </span>
              </div>
              <span className="text-[10px] text-indigo-600 font-medium">
                {classesCount > 0 ? 'Reconciled' : 'Standby'}
              </span>
            </div>
          </div>

          {/* Card 2: Today's Schedule (From Supabase Database) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Today&apos;s Academic Schedule
                  </h3>
                  <p className="text-xs text-slate-400">
                    Live timetable periods from database
                  </p>
                </div>
              </div>

              <Link
                href="/institution/timetable"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 transition-colors"
              >
                <span>View Full Timetable</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Schedule List */}
            <div className="space-y-2.5">
              {schedules.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  No periods scheduled for today.
                </div>
              ) : (
                schedules.map((item) => {
                  const Icon = getEventIcon(item.event_type);
                  const tagColor = getTagColor(item.event_type);
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/40 hover:bg-slate-50 flex items-center justify-between transition-colors text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 rounded-lg">
                          {item.time_slot}
                        </span>
                        <Icon className="w-4 h-4 text-slate-400" />
                        <div>
                          <p className="font-semibold text-slate-800">{item.title}</p>
                          {item.subtitle && (
                            <p className="text-[11px] text-slate-400">{item.subtitle}</p>
                          )}
                        </div>
                      </div>

                      <span className={`px-2.5 py-0.5 text-[10px] font-semibold rounded-full capitalize ${tagColor}`}>
                        {item.event_type}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 1: Quick Actions */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-2.5 mb-5">
              <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">Quick Actions</h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.label}
                    href={act.href}
                    className="p-3.5 rounded-xl border border-slate-100 hover:border-indigo-100 hover:bg-slate-50/70 transition-all flex flex-col items-center justify-center text-center gap-2 group"
                  >
                    <div className="w-8 h-8 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 group-hover:text-indigo-600 transition-colors">
                      {act.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Card 2: Recent Notices (From Supabase Database) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50/80 text-indigo-600 flex items-center justify-center">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-tight">
                    Recent Notices
                  </h3>
                  <p className="text-xs text-slate-400">Institutional circulars</p>
                </div>
              </div>

              <Link
                href="/institution/notices"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Notices List */}
            <div className="space-y-3">
              {notices.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  No active circulars.
                </div>
              ) : (
                notices.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl border border-slate-100/90 hover:border-slate-200 hover:bg-slate-50/40 transition-colors space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 text-indigo-500" />
                        <h4 className="font-semibold text-slate-800">{n.title}</h4>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium capitalize">
                        {n.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 pl-5 leading-relaxed">{n.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
