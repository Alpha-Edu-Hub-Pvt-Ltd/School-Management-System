'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { performSecureLogout } from '@/lib/logout';
import { cn } from '@/lib/utils';

const getDirectoryName = (pathname: string): string => {
  if (pathname === '/institution') return 'Institutional Directory';
  if (pathname.startsWith('/institution/infrastructure')) return 'Infrastructure & Rooms';
  if (pathname.startsWith('/institution/students/')) return 'Student Profile';
  if (pathname.startsWith('/institution/students')) return 'Student Admissions';
  if (pathname.startsWith('/institution/staff/onboard')) return 'Faculty Onboarding Studio';
  if (pathname.startsWith('/institution/staff/')) return 'Faculty Profile';
  if (pathname.startsWith('/institution/staff')) return 'Faculty & Staff';
  if (pathname.startsWith('/institution/classes')) return 'Classes & Sections';
  if (pathname.startsWith('/institution/timetable')) return 'Master Timetable';
  if (pathname.startsWith('/institution/attendance')) return 'Attendance Registers';
  if (pathname.startsWith('/institution/examinations')) return 'Examinations';
  if (pathname.startsWith('/institution/results')) return 'Academic Results';
  if (pathname.startsWith('/institution/fees')) return 'Fees & Invoicing';
  if (pathname.startsWith('/institution/support')) return 'Campus Support Desk';
  if (pathname.startsWith('/institution/payroll')) return 'Payroll & Compensation';
  if (pathname.startsWith('/institution/leaves')) return 'Leave Management';
  if (pathname.startsWith('/institution/duties')) return 'Staff Substitutions';
  if (pathname.startsWith('/institution/notices')) return 'Circulars & Notices';
  if (pathname.startsWith('/institution/reports')) return 'Analytics & Reports';
  if (pathname.startsWith('/institution/settings')) return 'Campus Settings';
  if (pathname.startsWith('/institution/assignments')) return 'Class Assignments';
  if (pathname.startsWith('/institution/payment')) return 'Fee Payment Portal';
  return 'Institutional Directory';
};

