'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Calendar,
  Bell,
  Settings,
  ShieldCheck,
  RefreshCw,
  LifeBuoy,
  Megaphone,
  BarChart3,
  ChevronRight,
  Users,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Sparkles,
  Search,
  BookOpen,
  X,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { performSecureLogout } from '@/lib/logout';
import { cn } from '@/lib/utils';
import ModalPortal from '@/components/ui/ModalPortal';
import { WorkspaceSwitcher } from '@/components/shared/WorkspaceSwitcher';

const getDirectoryName = (pathname: string): string => {
  if (pathname === '/institution') return 'Dashboard';
  if (pathname.startsWith('/institution/principal')) return 'Principal Desk';
  if (pathname.startsWith('/institution/admissions')) return 'Admissions';
  if (pathname.startsWith('/institution/library')) return 'Library';
  if (pathname.startsWith('/institution/smart-id')) return 'Smart ID';
  if (pathname.startsWith('/institution/access')) return 'Access Control';
  if (pathname.startsWith('/institution/approvals')) return 'Approvals';
  if (pathname.startsWith('/institution/audit-logs')) return 'Audit Logs';
  if (pathname === '/institution/students/onboard') return 'Add Students';
  if (pathname.startsWith('/institution/students/')) return 'Student Profile';
  if (pathname.startsWith('/institution/students')) return 'Students';
  if (pathname.startsWith('/institution/staff/onboard')) return 'Add Faculty';
  if (pathname.startsWith('/institution/staff/')) return 'Faculty Profile';
  if (pathname.startsWith('/institution/staff')) return 'Faculty';
  if (pathname.startsWith('/institution/classes')) return 'Classes';
  if (pathname.startsWith('/institution/timetable')) return 'Timetable';
  if (pathname.startsWith('/institution/attendance')) return 'Attendance';
  if (pathname.startsWith('/institution/examinations')) return 'Examinations';
  if (pathname.startsWith('/institution/results')) return 'Results';
  if (pathname.startsWith('/institution/fees')) return 'Fees';
  if (pathname.startsWith('/institution/billing')) return 'Billing';
  if (pathname.startsWith('/institution/support')) return 'Support';
  if (pathname.startsWith('/institution/payroll')) return 'Payroll';
  if (pathname.startsWith('/institution/leaves')) return 'Leaves';
  if (pathname.startsWith('/institution/duties')) return 'Duties';
  if (pathname.startsWith('/institution/notices')) return 'Notices';
  if (pathname.startsWith('/institution/reports')) return 'Reports';
  if (pathname.startsWith('/institution/settings')) return 'Settings';
  if (pathname.startsWith('/institution/assignments')) return 'Assignments';
  if (pathname.startsWith('/institution/payment')) return 'Payments';
  return 'Workspace';
};

