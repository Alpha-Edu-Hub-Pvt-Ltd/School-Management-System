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
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';

const getDirectoryName = (pathname: string): string => {
  if (pathname === '/institution') return 'Institutional Dashboard';
  if (pathname.startsWith('/institution/infrastructure')) return 'Infrastructure & Rooms';
  if (pathname.startsWith('/institution/students/')) return 'Student Profile';
  if (pathname.startsWith('/institution/students')) return 'Student Admissions';
  if (pathname.startsWith('/institution/staff/')) return 'Faculty Profile';
  if (pathname.startsWith('/institution/staff')) return 'Faculty & Staff';
  if (pathname.startsWith('/institution/classes')) return 'Classes & Academic Sections';
  if (pathname.startsWith('/institution/timetable')) return 'Master Timetable';
  if (pathname.startsWith('/institution/attendance')) return 'Attendance Registers';
  if (pathname.startsWith('/institution/examinations')) return 'Examinations';
  if (pathname.startsWith('/institution/results')) return 'Academic Results';
  if (pathname.startsWith('/institution/fees')) return 'Fees & Invoicing';
  if (pathname.startsWith('/institution/support')) return 'Support & Help Desk';
  if (pathname.startsWith('/institution/payroll')) return 'Payroll & Compensation';
  if (pathname.startsWith('/institution/leaves')) return 'Leave Management';
  if (pathname.startsWith('/institution/duties')) return 'Staff Duties & Substitutions';
  if (pathname.startsWith('/institution/notices')) return 'Circulars & Notices';
  if (pathname.startsWith('/institution/reports')) return 'Analytics & Reports';
  if (pathname.startsWith('/institution/settings')) return 'Campus Settings';
  if (pathname.startsWith('/institution/assignments')) return 'Class Assignments';
  if (pathname.startsWith('/institution/payment')) return 'Institutional Fee Payment';
  return 'Campus Workspace';
};

export const InstitutionTopNav: React.FC = () => {
  const pathname = usePathname();
  const { institution } = useInstitution();
  const { user } = useRoleAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const instName = institution?.name || 'Campus Workspace';
  const instEmail = institution?.contact_email || 'admin@alphaeduhub.in';

  // Institutional Admin Context (Tenant persona for this campus workspace)
  const adminName = user.role === 'institution_admin' && user.name && user.name !== 'Super Admin'
    ? user.name
    : (institution?.name ? `${institution.name} Admin` : 'Campus Admin');
  const adminRole = 'Institutional Admin';
  const adminInitials = adminName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase())
    .join('') || 'CA';
  const adminEmail = user.role === 'institution_admin' && user.email ? user.email : instEmail;

  const formattedDate = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Global Keyboard Shortcuts (Escape to close popups)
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

  // Click-outside listeners for resilient dismissals
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setShowProfileMenu(false);
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setShowNotifications(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const directoryTitle = getDirectoryName(pathname);

  return (
    <header className="h-[70px] min-h-[70px] shrink-0 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-8 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-30">
      {/* 1. Platform Breadcrumb Navigation */}
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
        <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200/80 text-[#3e83f7] flex items-center justify-center font-bold shadow-2xs">
          <ShieldCheck className="w-4 h-4 text-[#3e83f7]" />
        </div>
        <span className="font-bold text-slate-900 tracking-tight text-sm">
          {directoryTitle}
        </span>
        <span className="text-slate-300 font-mono">/</span>
        <span className="text-[#3e83f7] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
          Campus Administration
        </span>
      </div>

      {/* 2. Right Side Context & User Controls */}
      <div className="flex items-center gap-3">
        {/* Daily Date Moved Directly into Top Header */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/80 rounded-xl text-xs font-medium text-slate-700 shadow-2xs">
          <Calendar className="w-3.5 h-3.5 text-sky-500" />
          <span>{formattedDate}</span>
        </div>

        {/* Academic Session Pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-sky-50/80 border border-sky-100 rounded-xl text-xs font-mono font-semibold text-sky-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>AY 2026 – 27</span>
        </div>

        {/* Live Multi-Tenant Database Status Badge */}
        <div className="hidden lg:flex items-center gap-2 h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-700 text-xs font-mono font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="truncate max-w-[150px] font-bold">{instName}</span>
        </div>

        {/* Global Campus Refresh Button (Next to Bell Icon) */}
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.location.reload();
            }
          }}
          title="Refresh campus records"
          className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-[#3e83f7] hover:border-sky-300 hover:bg-sky-50/50 transition-all shadow-2xs cursor-pointer group"
          aria-label="Refresh campus records"
        >
          <RefreshCw className="w-4 h-4 text-slate-500 group-hover:text-[#3e83f7] transition-all" />
        </button>

        {/* Notifications Bell */}
        <div className="relative" ref={notificationsRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="w-10 h-10 rounded-xl border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors relative"
            aria-label="Campus Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h4 className="text-xs font-semibold text-slate-900">Campus Alerts & Sync</h4>
                <button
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
                  <span className="text-[10px] font-mono text-emerald-600">● Live</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Admin Profile Pill */}
        <div className="relative" ref={profileMenuRef}>
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-2xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors shadow-2xs group"
          >
            <div className="w-7 h-7 rounded-xl bg-sky-100 flex items-center justify-center text-sky-700 font-bold text-xs shadow-3xs">
              {adminInitials}
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-slate-800 leading-tight group-hover:text-sky-700 transition-colors max-w-[130px] truncate">
                {adminName}
              </div>
              <div className="text-[10px] text-sky-600 leading-tight font-mono font-medium uppercase tracking-tight">
                {adminRole}
              </div>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 text-xs">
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
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" /> School Settings
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