export const InstitutionTopNav: React.FC = () => {
  const pathname = usePathname();
  const { institution } = useInstitution();
  const { user } = useRoleAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const instName = institution?.name || 'Alpha Edu Hub';
  const instEmail = institution?.contact_email || 'admin@alphaeduhub.in';

  // Institutional Admin Context (Tenant persona for this campus workspace)
  const adminName =
    user.role === 'institution_admin' && user.name && user.name !== 'Super Admin'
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
  const adminEmail = user.role === 'institution_admin' && user.email ? user.email : instEmail;

  // Escape listener to close popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowNotifications(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  return (
    <div className="w-full select-none">
      {/* ========================================================================= */}
      {/* 1. SIGNATURE SKY-BLUE HERO BANNER WITH 3D CAMPUS ARCHITECTURAL GRAPHIC   */}
      {/* ========================================================================= */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#185adb] via-[#2f7af6] to-[#5ea1fa] text-white shadow-[0_12px_36px_rgba(24,90,219,0.18)] min-h-[175px] sm:min-h-[195px] flex flex-col justify-between p-6 sm:p-8 border border-sky-400/30">
        {/* Subtle Ambient Radial Highlight Glow */}
        <div
          className="absolute inset-0 pointer-events-none opacity-40 mix-blend-overlay"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 25%, rgba(255, 255, 255, 0.75) 0%, transparent 60%)',
          }}
        />

        {/* 3D Modern Isometric Campus Architectural Illustration (Right Half) */}
        <div className="absolute right-0 bottom-0 top-0 w-3/5 max-w-[560px] pointer-events-none select-none overflow-hidden hidden md:block">
          <svg
            className="w-full h-full object-cover object-right-bottom opacity-95"
            viewBox="0 0 560 210"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              {/* Sky Blue Architectural Gradients */}
              <linearGradient id="cloudGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.1" />
              </linearGradient>
              <linearGradient id="cloudGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#dbeafe" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="buildingGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#e0edfd" />
              </linearGradient>
              <linearGradient id="buildingSideGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#d2e5fc" />
                <stop offset="100%" stopColor="#bedaff" />
              </linearGradient>
              <linearGradient id="windowGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#1e40af" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="treeGradEmerald" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="45%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
              <linearGradient id="treeGradDark" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#065f46" />
              </linearGradient>
              <linearGradient id="groundGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#e8f3fe" stopOpacity="0.98" />
              </linearGradient>
            </defs>

            {/* Ambient Background Architectural Spheres / Clouds */}
            <circle cx="340" cy="85" r="85" fill="url(#cloudGrad1)" />
            <circle cx="430" cy="70" r="105" fill="url(#cloudGrad2)" />
            <circle cx="510" cy="95" r="75" fill="url(#cloudGrad1)" />

            {/* Distant Modern Academic Block */}
            <g opacity="0.85">
              <rect x="380" y="35" width="85" height="110" rx="3" fill="url(#buildingSideGrad)" />
              <rect x="390" y="48" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="410" y="48" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="430" y="48" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="390" y="72" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="410" y="72" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="430" y="72" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="390" y="96" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="410" y="96" width="12" height="16" rx="2" fill="url(#windowGrad)" />
              <rect x="430" y="96" width="12" height="16" rx="2" fill="url(#windowGrad)" />
            </g>

            {/* Primary Modern School Central Pavilion */}
            <g>
              {/* Main Building Body */}
              <rect x="435" y="15" width="115" height="150" rx="4" fill="url(#buildingGrad)" />
              <rect x="435" y="15" width="115" height="8" rx="2" fill="#ffffff" />
              {/* Vertical Architectural Colonnades */}
              <rect x="442" y="23" width="5" height="142" fill="#d0e3fc" />
              <rect x="468" y="23" width="5" height="142" fill="#d0e3fc" />
              <rect x="494" y="23" width="5" height="142" fill="#d0e3fc" />
              <rect x="520" y="23" width="5" height="142" fill="#d0e3fc" />

              {/* Tinted Glass Classroom Windows */}
              <rect x="449" y="32" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="475" y="32" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="501" y="32" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="527" y="32" width="16" height="22" rx="2" fill="url(#windowGrad)" />

              <rect x="449" y="62" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="475" y="62" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="501" y="62" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="527" y="62" width="16" height="22" rx="2" fill="url(#windowGrad)" />

              <rect x="449" y="92" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="475" y="92" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="501" y="92" width="16" height="22" rx="2" fill="url(#windowGrad)" />
              <rect x="527" y="92" width="16" height="22" rx="2" fill="url(#windowGrad)" />

              {/* Main Grand Entrance Portico */}
              <rect x="466" y="122" width="34" height="43" rx="3" fill="#ffffff" />
              <path d="M473 165 V133 C473 129 493 129 493 133 V165 Z" fill="#1e3a8a" opacity="0.8" />
              {/* Portico Overhang */}
              <rect x="460" y="120" width="46" height="4" rx="1.5" fill="#ffffff" />
            </g>

            {/* Tiered Foreground Landscaping & Planter Berm */}
            <path
              d="M260 210 Q320 155 420 158 T560 170 L560 210 Z"
              fill="url(#groundGrad)"
              filter="drop-shadow(0 -4px 8px rgba(15, 23, 42, 0.04))"
            />
            <path
              d="M300 210 Q370 175 460 178 T560 188 L560 210 Z"
              fill="#ffffff"
            />

            {/* Volumetric Emerald Campus Trees & Foliage */}
            {/* Tree 1: Midground Left */}
            <g>
              <rect x="330" y="130" width="6" height="35" rx="3" fill="#92400e" />
              <circle cx="333" cy="120" r="24" fill="url(#treeGradEmerald)" />
              <circle cx="320" cy="126" r="16" fill="url(#treeGradDark)" />
              <circle cx="344" cy="124" r="18" fill="url(#treeGradEmerald)" />
            </g>

            {/* Tree 2: Foreground Center Left */}
            <g>
              <rect x="375" y="145" width="7" height="35" rx="3" fill="#78350f" />
              <circle cx="378" cy="128" r="28" fill="url(#treeGradEmerald)" />
              <circle cx="362" cy="135" r="20" fill="url(#treeGradDark)" />
              <circle cx="392" cy="132" r="22" fill="url(#treeGradEmerald)" />
            </g>

            {/* Tree 3: Flanking Right */}
            <g>
              <rect x="525" y="148" width="7" height="40" rx="3" fill="#78350f" />
              <circle cx="528" cy="128" r="28" fill="url(#treeGradEmerald)" />
              <circle cx="510" cy="135" r="20" fill="url(#treeGradDark)" />
              <circle cx="544" cy="132" r="22" fill="url(#treeGradEmerald)" />
            </g>

            {/* Decorative Campus Shrubbery */}
            <circle cx="310" cy="178" r="14" fill="url(#treeGradEmerald)" />
            <circle cx="325" cy="180" r="16" fill="url(#treeGradDark)" />
            <circle cx="410" cy="176" r="16" fill="url(#treeGradEmerald)" />
            <circle cx="430" cy="178" r="18" fill="url(#treeGradDark)" />
          </svg>
        </div>

        {/* Top Bar Row Inside Banner: Brand Identity & Fast Controls */}
        <div className="relative z-10 flex items-start justify-between gap-4">
          {/* Left Title Stack */}
          <div className="max-w-xl">
            <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-black tracking-tight text-white drop-shadow-xs flex items-center gap-2">
              <span>{instName}</span>
            </h1>
            <div className="text-[11px] font-mono font-bold tracking-[0.24em] text-sky-100 uppercase mt-1">
              {directoryTitle.toUpperCase()}
            </div>
            <div className="mt-2.5 relative inline-block">
              <p
                className="text-base sm:text-lg text-white font-medium tracking-wide italic"
                style={{
                  fontFamily: '"Playfair Display", "Caveat", "Segoe Script", Georgia, serif',
                }}
              >
                Academic operations, all in one place
              </p>
              {/* Golden Accent Underline Curve */}
              <svg
                className="w-32 sm:w-40 h-2.5 text-amber-300 mt-0.5"
                viewBox="0 0 140 10"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M3 7C35 2 105 2 137 7"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Right Action Icons Inside Banner (Refresh, Notification Bell, User Avatar) */}
          <div className="relative z-20 flex items-center gap-2.5 shrink-0">
            {/* Global Campus Refresh */}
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

            {/* Notifications Bell */}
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

              {/* Notifications Dropdown */}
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

            {/* User Profile Avatar Pill */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="w-10 h-10 rounded-full bg-white text-[#185adb] font-black text-sm flex items-center justify-center shadow-md border-2 border-white/90 hover:scale-105 transition-all cursor-pointer"
                title={`${adminName} (${adminRole})`}
                aria-label="Campus Admin Profile"
              >
                {adminInitials}
              </button>

              {/* Profile Menu Dropdown */}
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

        {/* Bottom Spacer so content doesn't collide with the floating card */}
        <div className="h-6 sm:h-7" />
      </div>

      {/* ========================================================================= */}
      {/* 2. FLOATING MULTI-ACTION BAR (BEST OF BOTH DESIGNS MERGED)                 */}
      {/* ========================================================================= */}
      <div className="-mt-7 sm:-mt-8 relative z-20 mx-3 sm:mx-6">
        <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-sky-100/90 shadow-[0_8px_25px_rgba(24,90,219,0.08)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 overflow-hidden">
          {/* Tile 1: Support Desk (Replaced Quick Actions as Requested) */}
          <Link
            href="/institution/support"
            className="flex items-center justify-between p-3.5 sm:p-4 hover:bg-sky-50/50 transition-all group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                <LifeBuoy className="w-4 h-4 text-[#185adb]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors flex items-center gap-1.5">
                  <span>Support Desk</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium truncate">
                  Instant help &amp; SLA
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>

          {/* Tile 2: Upcoming Events */}
          <Link
            href="/institution/timetable"
            className="flex items-center justify-between p-3.5 sm:p-4 hover:bg-sky-50/50 transition-all group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                <Calendar className="w-4 h-4 text-[#185adb]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors flex items-center gap-1.5">
                  <span>Upcoming Events</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium truncate">
                  Academic calendar &amp; dates
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>

          {/* Tile 3: Announcements */}
          <Link
            href="/institution/notices"
            className="flex items-center justify-between p-3.5 sm:p-4 hover:bg-sky-50/50 transition-all group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                <Megaphone className="w-4 h-4 text-[#185adb]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors flex items-center gap-1.5">
                  <span>Announcements</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium truncate">
                  Circulars &amp; notice board
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>

          {/* Tile 4: View Reports (From Image 2) */}
          <Link
            href="/institution/reports"
            className="flex items-center justify-between p-3.5 sm:p-4 hover:bg-sky-50/50 transition-all group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#185adb] group-hover:scale-105 transition-transform shrink-0">
                <BarChart3 className="w-4 h-4 text-[#185adb]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-800 group-hover:text-[#185adb] transition-colors flex items-center gap-1.5">
                  <span>View Reports</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium truncate">
                  Institutional insights
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#185adb] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
          </Link>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CORE DIRECTORY NAVIGATION PILLS (FROM IMAGE 1)                        */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 mt-3.5 px-3 sm:px-6">
        <Link
          href="/institution/students"
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-white border text-xs font-bold transition-all shadow-2xs group cursor-pointer',
            pathname.startsWith('/institution/students')
              ? 'border-[#185adb] text-[#185adb] bg-sky-50/60 shadow-xs'
              : 'border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/40 text-slate-700'
          )}
        >
          <Users className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
          <span>Students</span>
        </Link>
        <Link
          href="/institution/staff"
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-white border text-xs font-bold transition-all shadow-2xs group cursor-pointer',
            pathname.startsWith('/institution/staff')
              ? 'border-[#185adb] text-[#185adb] bg-sky-50/60 shadow-xs'
              : 'border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/40 text-slate-700'
          )}
        >
          <GraduationCap className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
          <span>Faculty</span>
        </Link>
        <Link
          href="/institution/classes"
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-white border text-xs font-bold transition-all shadow-2xs group cursor-pointer',
            pathname.startsWith('/institution/classes')
              ? 'border-[#185adb] text-[#185adb] bg-sky-50/60 shadow-xs'
              : 'border-slate-200/80 hover:border-sky-300 hover:bg-sky-50/40 text-slate-700'
          )}
        >
          <LayoutGrid className="w-4 h-4 text-[#185adb] group-hover:scale-110 transition-transform shrink-0" />
          <span>Academics</span>
        </Link>
      </div>
    </div>
  );
};
