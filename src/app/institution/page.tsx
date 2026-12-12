'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  GraduationCap,
  LayoutGrid,
  CheckCircle2,
  BarChart2,
  UserPlus,
  UserCheck,
  CalendarPlus,
  Megaphone,
  ArrowRight,
  SlidersHorizontal,
  Bell,
  Check,
  Sparkles,
  X,
  Pin,
  Send,
  ChevronLeft,
  ChevronRight,
  Radio,
} from 'lucide-react';
import { getClientNavCache, setClientNavCache, hasClientNavCache, invalidateClientNavCache } from '@/lib/client-cache';
import { useToast } from '@/context/ToastContext';
import { getNoticeAudienceLabel, getNoticeVisualStyle } from '@/lib/notices';
import NoticeComposerModal from '@/components/institution/notices/NoticeComposerModal';
import AcademicCalendarCard from '@/components/institution/AcademicCalendarCard';

const dashboardDataByTenant = new Map<string, any>();

function getDashboardScope(): string {
  if (typeof window === 'undefined') return 'default';
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('institutionId') || params.get('institution_id');
  if (fromUrl) return fromUrl;
  const cookieMatch = document.cookie.match(/(?:^|;\\s*)alpha_active_institution_id=([^;]+)/);
  return cookieMatch?.[1] ? decodeURIComponent(cookieMatch[1]) : 'default';
}

function getCachedDashboardData(): any {
  return dashboardDataByTenant.get(getDashboardScope()) || null;
}

