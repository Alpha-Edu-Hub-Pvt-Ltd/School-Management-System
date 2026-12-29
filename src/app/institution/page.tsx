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
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [institutionData, setInstitutionData] = useState<any>(null);
  const [liveStats, setLiveStats] = useState<any>({
    studentCount: 0,
    staffCount: 0,
    classesCount: 0,
    todayAttendance: '0.0%',
    feeCollected: '₹0',
  });
  const [loading, setLoading] = useState(true);

  const [isOnboardingDismissed, setIsOnboardingDismissed] = useState(false);

  useEffect(() => {
    const cached = getCachedDashboardData();
    if (cached) {
      setCalendarEvents(cached.calendarEvents || []);
      setNotices(cached.notices || []);
      setInstitutionData(cached.institution || null);
      if (cached.stats) setLiveStats(cached.stats);
      setLoading(false);
    }
    if (localStorage.getItem('dismiss_institutional_onboarding') === 'true') {
      setIsOnboardingDismissed(true);
    }
  }, []);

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
        const scopeId = getDashboardScope();
        const urlInstId = urlParams?.get('institutionId') || urlParams?.get('institution_id') ||
          (scopeId !== 'default' ? scopeId : institutionData?.id || 'default');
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
    const urlInstId = getDashboardScope();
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
    { label: 'Add Student', icon: UserPlus, href: '/institution/students/onboard', iconBg: 'bg-sky-50 text-sky-600' },
    { label: 'Add Staff', icon: UserCheck, href: '/institution/staff/onboard', iconBg: 'bg-indigo-50 text-indigo-600' },
    { label: 'Timetable', icon: CalendarPlus, href: '/institution/timetable', iconBg: 'bg-violet-50 text-violet-600' },
    { label: 'Mark Attendance', icon: CheckCircle2, href: '/institution/attendance', iconBg: 'bg-emerald-50 text-emerald-600' },
    { label: 'Create Notice', icon: Megaphone, href: '/institution/notices', iconBg: 'bg-rose-50 text-rose-600' },
    { label: 'Analysis', icon: BarChart2, href: '/institution/analysis', iconBg: 'bg-amber-50 text-amber-600' },
  ];

  const studentsCount = institutionData?.student_count ?? liveStats.studentCount ?? 0;
  const staffCount = institutionData?.staff_count ?? liveStats.staffCount ?? 0;
  const classesCount = liveStats.classesCount ?? 0;
  const classContext = classesCount > 0 ? `${classesCount} Active` : 'No Classes';
  const todayAttendance = liveStats.todayAttendance || '0.0%';
  const feeCollected = liveStats.feeCollected || '₹0';
  const maxStudents = institutionData?.max_student_capacity || 0;
  const maxStaff = institutionData?.max_staff_capacity || 0;
  const studentFillPct = maxStudents > 0 ? Math.min(100, Math.round((studentsCount / maxStudents) * 100)) : 0;
  const staffFillPct = maxStaff > 0 ? Math.min(100, Math.round((staffCount / maxStaff) * 100)) : 0;

  const bannerNotices = notices.filter(
    (n) => (n.is_banner || n.is_pinned || n.priority === 'urgent' || n.priority === 'important') && !dismissedBannerIds.includes(n.id)
  );
  const activeBanner = bannerNotices.length > 0 ? bannerNotices[bannerIndex % bannerNotices.length] : null;
  const activeBannerStyle = activeBanner ? getNoticeVisualStyle(activeBanner) : null;

  return (
    <div className="space-y-6 pb-16">
      {/* Interactive Notice & Broadcast Banner */}
      {activeBanner && activeBannerStyle && (
        <div className="bg-white rounded-xl border border-rose-200/80 border-l-4 border-l-rose-500 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200/80 flex items-center justify-center shrink-0 mt-0.5">
                <Radio className="w-4 h-4 text-rose-600" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(activeBanner.is_banner || activeBanner.is_pinned) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700">
                      <Pin className="w-2.5 h-2.5 text-rose-600" /> Pinned
                    </span>
                  )}
                  {activeBanner.category && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 text-sky-700">
                      {activeBanner.category}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-50 border border-slate-200/80 text-slate-600">
                    {getNoticeAudienceLabel(activeBanner.target_audience)}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {activeBanner.is_banner && activeBanner.banner_title ? activeBanner.banner_title : activeBanner.title}
                </h3>
                <p className="text-xs text-slate-500 line-clamp-1">
                  {activeBanner.is_banner && activeBanner.banner_subtitle ? activeBanner.banner_subtitle : activeBanner.content}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
              {bannerNotices.length > 1 && (
                <div className="flex items-center gap-1 mr-1 bg-slate-50 border border-slate-200/80 rounded-lg px-1.5 py-1 text-[11px] text-slate-600 tabular-nums">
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
                className="px-3 py-1.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>Broadcast</span>
              </button>
              <Link
                href="/institution/notices"
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer transition-colors"
              >
                Manage
              </Link>
              <button
                type="button"
                onClick={() => dismissBannerNotice(activeBanner.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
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
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 text-[#185adb] text-[10px] font-semibold uppercase tracking-wider">
                <Sparkles className="w-3 h-3 text-[#185adb]" />
                <span>Setup</span>
              </span>
              <h2 className="text-xs sm:text-sm font-semibold text-slate-900 tracking-tight">
                {institutionData?.name ? `${institutionData.name} Launchpad` : 'Campus Launchpad'}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-[11px] font-semibold px-2.5 py-0.5 bg-slate-50 border border-slate-200 text-slate-700 rounded-md tabular-nums">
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
            <div className="bg-slate-50/50 p-3 rounded-xl border border-sky-100 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-sky-50 text-[#185adb] rounded">
                  STEP 1 · CLASSES
                </span>
                {classesCount > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <Link
                href="/institution/classes"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-white hover:bg-sky-50 text-[#185adb] font-semibold text-xs border border-sky-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Setup Classes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="bg-slate-50/50 p-3 rounded-xl border border-emerald-100 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded">
                  STEP 2 · STUDENTS
                </span>
                {studentsCount > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> {studentsCount} Enrolled
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <Link
                href="/institution/students"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 font-semibold text-xs border border-emerald-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Import Students</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="bg-slate-50/50 p-3 rounded-xl border border-indigo-100 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded">
                  STEP 3 · CALENDAR
                </span>
                {calendarEvents.length > 0 ? (
                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                    <Check className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </div>
              <Link
                href="#academic-calendar"
                className="mt-2 w-full py-1.5 px-3 text-center rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 font-semibold text-xs border border-indigo-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Set Dates</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 5 Crisp Colored-Accent KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Link
          href="/institution/students"
          className="bg-white rounded-xl p-4 border border-slate-200/80 border-t-2 border-t-sky-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-sky-300 transition-all flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Students
            </span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                {studentsCount}
              </h3>
              {maxStudents > 0 && (
                <span className="text-[11px] font-medium text-sky-700 tabular-nums">
                  {studentFillPct}%
                </span>
              )}
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-sky-500" style={{ width: `${maxStudents > 0 ? studentFillPct : 100}%` }} />
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 truncate">
              {maxStudents > 0 ? `Capacity ${maxStudents.toLocaleString('en-IN')}` : 'Enrolled cohort'}
            </p>
          </div>
        </Link>

        <Link
          href="/institution/staff"
          className="bg-white rounded-xl p-4 border border-slate-200/80 border-t-2 border-t-indigo-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-indigo-300 transition-all flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Faculty
            </span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                {staffCount}
              </h3>
              {maxStaff > 0 && (
                <span className="text-[11px] font-medium text-indigo-700 tabular-nums">
                  {staffFillPct}%
                </span>
              )}
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${maxStaff > 0 ? staffFillPct : 100}%` }} />
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 truncate">
              {maxStaff > 0 ? `Quota ${maxStaff.toLocaleString('en-IN')}` : 'Active team'}
            </p>
          </div>
        </Link>

        <Link
          href="/institution/classes"
          className="bg-white rounded-xl p-4 border border-slate-200/80 border-t-2 border-t-violet-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-violet-300 transition-all flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Classes
            </span>
            <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <LayoutGrid className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
              {classesCount}
            </h3>
            <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[10.5px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
              <span>{classContext}</span>
            </div>
          </div>
        </Link>

        <Link
          href="/institution/attendance"
          className="bg-white rounded-xl p-4 border border-slate-200/80 border-t-2 border-t-emerald-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-emerald-300 transition-all flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Attendance
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
              {todayAttendance}
            </h3>
            <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold">
              <span className={`w-1.5 h-1.5 rounded-full ${studentsCount > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              <span>{studentsCount > 0 ? 'Register Active' : 'Standby'}</span>
            </div>
          </div>
        </Link>

        <Link
          href="/institution/fees"
          className="col-span-2 sm:col-span-1 bg-white rounded-xl p-4 border border-slate-200/80 border-t-2 border-t-amber-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-amber-300 transition-all flex flex-col justify-between group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Fees Collected
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center text-xs font-bold">
              ₹
            </div>
          </div>
          <div className="mt-3">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
              {feeCollected}
            </h3>
            <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10.5px] font-semibold">
              <span>{studentsCount > 0 ? 'Current Term' : 'No Collections'}</span>
            </div>
          </div>
        </Link>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Compact Attendance & Roll Call Pulse */}
          <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className={`w-2 h-2 rounded-full ${classesCount > 0 ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <h3 className="text-sm font-semibold text-slate-900">
                  Attendance &amp; Roll Call
                </h3>
              </div>

              <Link
                href="/institution/attendance"
                className="text-xs font-semibold text-[#185adb] hover:text-[#1344a8] flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Open Register</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/60 space-y-1">
                <span className="text-emerald-800/80 text-[11px] font-medium block">Average Rate</span>
                <span className="text-lg font-bold text-slate-900 block tabular-nums">{todayAttendance}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-200/60 space-y-1">
                <span className="text-sky-800/80 text-[11px] font-medium block">Student Cohort</span>
                <span className="text-lg font-bold text-slate-900 block tabular-nums">{studentsCount}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/60 space-y-1">
                <span className="text-indigo-800/80 text-[11px] font-medium block">Faculty Duty</span>
                <span className="text-lg font-bold text-slate-900 block tabular-nums">{staffCount}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Monthly Academic Calendar */}
          <AcademicCalendarCard
            events={calendarEvents}
            onRefresh={() => fetchData(true)}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Card 1: Quick Actions */}
          <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Quick Actions</h3>
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <Link
                    key={act.label}
                    href={act.href}
                    className="px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 hover:border-[#185adb]/40 hover:bg-slate-50/70 transition-all flex items-center gap-2.5 group cursor-pointer"
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${act.iconBg}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-700 group-hover:text-slate-900 truncate">
                      {act.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Card 2: Recent Notices */}
          <div className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Recent Notices
              </h3>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={openBroadcastModal}
                  className="text-xs font-semibold text-white bg-[#185adb] hover:bg-[#1344a8] px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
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

            <div className="space-y-2.5">
              {notices.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs space-y-2">
                  <div>No circulars posted.</div>
                  <button
                    type="button"
                    onClick={openBroadcastModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-medium hover:bg-slate-200 cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> Send Broadcast
                  </button>
                </div>
              ) : (
                notices.slice(0, 5).map((n) => {
                  const displayTitle = n.is_banner && n.banner_title ? n.banner_title : n.title;
                  const displayContent = n.is_banner && n.banner_subtitle ? n.banner_subtitle : n.content;
                  return (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/70 hover:bg-slate-50 transition-colors space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {n.is_banner || n.is_pinned ? (
                            <Pin className="w-3.5 h-3.5 shrink-0 text-[#185adb]" />
                          ) : (
                            <Bell className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          )}
                          <h4 className="text-xs font-semibold text-slate-900 truncate">
                            {displayTitle}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {n.category && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                              {n.category}
                            </span>
                          )}
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-sky-50 border border-sky-100 text-sky-700 font-medium">
                            {getNoticeAudienceLabel(n.target_audience)}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 pl-5 leading-snug line-clamp-1">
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
