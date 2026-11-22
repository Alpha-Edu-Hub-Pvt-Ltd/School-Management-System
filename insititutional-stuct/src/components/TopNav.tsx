'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Search, Bell, CheckCircle2, Shield, User, LogOut, Building2, Check, X, ShieldCheck, ArrowRightLeft, GraduationCap } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { NavigationTab } from '@/components/Sidebar';

interface TopNavProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenNotifications?: () => void;
  onTabChange?: (tab: NavigationTab) => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  searchQuery,
  onSearchChange,
  onTabChange,
}) => {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const { info, success } = useToast();

  // 1. Non-functional requirement: Global Keyboard Shortcut Engine (Cmd+K / Ctrl+K and Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K or Ctrl+K to focus search bar
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }

      // Escape to blur and dismiss open popups
      if (e.key === 'Escape') {
        searchInputRef.current?.blur();
        setShowProfileMenu(false);
        setShowNotifications(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 2. Non-functional requirement: Click-outside listeners for resilient popup dismissal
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

  const handleMarkAllRead = () => {
    setUnreadCount(0);
    success('All platform notifications marked as read');
  };

  const handleSignOut = () => {
    setShowProfileMenu(false);
    info('Super Admin root session security checkpoint verified');
  };

  const { user, switchRole } = useRoleAuth();

  return (
    <header className="h-[70px] min-h-[70px] shrink-0 px-8 flex items-center justify-between bg-white/85 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-30">
      {/* Search Input Bar with Keyboard Focus Ref */}
      <div className="relative w-full max-w-md">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search className="w-4 h-4" />
        </div>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search institutions, tenants, or invoices..."
          className="w-full h-10 pl-10 pr-14 py-2 text-xs bg-slate-50/80 border border-slate-200/90 rounded-xl placeholder:text-slate-400 text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
        />
        <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
          <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 bg-white border border-slate-200 rounded shadow-3xs">
            ⌘ K
          </kbd>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Switch to Institutional Portal */}
        <Link
          href="/institution"
          className="flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-indigo-700 bg-indigo-50/80 hover:bg-indigo-100 rounded-xl transition-all border border-indigo-200/70 shadow-2xs"
          title="Switch to Institutional Admin portal"
        >
          <Building2 className="w-3.5 h-3.5 text-indigo-600" />
          <span className="hidden sm:inline">Institution Portal</span>
        </Link>

        {/* Switch to Teacher Portal */}
        <Link
          href="/new-teacher"
          className="hidden md:flex items-center gap-1.5 h-10 px-4 text-xs font-semibold text-emerald-700 bg-emerald-50/80 hover:bg-emerald-100 rounded-xl transition-all border border-emerald-200/70 shadow-2xs"
          title="Switch to Teacher Workspace"
        >
          <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
          <span>Teacher Portal</span>
        </Link>

        {/* Notification Bell with Outside Click Ref */}
        <div ref={notificationsRef} className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-2xs relative"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">Notifications</h4>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 ? (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> Mark read
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                    All Caught Up
                  </span>
                )}
              </div>
              <div className="divide-y divide-slate-100 text-xs py-1">
                <div className="py-2.5">
                  <p className="font-medium text-slate-800">Primary Tenant Active</p>
                  <p className="text-slate-500 text-[11px]">Apex International Academy tenant provisioned in Supabase.</p>
                  <span className="text-[10px] text-slate-400 font-mono">Just now</span>
                </div>
                <div className="py-2.5">
                  <p className="font-medium text-slate-800">Supabase Connected</p>
                  <p className="text-slate-500 text-[11px]">PostgreSQL multi-tenant database connection verified.</p>
                  <span className="text-[10px] text-emerald-600 font-mono font-semibold">Live • 22ms</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Pill with Outside Click Ref */}
        <div ref={profileMenuRef} className="relative">
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="flex items-center gap-2.5 h-10 pl-2 pr-3.5 rounded-2xl bg-white border border-slate-200/90 hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <div className="w-7 h-7 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold text-xs shadow-xs">
              {user.name.split(' ').map((n: string) => n[0]).join('')}
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-slate-800 leading-tight">
                {user.name}
              </div>
              <div className="text-[10px] text-indigo-600 leading-tight font-mono font-medium uppercase">
                {user.role.replace('_', ' ')}
              </div>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
              <div className="px-4 py-2.5 border-b border-slate-100">
                <p className="font-semibold text-slate-800">{user.name}</p>
                <p className="text-slate-400 text-[11px] truncate">{user.email}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                    <ShieldCheck className="w-2.5 h-2.5" /> CIA Enforced
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">RBAC Active</span>
                </div>
              </div>

              <div className="py-1">
                <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                  Isolated Role Switcher
                </div>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    switchRole('institution_admin');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Institution Admin</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Apex Academy</span>
                </button>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    switchRole('faculty');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Faculty Workspace</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">Manoj Tiwari</span>
                </button>

                <div className="border-t border-slate-100 my-1" />

                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onTabChange?.('audit-logs');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors font-medium"
                >
                  <Shield className="w-3.5 h-3.5 text-indigo-500" /> Security & Audit Logs
                </button>
                <button
                  onClick={handleSignOut}
                  className="w-full px-4 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors font-medium"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-500" /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

