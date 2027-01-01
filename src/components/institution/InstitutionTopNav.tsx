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
  ChevronUp,
  ChevronDown,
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

const getDirectoryName = (pathname: string): string => {
  if (pathname === '/operations') return 'Operations Overview';
  if (pathname === '/institution') return 'Dashboard';
  if (pathname === '/finance') return 'Finance Overview';
  if (pathname.startsWith('/finance/tally-export')) return 'Tally & CA Export';
  if (pathname.startsWith('/finance/expenses')) return 'Expenses & Vouchers';
  if (pathname.startsWith('/finance/waivers')) return 'Fee Waivers';
  if (pathname === '/admissions') return 'Admissions Overview';
  if (pathname.startsWith('/admissions/pipeline')) return 'Enquiry Pipeline';
  if (pathname.startsWith('/admissions/seats')) return 'Seat Matrix & Docs';
  if (pathname === '/exam-controller') return 'Examination Control';
  if (pathname.startsWith('/exam-controller/hall-tickets')) return 'Hall Tickets & Seating';
  if (pathname.startsWith('/exam-controller/moderation')) return 'Marks Moderation';
  if (pathname === '/institution/students/onboard') return 'Enroll Student';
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
  if (pathname.startsWith('/institution/fees')) return 'Student Fee';
  if (pathname.startsWith('/institution/billing')) return 'Billing';
  if (pathname.startsWith('/institution/support')) return 'Support';
  if (pathname.startsWith('/institution/payroll')) return 'Staff Payroll';
  if (pathname.startsWith('/institution/leaves')) return 'Leaves';
  if (pathname.startsWith('/institution/duties')) return 'Duties';
  if (pathname.startsWith('/institution/notices')) return 'Notices';
  if (pathname.startsWith('/institution/analysis')) return 'Analysis';
  if (pathname.startsWith('/institution/grievances')) return 'Grievances & Tasks';
  if (pathname.startsWith('/operations/tasks')) return 'Tasks & Repairs';
  if (pathname.startsWith('/operations/inventory/movements')) return 'Stock-In / Out Logs';
  if (pathname.startsWith('/operations/inventory/alerts')) return 'Low-Stock & Repairs';
  if (pathname.startsWith('/operations/inventory')) return 'Assets & Stock';
  if (pathname.startsWith('/operations/library/circulation')) return 'Issue & Return';
  if (pathname.startsWith('/operations/library/audits')) return 'Clearance & Audits';
  if (pathname.startsWith('/operations/library')) return 'Catalog & OPAC';
  if (pathname.startsWith('/operations/transport/routes')) return 'Routes & Checkpoints';
  if (pathname.startsWith('/operations/transport/drivers')) return 'Drivers & Conductors';
  if (pathname.startsWith('/operations/transport/logs')) return 'Conductor Log';
  if (pathname.startsWith('/operations/transport')) return 'Buses & Live Status';
  if (pathname.startsWith('/institution/activity-logs')) return 'Activity & Logs';
  if (pathname.startsWith('/institution/settings')) return 'Settings';
  if (pathname.startsWith('/institution/assignments')) return 'Assignments';
  if (pathname.startsWith('/institution/payment')) return 'Payments';
  return 'Workspace';
};

