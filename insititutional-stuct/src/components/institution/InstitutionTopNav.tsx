'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  Bell,
  ArrowLeftRight,
  Settings,
  Building2,
  CheckCircle2,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';

interface InstitutionTopNavProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

export const InstitutionTopNav: React.FC<InstitutionTopNavProps> = ({
  searchQuery = '',
  onSearchChange,
}) => {
  const { institution } = useInstitution();
  const { user, switchRole } = useRoleAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const instName = institution?.name || 'Apex International Academy';
  const instEmail = institution?.contact_email || 'admin@apex-international-academy.edu.in';

  // Institutional Admin Context (Tenant persona for this campus workspace)
  const isSuperAdminVisiting = user.role === 'super_admin';
  const adminName = user.role === 'institution_admin' && user.name && user.name !== 'Super Admin'
    ? user.name
    : (institution?.name ? `${institution.name} Admin` : 'Apex International Admin');
  const adminRole = 'Institutional Admin';
  const adminInitials = adminName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase())
    .join('') || 'IA';
  const adminEmail = user.role === 'institution_admin' && user.email ? user.email : instEmail;

  // Global Keyboard Shortcuts (Cmd+K to focus search, Escape to close popups)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }

      if (e.key === 'Escape') {
        searchInputRef.current?.blur();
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

  return (
    <header className="h-[70px] min-h-[70px] shrink-0 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-8 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-30">
      {/* 1. Global Search with Shortcut Pill */}
      <div className="relative w-full max-w-md">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="w-4 h-4" />
        </div>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder="Search students, staff, classes, circulars..."
          className="w-full h-10 pl-10 pr-14 py-2 text-xs bg-slate-50/80 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all shadow-2xs"
        />
        <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
          <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 bg-white border border-slate-200 rounded shadow-3xs">
            ⌘ K
          </kbd>
        </div>
      </div>

      {/* 2. Right Side Context & User Controls */}
      <div className="flex items-center gap-3">
        {/* Live Multi-Tenant Database Status Badge */}
        <div className="hidden lg:flex items-center gap-2 h-10 px-3.5 rounded-xl bg-blue-50/80 border border-blue-100 text-blue-800 text-xs font-mono font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="truncate max-w-[150px]">{instName}</span>
        </div>

        {/* Switch to Super Admin Portal CTA */}
        <Link
          href="/new-superadmin"
          className="flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-purple-700 bg-purple-50/80 hover:bg-purple-100 rounded-xl transition-colors border border-purple-200/80 shadow-2xs"
          title="Switch to New Super Admin Console"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-purple-600" />
          <span>New Super Admin</span>
        </Link>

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
                    Multi-tenant tables connected live to Supabase.
                  </p>
                  <span className="text-[10px] font-mono text-emerald-600">● Live 18ms</span>
                </div>
                <div className="py-2.5">
                  <p className="font-semibold text-slate-800">Timetable Active</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Class 10A academic schedule active for today.
                  </p>
                  <span className="text-[10px] font-mono text-slate-400">Reconciled</span>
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
            <div className="w-7 h-7 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-xs shadow-3xs">
              {adminInitials}
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-slate-800 leading-tight group-hover:text-blue-700 transition-colors max-w-[130px] truncate">
                {adminName}
              </div>
              <div className="text-[10px] text-blue-600 leading-tight font-mono font-medium uppercase tracking-tight">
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
                {isSuperAdminVisiting && (
                  <div className="mt-2 p-1.5 rounded-lg bg-purple-50 border border-purple-100 text-[10px] text-purple-700 font-mono">
                    ● Root Super Admin privileges active
                  </div>
                )}
              </div>

              <div className="py-1">
                <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                  Isolated Role Switcher
                </div>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    switchRole('super_admin');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Super Admin Console</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Root Access</span>
                </button>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    switchRole('faculty');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Faculty Workspace</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Manoj Tiwari</span>
                </button>

                <div className="border-t border-slate-100 my-1" />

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
