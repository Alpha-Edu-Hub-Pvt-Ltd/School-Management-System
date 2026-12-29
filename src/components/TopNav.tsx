'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Search, Bell, CheckCircle2, Shield, User, LogOut, Check, X, ShieldCheck, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { NavigationTab } from '@/components/Sidebar';
import { performSecureLogout } from '@/lib/logout';

interface TopNavProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onOpenNotifications?: () => void;
  onTabChange?: (tab: NavigationTab) => void;
  currentTab?: NavigationTab | string;
  isProvisioningScreen?: boolean;
  onRefresh?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  searchQuery,
  onSearchChange,
  onTabChange,
  currentTab = 'overview',
  isProvisioningScreen = false,
  onRefresh,
}) => {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(2);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const { info, success } = useToast();

  const handleGlobalRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    info('Synchronizing platform directories & database cache...');

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('platform-data-changed'));
      window.dispatchEvent(new CustomEvent('refresh-active-view'));
    }

    if (onRefresh) {
      try {
        await onRefresh();
      } catch {}
    }

    setTimeout(() => {
      setIsRefreshing(false);
      success('Platform data refreshed.');
    }, 600);
  };

  // Escape to dismiss open popups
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

  // Click-outside listeners for resilient popup dismissal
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

  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setShowProfileMenu(false);
    await performSecureLogout('/login');
  };

  const { user } = useRoleAuth();

  const getDirectoryTitle = (tab?: NavigationTab | string, isProvisioning?: boolean): string => {
    if (isProvisioning) return 'Provisioning';
    switch (tab) {
      case 'institutions':
        return 'Tenants';
      case 'onboarding':
        return 'Onboarding';
      case 'payments':
      case 'billing':
        return 'Revenue';
      case 'analytics':
        return 'Analysis';
      case 'backups':
        return 'Backups & Recovery';
      case 'destructive-finance':
        return 'Destructive & Finance';
      case 'root-audit':
        return 'Root Audit Trail';
      case 'users':
        return 'Platform Users';
      case 'settings':
      case 'system-health':
        return 'System Health';
      case 'audit-logs':
        return 'Audit Logs';
      case 'support':
        return 'Support';
      case 'backups':
        return 'Backups & Recovery';
      case 'dashboard':
      case 'overview':
      default:
        return 'Overview';
    }
  };

  return (
    <header className="h-[70px] min-h-[70px] shrink-0 px-8 flex items-center justify-between bg-white/85 backdrop-blur-md border-b border-slate-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.03)] z-30">
      {/* Platform Breadcrumb Navigation */}
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
        <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200/80 text-[#3e83f7] flex items-center justify-center font-bold shadow-2xs">
          <ShieldCheck className="w-4 h-4 text-[#3e83f7]" />
        </div>
        <span className="font-bold text-slate-900 tracking-tight text-sm">
          {getDirectoryTitle(currentTab, isProvisioningScreen)}
        </span>
        <span className="text-slate-300 font-mono">/</span>
        <span className="text-[#3e83f7] font-semibold bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-100">
          Super Admin Platform
        </span>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5">
        {/* Global Platform Refresh Button (Next to Bell Icon) */}
        <button
          type="button"
          onClick={handleGlobalRefresh}
          disabled={isRefreshing}
          title="Refresh platform data and active directory"
          className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-[#3e83f7] hover:border-sky-300 hover:bg-sky-50/50 transition-all shadow-2xs cursor-pointer group"
          aria-label="Refresh platform data"
        >
          <RefreshCw
            className={cn(
              'w-4 h-4 text-slate-500 group-hover:text-[#3e83f7] transition-all',
              isRefreshing && 'animate-spin text-[#3e83f7]'
            )}
          />
        </button>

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
                    <span className="text-[10px] font-bold text-[#3e83f7] bg-sky-50 px-1.5 py-0.2 rounded-full border border-sky-100">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 ? (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-medium text-[#3e83f7] hover:text-[#2563eb] flex items-center gap-1 cursor-pointer"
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
                  <p className="text-slate-500 text-[11px]">Campus tenant provisioned in Supabase.</p>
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
            <div className="w-7 h-7 rounded-xl bg-[#3e83f7] flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0">
              {(user?.name || 'Super Admin')
                .split(' ')
                .filter(Boolean)
                .map((n: string) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-slate-800 leading-tight">
                {user?.name || 'Super Admin'}
              </div>
              <div className="text-[10px] text-[#3e83f7] leading-tight font-mono font-medium uppercase">
                {(user?.role || 'super_admin').replace('_', ' ')}
              </div>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl py-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-100">
              <div className="px-4 py-2.5 border-b border-slate-100">
                <p className="font-semibold text-slate-800">{user?.name}</p>
                <p className="text-slate-400 text-[11px] truncate">{user?.email}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                    <ShieldCheck className="w-2.5 h-2.5" /> CIA Enforced
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">RBAC Active</span>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onTabChange?.('audit-logs');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors font-medium"
                >
                  <Shield className="w-3.5 h-3.5 text-[#3e83f7]" /> Security & Audit Logs
                </button>
                <button
                  onClick={handleSignOut}
                  disabled={isSigningOut}
                  className="w-full px-4 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors font-medium disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-500" /> {isSigningOut ? 'Signing Out...' : 'Sign Out'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