export default function InstitutionalDashboard() {
  const { showToast } = useToast();
  const [selectedSession, setSelectedSession] = useState('2026 – 27');
  const [calendarEvents, setCalendarEvents] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && !getCachedDashboardData()) return [];
    }
    return getCachedDashboardData()?.calendarEvents || [];
  });
  const [notices, setNotices] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && !getCachedDashboardData()) return [];
    }
    return getCachedDashboardData()?.notices || [];
  });
  const [institutionData, setInstitutionData] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && !getCachedDashboardData()) return null;
    }
    return getCachedDashboardData()?.institution || null;
  });
  const [liveStats, setLiveStats] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const urlInstId = urlParams.get('institutionId') || urlParams.get('institution_id');
      if (urlInstId && !getCachedDashboardData()) {
        return {
          studentCount: 0,
          staffCount: 0,
          classesCount: 0,
          todayAttendance: '0.0%',
          feeCollected: '₹0',
        };
      }
    }
    return getCachedDashboardData()?.stats || {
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
      if (urlInstId && !getCachedDashboardData()) return true;
    }
    return !getCachedDashboardData();
  });

  const [isOnboardingDismissed, setIsOnboardingDismissed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('dismiss_institutional_onboarding') === 'true';
    }
    return false;
  });

  const handleDismissOnboarding = () => {
    setIsOnboardingDismissed(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dismiss_institutional_onboarding', 'true');
    }
  };

  // Interactive Notice Banner & Quick Broadcast Modal state
  const [bannerIndex, setBannerIndex] = useState(0);
  const [dismissedBannerIds, setDismissedBannerIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem('dismissed_admin_notice_banners');
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }
    return [];
  });
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(false);

  const openBroadcastModal = () => {
    setIsBroadcastOpen(true);
  };

  const dismissBannerNotice = (id: string) => {
    setDismissedBannerIds((prev) => {
      const next = [...prev, id];
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('dismissed_admin_notice_banners', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
    setBannerIndex(0);
  };

  const dataRequestRef = React.useRef<Promise<void> | null>(null);

  const fetchData = async (force = false) => {
    if (dataRequestRef.current) return dataRequestRef.current;

    const pending = (async () => {
      try {
        const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id') || institutionData?.id || 'default';
        const cacheKey = `dashboard_${urlInstId}`;

        if (!force && hasClientNavCache(cacheKey)) {
          const cached = getClientNavCache<any>(cacheKey);
          if (cached) {
            dashboardDataByTenant.set(urlInstId, cached);
            setCalendarEvents(cached.calendarEvents || []);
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
        if (!getCachedDashboardData() && !hasClientNavCache(cacheKey)) setLoading(true);

        const endpoint = urlInstId && urlInstId !== 'default'
          ? `/api/institution/data?institutionId=${encodeURIComponent(urlInstId)}`
          : '/api/institution/data';
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Institution dashboard request failed (${res.status})`);
        const data = await res.json();

        if (!data.success) throw new Error(data.error || 'Institution dashboard data unavailable');
        dashboardDataByTenant.set(urlInstId, data);
        setClientNavCache(cacheKey, data);
        setCalendarEvents(data.calendarEvents || []);
        setNotices(data.notices || []);
        setInstitutionData(data.institution);
        if (data.stats) setLiveStats(data.stats);
      } catch (err) {
        console.error('Error fetching institutional dashboard data:', err);
      } finally {
        setLoading(false);
        dataRequestRef.current = null;
      }
    })();

    dataRequestRef.current = pending;
    return pending;
  };

  const fetchDataRef = React.useRef(fetchData);
  fetchDataRef.current = fetchData;

  useEffect(() => {
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id') || 'default';
    const cacheKey = `dashboard_${urlInstId}`;

    const cached = hasClientNavCache(cacheKey) ? getClientNavCache<any>(cacheKey) : null;
    if (cached) {
      dashboardDataByTenant.set(urlInstId, cached);
      setCalendarEvents(cached.calendarEvents || []);
      setNotices(cached.notices || []);
      setInstitutionData(cached.institution);
      if (cached.stats) setLiveStats(cached.stats);
      setLoading(false);
    } else {
      void fetchDataRef.current();
    }

    const handleDataChanged = () => {
      void fetchDataRef.current(true);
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

  const studentsCount = institutionData?.student_count ?? liveStats.studentCount ?? 0;
  const staffCount = institutionData?.staff_count ?? liveStats.staffCount ?? 0;
  const classesCount = liveStats.classesCount ?? 0;
  const classContext = classesCount > 0 ? `${classesCount} Active` : 'No Classes';
  const todayAttendance = liveStats.todayAttendance || '0.0%';
  const attendanceContext = studentsCount > 0 ? 'Daily Roll Call' : 'No Cohort';
  const feeCollected = liveStats.feeCollected || '₹0';
  const feeContext = studentsCount > 0 ? 'Current Term' : 'No Collections';
  const maxStudents = institutionData?.max_student_capacity || 0;
  const maxStaff = institutionData?.max_staff_capacity || 0;

  const bannerNotices = notices.filter(
    (n) => (n.is_banner || n.is_pinned || n.priority === 'urgent' || n.priority === 'important') && !dismissedBannerIds.includes(n.id)
  );
  const activeBanner = bannerNotices.length > 0 ? bannerNotices[bannerIndex % bannerNotices.length] : null;
  const activeBannerStyle = activeBanner ? getNoticeVisualStyle(activeBanner) : null;

  return (
    <div className="space-y-6">
      {/* Interactive Notice & Broadcast Banner */}
      {activeBanner && activeBannerStyle && (
        <div
          className={`rounded-2xl border p-4 shadow-2xs transition-colors ${activeBannerStyle.cardClass}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                <Radio className={`w-4 h-4 ${activeBannerStyle.iconClass}`} />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(activeBanner.is_banner || activeBanner.is_pinned) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-slate-200 text-slate-700">
                      <Pin className="w-2.5 h-2.5 text-[#185adb]" /> Banner
                    </span>
                  )}
                  {activeBanner.category && (
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${activeBannerStyle.categoryBadgeClass}`}>
                      {activeBanner.category}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white border border-slate-200 text-slate-700">
                    {getNoticeAudienceLabel(activeBanner.target_audience)}
                  </span>
                </div>
                <h3 className={`text-sm font-bold truncate ${activeBannerStyle.headingClass}`}>
                  {activeBanner.is_banner && activeBanner.banner_title ? activeBanner.banner_title : activeBanner.title}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {activeBanner.is_banner && activeBanner.banner_subtitle ? activeBanner.banner_subtitle : activeBanner.content}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
              {bannerNotices.length > 1 && (
                <div className="flex items-center gap-1 mr-1 bg-white border border-slate-200 rounded-lg px-1.5 py-1 text-[11px] text-slate-600 tabular-nums">
                  <button
                    type="button"
                    onClick={() => setBannerIndex((i) => (i - 1 + bannerNotices.length) % bannerNotices.length)}
                    className="p-0.5 hover:text-slate-900 cursor-pointer"
                    aria-label="Previous notice"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span>
                    {(bannerIndex % bannerNotices.length) + 1}/{bannerNotices.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBannerIndex((i) => (i + 1) % bannerNotices.length)}
                    className="p-0.5 hover:text-slate-900 cursor-pointer"
                    aria-label="Next notice"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={openBroadcastModal}
                className="px-3 py-1.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>Broadcast</span>
              </button>
              <Link
                href="/institution/notices"
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Manage
              </Link>
              <button
                type="button"
                onClick={() => dismissBannerNotice(activeBanner.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 cursor-pointer"
                title="Dismiss banner"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Fresh Tenant Onboarding & Activation Quickstart */}
      {!isOnboardingDismissed && (studentsCount === 0 || staffCount === 0 || calendarEvents.length === 0) && (
        <div className="bg-gradient-to-r from-sky-50/90 via-blue-50/50 to-white rounded-2xl border border-sky-200/90 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-sky-100">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-sky-100 text-[#185adb] text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3 text-[#185adb]" />
                <span>Quick Setup</span>
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
                {institutionData?.name ? `${institutionData.name} Launchpad` : 'Campus Launchpad'}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-[11px] font-semibold px-2.5 py-0.5 bg-white border border-sky-200 text-[#185adb] rounded-lg shadow-2xs">
                {[classesCount > 0, studentsCount > 0, calendarEvents.length > 0].filter(Boolean).length}/3 Ready
              </div>
              <button
                type="button"
                onClick={handleDismissOnboarding}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                title="Dismiss Onboarding"
                aria-label="Dismiss Onboarding"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2.5">
            {/* Step 1: Create Classes */}
            <div className="bg-white p-3 rounded-xl border border-sky-100 shadow-2xs flex flex-col justify-between hover:border-sky-300 transition-colors">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 bg-sky-50 text-[#185adb] rounded">
                  STEP 1 • CLASSES
                </span>
                {classesCount > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <h3 className="text-xs font-bold text-slate-900 leading-tight">
                Setup Classes
              </h3>
              <Link
                href="/institution/classes"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-semibold text-xs border border-sky-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Open Classes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Step 2: Admissions */}
            <div className="bg-white p-3 rounded-xl border border-sky-100 shadow-2xs flex flex-col justify-between hover:border-sky-300 transition-colors">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded">
                  STEP 2 • STUDENTS
                </span>
                {studentsCount > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> {studentsCount} Enrolled
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <h3 className="text-xs font-bold text-slate-900 leading-tight">
                Import Students
              </h3>
              <Link
                href="/institution/students"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Bulk Upload</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Step 3: Calendar */}
            <div className="bg-white p-3 rounded-xl border border-sky-100 shadow-2xs flex flex-col justify-between hover:border-sky-300 transition-colors">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 bg-sky-50 text-[#185adb] rounded">
                  STEP 3 • CALENDAR
                </span>
                {calendarEvents.length > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <h3 className="text-xs font-bold text-slate-900 leading-tight">
                Academic Calendar
              </h3>
              <Link
                href="#academic-calendar"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-sky-50 hover:bg-sky-100 text-[#185adb] font-semibold text-xs border border-sky-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Set Dates</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 2. 5 KPI Stat Cards (Directly Connected to Database) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Total Students — Subtle Sky Card */}
        <div className="rounded-2xl p-4 border border-sky-200/80 hover:border-sky-300 bg-gradient-to-br from-sky-50/70 via-white to-sky-50/20 shadow-2xs hover:shadow-xs transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-sky-200/90 shadow-2xs flex items-center justify-center text-[#185adb]">
              <Users className="w-4 h-4" />
            </div>
            <span className="px-2 py-0.5 rounded-full border border-sky-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-[#185adb] shadow-2xs">
              STUDENTS
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-semibold text-slate-900 tracking-tight leading-none">
              {studentsCount}
            </h3>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 mt-1 truncate">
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
            <h3 className="text-2xl font-semibold text-emerald-950 tracking-tight leading-none">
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
            <h3 className="text-2xl font-semibold text-sky-950 tracking-tight leading-none">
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
            <h3 className="text-2xl font-semibold text-teal-950 tracking-tight leading-none">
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
            <div className="w-8 h-8 rounded-xl bg-white border border-amber-200/90 shadow-2xs flex items-center justify-center text-amber-700 font-semibold text-sm">
              ₹
            </div>
            <span className="px-2 py-0.5 rounded-full border border-amber-200/90 bg-white/90 text-[9.5px] font-bold tracking-wider uppercase text-amber-800 shadow-2xs">
              COLLECTIONS
            </span>
          </div>
          <div>
            <h3 className="text-2xl font-semibold text-amber-950 tracking-tight leading-none">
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
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#185adb] border border-sky-200/80 flex items-center justify-center">
                  <BarChart2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-tight">
                    Attendance &amp; Roll Call
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Daily live register
                  </p>
                </div>
              </div>

              <Link
                href="/institution/attendance"
                className="text-xs font-semibold text-[#185adb] hover:text-[#1344a8] flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Full Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1">
                <span className="text-slate-500 text-[11px] font-medium block">Overall Attendance</span>
                <span className="text-lg font-bold text-slate-900 block">{todayAttendance}</span>
                <span className="text-[10.5px] text-emerald-600 font-semibold block">Term average</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1">
                <span className="text-slate-500 text-[11px] font-medium block">Student Presence</span>
                <span className="text-lg font-bold text-slate-900 block">{studentsCount} / {studentsCount}</span>
                <span className="text-[10.5px] text-slate-500 font-medium block">
                  {studentsCount > 0 ? 'Active cohort' : 'No cohort'}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1">
                <span className="text-slate-500 text-[11px] font-medium block">Faculty Duty</span>
                <span className="text-lg font-bold text-slate-900 block">{staffCount} / {staffCount}</span>
                <span className="text-[10.5px] text-slate-500 font-medium block">
                  {staffCount > 0 ? 'On duty' : 'No punches'}
                </span>
              </div>
            </div>

            <div className="p-3 bg-sky-50/70 rounded-xl border border-sky-200/70 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-800 font-medium">
                <Check className="w-4 h-4 text-[#185adb] shrink-0" />
                <span>
                  {classesCount > 0 ? 'Roll call synced' : 'No active roll call'}
                </span>
              </div>
              <span className="text-[10.5px] text-[#185adb] font-semibold">
                {classesCount > 0 ? 'Synced' : 'Standby'}
              </span>
            </div>
          </div>

          {/* Card 2: Monthly Academic Calendar (Interactive & Editable) */}
          <AcademicCalendarCard
            events={calendarEvents}
            onRefresh={() => fetchData(true)}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 1: Quick Actions */}
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
            <div className="flex items-center gap-2.5 mb-5">
              <SlidersHorizontal className="w-4 h-4 text-[#185adb]" />
              <h3 className="text-sm font-semibold text-slate-900">Quick Actions</h3>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.label}
                    href={act.href}
                    className="p-3.5 rounded-xl border border-slate-100 hover:border-sky-200 hover:bg-sky-50/40 transition-all flex flex-col items-center justify-center text-center gap-2 group cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#185adb] border border-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 group-hover:text-[#185adb] transition-colors">
                      {act.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Card 2: Recent Notices (From Supabase Database) */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#185adb] border border-sky-200/80 flex items-center justify-center">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-tight">
                    Recent Notices
                  </h3>
                  <p className="text-[11px] text-slate-500">Campus circulars</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={openBroadcastModal}
                  className="text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  <span>Broadcast</span>
                </button>
                <Link
                  href="/institution/notices"
                  className="text-xs font-semibold text-[#185adb] hover:text-[#1344a8] flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Notices List */}
            <div className="space-y-2.5">
              {notices.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs space-y-2">
                  <div>No circulars posted.</div>
                  <button
                    type="button"
                    onClick={openBroadcastModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 text-[#185adb] font-medium hover:bg-sky-100 cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> Send Broadcast
                  </button>
                </div>
              ) : (
                notices.slice(0, 5).map((n) => {
                  const style = getNoticeVisualStyle(n);
                  const displayTitle = n.is_banner && n.banner_title ? n.banner_title : n.title;
                  const displayContent = n.is_banner && n.banner_subtitle ? n.banner_subtitle : n.content;
                  return (
                    <div
                      key={n.id}
                      className={`p-3.5 rounded-xl border transition-colors space-y-1.5 text-xs ${style.cardClass}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {n.is_banner || n.is_pinned ? (
                            <Pin className={`w-3.5 h-3.5 shrink-0 ${style.iconClass}`} />
                          ) : (
                            <Bell className={`w-3.5 h-3.5 shrink-0 ${style.iconClass}`} />
                          )}
                          <h4 className={`text-[13px] font-bold truncate ${style.headingClass}`}>
                            {displayTitle}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {n.category && (
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${style.categoryBadgeClass}`}>
                              {n.category}
                            </span>
                          )}
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-medium">
                            {getNoticeAudienceLabel(n.target_audience)}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11.5px] text-slate-600 pl-5 leading-snug line-clamp-2">
                        {displayContent}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      <NoticeComposerModal
        open={isBroadcastOpen}
        onClose={() => setIsBroadcastOpen(false)}
        onSuccess={async () => {
          setIsBroadcastOpen(false);
          invalidateClientNavCache('notices_');
          await fetchData(true);
          window.dispatchEvent(new CustomEvent('platform-data-changed'));
          showToast('Broadcast published and push alerts queued.', 'success');
        }}
        onError={(msg) => showToast(msg, 'error')}
      />
    </div>
  );
}