export const InstitutionTopNav: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { institution } = useInstitution();
  const { user, isLoading: roleLoading } = useRoleAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isHeroCollapsed, setIsHeroCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('alpha_dashboard_hero_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleHeroCollapsed = () => {
    setShowNotifications(false);
    setShowProfileMenu(false);
    setIsHeroCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('alpha_dashboard_hero_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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

  const portalRoleContext =
    user?.role === 'finance' || user?.role === 'accountant'
      ? {
          portalTitle: 'Finance Department',
          roleLabel: 'Finance Officer',
          pillClass: 'text-[#0f766e] bg-teal-50 border-teal-200/80',
          iconBoxClass: 'bg-teal-50 border-teal-200/80 text-[#0f766e]',
          avatarBgClass: 'bg-teal-100 text-[#0f766e]',
          ayPillClass: 'bg-teal-50/80 border-teal-100 text-teal-800',
          iconColor: 'text-[#0f766e]',
          isDepartmentUser: true,
        }
      : user?.role === 'admissions'
      ? {
          portalTitle: 'Admissions Department',
          roleLabel: 'Admissions Officer',
          pillClass: 'text-[#4f46e5] bg-indigo-50 border-indigo-200/80',
          iconBoxClass: 'bg-indigo-50 border-indigo-200/80 text-[#4f46e5]',
          avatarBgClass: 'bg-indigo-100 text-[#4f46e5]',
          ayPillClass: 'bg-indigo-50/80 border-indigo-100 text-indigo-800',
          iconColor: 'text-[#4f46e5]',
          isDepartmentUser: true,
        }
      : user?.role === 'exam_controller'
      ? {
          portalTitle: 'Examination Cell',
          roleLabel: 'Exam Controller',
          pillClass: 'text-[#b45309] bg-amber-50 border-amber-200/80',
          iconBoxClass: 'bg-amber-50 border-amber-200/80 text-[#b45309]',
          avatarBgClass: 'bg-amber-100 text-[#b45309]',
          ayPillClass: 'bg-amber-50/80 border-amber-100 text-amber-800',
          iconColor: 'text-[#b45309]',
          isDepartmentUser: true,
        }
      : user?.role === 'operations'
      ? {
          portalTitle: 'Operations & Campus Desk',
          roleLabel: 'Operations Officer',
          pillClass: 'text-[#0284c7] bg-cyan-50 border-cyan-200/80',
          iconBoxClass: 'bg-cyan-50 border-cyan-200/80 text-[#0284c7]',
          avatarBgClass: 'bg-cyan-100 text-[#0284c7]',
          ayPillClass: 'bg-cyan-50/80 border-cyan-100 text-cyan-800',
          iconColor: 'text-[#0284c7]',
          isDepartmentUser: true,
        }
      : user?.role === 'institution_admin' || user?.role === 'super_admin'
      ? {
          portalTitle: 'Campus Administration',
          roleLabel: 'Institutional Admin',
          pillClass: 'text-[#185adb] bg-sky-50 border-sky-100',
          iconBoxClass: 'bg-sky-50 border-sky-200/80 text-[#185adb]',
          avatarBgClass: 'bg-sky-100 text-sky-700',
          ayPillClass: 'bg-sky-50/80 border-sky-100 text-sky-800',
          iconColor: 'text-sky-500',
          isDepartmentUser: false,
        }
      : {
          portalTitle: roleLoading ? 'Loading Portal' : 'Campus Portal',
          roleLabel: roleLoading ? 'Verifying...' : 'Staff',
          pillClass: 'text-slate-600 bg-slate-100 border-slate-200',
          iconBoxClass: 'bg-slate-100 border-slate-200 text-slate-600',
          avatarBgClass: 'bg-slate-200 text-slate-700',
          ayPillClass: 'bg-slate-100 border-slate-200 text-slate-700',
          iconColor: 'text-slate-500',
          isDepartmentUser: true,
        };

  // Persona Name for top-right pill
  const adminName =
    user?.name && user.name !== 'Super Admin'
      ? user.name
      : institution?.name
      ? `${institution.name} Admin`
      : 'Campus Admin';
  const adminRole = portalRoleContext.roleLabel;
  const adminInitials =
    adminName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase())
      .join('') || 'AA';
  const adminEmail = user?.email || instEmail;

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
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity,transform] duration-300 ease-out origin-top',
            isHeroCollapsed
              ? 'grid-rows-[0fr] opacity-0 -translate-y-2 pointer-events-none'
              : 'grid-rows-[1fr] opacity-100 translate-y-0'
          )}
        >
          <div
            className={cn(
              'min-h-0',
              isHeroCollapsed
                ? 'overflow-hidden pt-0 pb-0'
                : !showNotifications && !showProfileMenu
                ? 'overflow-hidden pt-6 pb-1'
                : 'overflow-visible pt-6 pb-1'
            )}
          >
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
              href="/institution/analysis"
              className="flex items-center justify-between p-3.5 hover:bg-sky-50/50 transition-all group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                  <BarChart3 className="w-4 h-4 text-[#185adb]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors">
                    Money Control
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate">
                    Analysis &amp; approvals
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
            </Link>
          </div>
        </div>
          </div>
        </div>

        {/* Centered Bulge-Out Toggle Tab below Upcoming Events | Announcements divider */}
        <div className={cn('relative z-30 flex justify-center', isHeroCollapsed ? 'mt-0' : '-mt-1.5')}>
          <button
            type="button"
            onClick={toggleHeroCollapsed}
            title={isHeroCollapsed ? 'Show dashboard header' : 'Hide dashboard header'}
            aria-label={isHeroCollapsed ? 'Show dashboard header' : 'Hide dashboard header'}
            aria-expanded={!isHeroCollapsed}
            className="group inline-flex items-center justify-center gap-1 h-5 px-4 bg-white border border-t-0 border-slate-200/90 rounded-b-xl text-slate-400 hover:text-[#185adb] hover:bg-sky-50/80 transition-all duration-200 cursor-pointer shadow-[0_4px_12px_rgba(15,23,42,0.06)]"
          >
            {isHeroCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
            )}
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SLIM 70PX HEADER (FOR ALL OTHER DIRECTORIES ACROSS THE CAMPUS APP)
  // =========================================================================
  return (
    <header className="min-h-[70px] h-auto shrink-0 border-b border-slate-200/80 bg-white/90 backdrop-blur-md px-4 sm:px-8 py-2.5 flex items-center justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)] z-20 select-none flex-wrap gap-2.5">
      {/* 1. Platform Breadcrumb Navigation */}
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
        <div className={cn('w-7 h-7 rounded-xl border flex items-center justify-center font-bold shadow-2xs', portalRoleContext.iconBoxClass)}>
          <ShieldCheck className="w-4 h-4" />
        </div>
        <span className="font-semibold text-slate-900 tracking-tight text-sm">
          {directoryTitle}
        </span>
        <span className="text-slate-300 font-mono">/</span>
        <span className={cn('font-semibold px-2.5 py-0.5 rounded-full border', portalRoleContext.pillClass)}>
          {portalRoleContext.portalTitle}
        </span>
      </div>

      {/* 2. Right Side Context & User Controls */}
      <div className="flex items-center flex-wrap gap-2 sm:gap-2.5">
        {/* Daily Date */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/80 rounded-xl text-xs font-medium text-slate-700 shadow-2xs">
          <Calendar className={cn('w-3.5 h-3.5', portalRoleContext.iconColor)} />
          <span>{formattedDate}</span>
        </div>

        {/* Admin Profile Pill */}
        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-2xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors shadow-2xs group cursor-pointer"
          >
            <div className={cn('w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shadow-3xs', portalRoleContext.avatarBgClass)}>
              {adminInitials}
            </div>
            <div className="text-left">
              <span className="text-xs font-semibold text-slate-800 transition-colors max-w-[150px] truncate block">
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
                  <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border', portalRoleContext.pillClass)}>
                    <ShieldCheck className="w-2.5 h-2.5" /> {portalRoleContext.roleLabel}
                  </span>
                </div>
              </div>

              {!portalRoleContext.isDepartmentUser && (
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
              )}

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