export const InstitutionTopNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { institution } = useInstitution();
  const { user, workspaces, activeWorkspace, switchWorkspace } = useRoleAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Cmd/Ctrl+K Quick Search Palette
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [quickResults, setQuickResults] = useState<{ classes: any[]; students: any[]; faculty: any[] }>({
    classes: [],
    students: [],
    faculty: [],
  });
  const [searchingQuick, setSearchingQuick] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const instName = institution?.name || 'Alpha Edu Hub';
  const instEmail = institution?.contact_email || 'admin@alphaeduhub.in';

  // Institutional Admin Context (Tenant persona for this campus workspace)
  const adminName =
    user?.role === 'institution_admin' && user.name && user.name !== 'Super Admin'
      ? user.name
      : institution?.name
      ? `${institution.name} Admin`
      : 'Campus Admin';
  const adminRole = 'Institutional Admin';
  const adminInitials =
    adminName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase())
      .join('') || 'AA';
  const adminEmail = user?.role === 'institution_admin' && user.email ? user.email : instEmail;

  const formattedDate = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Cmd/Ctrl+K & Escape keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowNotifications(false);
        setShowQuickSearch(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!showQuickSearch) return;
    setTimeout(() => quickInputRef.current?.focus(), 20);
    const timer = setTimeout(async () => {
      try {
        setSearchingQuick(true);
        const res = await fetch(`/api/institution/search?q=${encodeURIComponent(quickQuery)}`);
        const data = await res.json();
        if (data.success) {
          setQuickResults({
            classes: data.classes || [],
            students: data.students || [],
            faculty: data.faculty || [],
          });
        }
      } catch {
      } finally {
        setSearchingQuick(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [showQuickSearch, quickQuery]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      setTimeout(() => {
        setIsRefreshing(false);
        window.location.reload();
      }, 350);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const directoryTitle = getDirectoryName(pathname);
  const isDashboard = pathname === '/institution';
  const isWhiteLabel = Boolean(institution?.features?.white_label);
  const heroTitle =
    isWhiteLabel && institution?.app_display_name?.trim()
      ? institution.app_display_name.trim()
      : instName;
  const heroTagline =
    isWhiteLabel && institution?.tagline?.trim()
      ? institution.tagline.trim()
      : 'Campus Operations Hub';
  const brandPrimary =
    isWhiteLabel &&
    institution?.primary_color &&
    /^#[0-9a-fA-F]{6}$/.test(institution.primary_color)
      ? institution.primary_color
      : null;

  // =========================================================================
  // 1. DASHBOARD HERO BANNER (ONLY ON MAIN DASHBOARD: /institution)
  // =========================================================================
  if (isDashboard) {
    return (
      <div className="w-full select-none">
        {/* Clean Hero Banner */}
        <div
          style={
            brandPrimary
              ? { background: `linear-gradient(120deg, ${brandPrimary}, #0f172a)` }
              : undefined
          }
          className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1652cc] via-[#256ef0] to-[#4b91fa] text-white shadow-[0_10px_28px_rgba(24,90,219,0.16)] min-h-[136px] sm:min-h-[146px] flex flex-col justify-between px-6 py-5 sm:px-7 sm:py-6 border border-blue-400/35"
        >
          {/* Top Bar Row: Identity & Controls */}
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="max-w-xl">
              <div className="text-[10.5px] font-semibold tracking-[0.2em] text-sky-100/90 uppercase">
                INSTITUTIONAL DIRECTORY
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5 truncate">
                {heroTitle}
              </h1>
              <p className="text-xs sm:text-[13px] text-sky-100/95 font-medium mt-1">
                {heroTagline}
              </p>
            </div>

            {/* Right Controls Inside Hero */}
            <div className="relative z-20 flex items-center gap-2.5 shrink-0">
              <WorkspaceSwitcher
                workspaces={workspaces}
                activeWorkspace={activeWorkspace}
                onSwitch={switchWorkspace}
                className="hidden sm:block"
              />
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh campus records"
                className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/40 flex items-center justify-center text-white transition-all shadow-2xs cursor-pointer group"
                aria-label="Refresh campus records"
              >
                <RefreshCw
                  className={cn(
                    'w-4 h-4 text-white transition-transform duration-500',
                    isRefreshing && 'animate-spin'
                  )}
                />
              </button>

              {/* Notification Bell */}
              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/40 flex items-center justify-center text-white transition-all shadow-2xs relative cursor-pointer"
                  aria-label="Campus Notifications"
                >
                  <Bell className="w-4 h-4 text-white" />
                  {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-3 w-80 bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-4 z-50 text-slate-800 animate-in fade-in zoom-in-95 duration-150">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h4 className="text-xs font-bold text-slate-900">Campus Alerts &amp; Sync</h4>
                      <button
                        onClick={() => setUnreadCount(0)}
                        className="text-[10px] font-bold text-[#185adb] hover:underline"
                      >
                        Mark read
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100 text-xs py-1">
                      <div className="py-2.5">
                        <p className="font-bold text-slate-900">Database Synced</p>
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          Multi-tenant workspace connected live.
                        </p>
                        <span className="text-[10px] font-mono text-emerald-600 font-bold">
                          ● Operational
                        </span>
                      </div>
                      <div className="py-2.5">
                        <p className="font-bold text-slate-900">Academic Session Active</p>
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          Academic Year 2026 – 2027 roster loaded.
                        </p>
                        <span className="text-[10px] font-mono text-[#185adb] font-bold">
                          AY 26-27
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* User Avatar */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className="w-10 h-10 rounded-full bg-white text-[#185adb] font-semibold text-sm flex items-center justify-center shadow-md border-2 border-white/90 hover:scale-105 transition-all cursor-pointer"
                  title={`${adminName} (${adminRole})`}
                  aria-label="Campus Admin Profile"
                >
                  {adminInitials}
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 mt-3 w-64 bg-white border border-slate-200/90 rounded-2xl shadow-2xl py-2 z-50 text-xs text-slate-800 animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-4 py-3 border-b border-slate-100">
                      <p className="font-bold text-slate-900 truncate">{adminName}</p>
                      <p className="text-slate-400 text-[11px] truncate mt-0.5">{adminEmail}</p>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/80">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" /> Campus Admin
                        </span>
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        href="/institution/settings"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full px-4 py-2.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-semibold transition-colors"
                      >
                        <Settings className="w-4 h-4 text-slate-400" />
                        <span>Campus Settings</span>
                      </Link>
                      <Link
                        href="/institution/support"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full px-4 py-2.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-semibold transition-colors"
                      >
                        <LifeBuoy className="w-4 h-4 text-slate-400" />
                        <span>Support &amp; SLA Desk</span>
                      </Link>
                    </div>

                    <div className="p-2 border-t border-slate-100">
                      <button
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{isLoggingOut ? 'Signing out...' : 'Log Out'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="h-4 sm:h-5" />
        </div>

        {/* Floating 4-Tile Action Bar */}
        <div className="-mt-6 relative z-20 mx-3 sm:mx-5">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_6px_20px_rgba(15,23,42,0.06)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/70 overflow-hidden">
            <Link
              href="/institution/support"
              className="flex items-center justify-between p-3.5 hover:bg-sky-50/50 transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                  <LifeBuoy className="w-4 h-4 text-[#185adb]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors">
                    Support Desk
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    Help &amp; SLA
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </Link>

            <Link
              href="/institution#academic-calendar"
              className="flex items-center justify-between p-3.5 hover:bg-sky-50/50 transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                  <Calendar className="w-4 h-4 text-[#185adb]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors">
                    Upcoming Events
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    Academic calendar
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </Link>

            <Link
              href="/institution/notices"
              className="flex items-center justify-between p-3.5 hover:bg-sky-50/50 transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                  <Megaphone className="w-4 h-4 text-[#185adb]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors">
                    Announcements
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    Notice board
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </Link>

            <Link
              href="/institution/reports"
              className="flex items-center justify-between p-3.5 hover:bg-sky-50/50 transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                  <BarChart3 className="w-4 h-4 text-[#185adb]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors">
                    View Reports
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    Campus analytics
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </Link>
          </div>
        </div>

        {/* Directory Category Navigation Pills */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 mt-3 px-3 sm:px-5">
          <Link
            href="/institution/students"
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/40 text-xs font-bold text-slate-700 transition-all shadow-2xs group cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
            <span>Students</span>
          </Link>
          <Link
            href="/institution/staff"
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/40 text-xs font-bold text-slate-700 transition-all shadow-2xs group cursor-pointer"
          >
            <GraduationCap className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
            <span>Faculty</span>
          </Link>
          <Link
            href="/institution/classes"
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white border border-slate-200/90 hover:border-sky-300 hover:bg-sky-50/40 text-xs font-bold text-slate-700 transition-all shadow-2xs group cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
            <span>Academics</span>
          </Link>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SLIM 70PX HEADER (FOR ALL OTHER DIRECTORIES ACROSS THE CAMPUS APP)
  // =========================================================================
  return (
    <header className="min-h-[70px] h-auto shrink-0 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-8 py-2.5 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-20 select-none flex-wrap gap-2.5">
      {/* 1. Platform Breadcrumb Navigation */}
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
        <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200/80 text-[#185adb] flex items-center justify-center font-bold shadow-2xs">
          <ShieldCheck className="w-4 h-4 text-[#185adb]" />
        </div>
        <span className="font-semibold text-slate-900 tracking-tight text-sm">
          {directoryTitle}
        </span>
        <span className="text-slate-300 font-mono">/</span>
        <span className="text-[#185adb] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
          Campus Administration
        </span>
      </div>

      {/* 2. Right Side Context & User Controls */}
      <div className="flex items-center flex-wrap gap-2 sm:gap-2.5">
        {/* Daily Date */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/80 rounded-xl text-xs font-medium text-slate-700 shadow-2xs">
          <Calendar className="w-3.5 h-3.5 text-sky-500" />
          <span>{formattedDate}</span>
        </div>

        {/* Academic Session Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-sky-50/80 border border-sky-100 rounded-xl text-xs font-mono font-semibold text-sky-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>AY 2026 – 27</span>
        </div>

        {/* School Name Status Badge */}
        <div className="hidden lg:flex items-center gap-2 h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700 text-xs font-mono font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="truncate max-w-[150px] font-bold">{instName}</span>
        </div>

        {/* Global Campus Refresh Button (Next to Bell Icon) */}
        <button
          type="button"
          onClick={handleRefresh}
          title="Refresh campus records"
          className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-[#185adb] hover:border-sky-300 hover:bg-sky-50/50 transition-all shadow-2xs cursor-pointer group"
          aria-label="Refresh campus records"
        >
          <RefreshCw
            className={cn(
              'w-4 h-4 text-slate-500 group-hover:text-[#185adb] transition-all',
              isRefreshing && 'animate-spin'
            )}
          />
        </button>

        {/* Notifications Bell */}
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="w-10 h-10 rounded-xl border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors relative cursor-pointer"
            aria-label="Campus Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900">Campus Alerts &amp; Sync</h4>
                <button
                  type="button"
                  onClick={() => setUnreadCount(0)}
                  className="text-[10px] font-medium text-blue-600 hover:underline"
                >
                  Mark read
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs py-1">
                <div className="py-2.5">
                  <p className="font-semibold text-slate-800">Database Synced</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Multi-tenant workspace connected live.
                  </p>
                  <span className="text-[10px] font-mono text-emerald-600 font-bold">● Live</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Admin Profile Pill */}
        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-2xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors shadow-2xs group cursor-pointer"
          >
            <div className="w-7 h-7 rounded-xl bg-sky-100 flex items-center justify-center text-sky-700 font-bold text-xs shadow-3xs">
              {adminInitials}
            </div>
            <div className="text-left">
              <span className="text-xs font-semibold text-slate-800 group-hover:text-sky-700 transition-colors max-w-[150px] truncate block">
                {adminName}
              </span>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 py-2.5 border-b border-slate-100">
                <p className="font-semibold text-slate-800 truncate">{adminName}</p>
                <p className="text-slate-400 text-[11px] truncate">{adminEmail}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                    <ShieldCheck className="w-2.5 h-2.5" /> Campus Admin
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">Tenant Scoped</span>
                </div>
              </div>

              <div className="py-1">
                <Link
                  href="/institution/settings"
                  onClick={() => setShowProfileMenu(false)}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" /> School Settings
                </Link>
                <Link
                  href="/institution/support"
                  onClick={() => setShowProfileMenu(false)}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium transition-colors"
                >
                  <LifeBuoy className="w-3.5 h-3.5 text-slate-400" /> Support Desk
                </Link>
              </div>

              <div className="p-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isLoggingOut ? 'Signing out...' : 'Log Out'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cmd/Ctrl+K Quick Search Palette */}
      {showQuickSearch && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[85] bg-slate-950/50 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
            onClick={() => setShowQuickSearch(false)}
          >
            <div
              className="bg-white rounded-2xl w-full max-w-xl border border-slate-200 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={quickInputRef}
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search classes, students, faculty..."
                className="flex-1 text-xs text-slate-900 bg-transparent outline-none"
              />
              {searchingQuick && <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#185adb]" />}
              <button
                type="button"
                onClick={() => setShowQuickSearch(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {quickResults.classes.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">Classes</div>
                  {quickResults.classes.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setShowQuickSearch(false);
                        router.push(`/institution/classes?classId=${c.id}`);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-sky-50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-900">
                        <BookOpen className="w-3.5 h-3.5 text-[#185adb]" />
                        {c.class_label || `${c.class_grade}-${c.section}`}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {c.room_number ? `Room ${c.room_number}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {quickResults.students.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">Students</div>
                  {quickResults.students.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setShowQuickSearch(false);
                        router.push(`/institution/students/${s.id}`);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-sky-50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-900">
                        <Users className="w-3.5 h-3.5 text-emerald-600" />
                        {s.full_name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {s.student_code}{s.class_grade ? ` • ${s.class_grade}-${s.section}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {quickResults.faculty.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">Faculty</div>
                  {quickResults.faculty.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setShowQuickSearch(false);
                        router.push(`/institution/staff/${f.id}`);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-sky-50 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-semibold text-slate-900">
                        <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
                        {f.full_name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {f.staff_code} • {f.designation}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {quickResults.classes.length === 0 &&
                quickResults.students.length === 0 &&
                quickResults.faculty.length === 0 && (
                  <div className="py-10 text-center text-slate-400">No matches</div>
                )}
            </div>
          </div>
          </div>
        </ModalPortal>
      )}
    </header>
  );
};
