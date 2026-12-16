'use client';

import React from 'react';
import {
  LayoutDashboard,
  Building2,
  UserCheck,
  CreditCard,
  BarChart3,
  Users2,
  Settings,
  ShieldCheck,
  Headphones,
  GraduationCap,
  LogOut,
  Loader2,
  Database,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Institution } from '@/types';
import { performSecureLogout } from '@/lib/logout';
import { useRoleAuth } from '@/context/RoleAuthContext';

export type NavigationTab =
  | 'dashboard'
  | 'institutions'
  | 'onboarding'
  | 'subscriptions'
  | 'payments'
  | 'analytics'
  | 'users'
  | 'settings'
  | 'audit-logs'
  | 'support'
  | 'backups'
  | 'destructive-finance'
  | 'root-audit';

interface SidebarProps {
  currentTab: NavigationTab;
  onTabChange: (tab: NavigationTab) => void;
  pendingCount?: number;
  activeInstitution?: Institution | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onTabChange,
  pendingCount = 0,
  activeInstitution = null,
}) => {
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const { isRootOwner } = useRoleAuth();

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const operationsNav = [
    { id: 'dashboard' as NavigationTab, label: 'Platform Overview', icon: LayoutDashboard },
    { id: 'institutions' as NavigationTab, label: 'Institutions & Tenants', icon: Building2 },
    {
      id: 'onboarding' as NavigationTab,
      label: 'Tenant Onboarding',
      icon: UserCheck,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { id: 'subscriptions' as NavigationTab, label: 'Subscription Tiers', icon: GraduationCap },
    { id: 'payments' as NavigationTab, label: 'Billing & Revenue', icon: CreditCard },
  ];

  const governanceNav = [
    { id: 'users' as NavigationTab, label: 'Platform Users', icon: Users2 },
    { id: 'settings' as NavigationTab, label: 'System Health', icon: Settings },
    { id: 'audit-logs' as NavigationTab, label: 'Security & Audit Logs', icon: ShieldCheck },
    { id: 'support' as NavigationTab, label: 'Support & Tickets', icon: Headphones },
  ];

  return (
    <aside className="w-[272px] shrink-0 bg-[#F4F9FD] text-slate-700 border-r border-sky-100/90 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(14,165,233,0.03)] z-30">
      {/* 1. Fixed Signature Brand & Authority Header */}
      <div className="p-5 pb-4 border-b border-sky-100/80 shrink-0 bg-[#F4F9FD]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3e83f7] to-[#1d4ed8] shadow-xs flex items-center justify-center text-white font-bold text-base shrink-0">
            α
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                Alpha Edu Hub
              </h1>
              <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-100/80 px-1.5 py-0.5 rounded">
                v2.4
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase bg-sky-50 text-[#3e83f7] border border-sky-200/80">
                <ShieldCheck className="w-3 h-3 text-[#3e83f7]" />
                SUPER ADMIN
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Scrollable Navigation List (Isolated Scroll, Never Moves Header or Footer) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Section 1: Platform Operations */}
        <div className="space-y-1">
          <div className="px-3 pb-2 text-[10.5px] font-mono font-bold tracking-wider text-sky-800 uppercase">
            Platform Operations
          </div>
          <nav className="space-y-1">
            {operationsNav.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
                    isActive
                      ? 'bg-[#3e83f7] text-white shadow-xs shadow-sky-500/25'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0 transition-colors',
                        isActive ? 'text-white' : 'text-sky-600 group-hover:text-sky-700'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        'px-2 py-0.5 text-[10px] font-bold rounded-full',
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-sky-100 text-[#3e83f7] border border-sky-200/70'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Section 2: Governance & Controls */}
        <div className="space-y-1">
          <div className="px-3 pb-2 text-[10.5px] font-mono font-bold tracking-wider text-sky-800 uppercase">
            Governance &amp; Controls
          </div>
          <nav className="space-y-1">
            {governanceNav.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
                    isActive
                      ? 'bg-[#3e83f7] text-white shadow-xs shadow-sky-500/25'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0 transition-colors',
                        isActive ? 'text-white' : 'text-sky-600 group-hover:text-sky-700'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {isRootOwner && (
          <div className="space-y-1">
            <div className="px-3 pb-2 text-[10.5px] font-mono font-bold tracking-wider text-sky-800 uppercase">
              Root Authority
            </div>
            <nav className="space-y-1">
              {[
                { id: 'analytics' as NavigationTab, label: 'Analysis', icon: BarChart3 },
                { id: 'destructive-finance' as NavigationTab, label: 'Destructive & Finance', icon: ShieldAlert },
                { id: 'backups' as NavigationTab, label: 'Backups & Recovery', icon: Database },
                { id: 'root-audit' as NavigationTab, label: 'Root Audit Trail', icon: Lock },
              ].map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
                      isActive
                        ? 'bg-[#3e83f7] text-white shadow-xs shadow-sky-500/25'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          'w-4 h-4 shrink-0 transition-colors',
                          isActive ? 'text-white' : 'text-sky-600 group-hover:text-sky-700'
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* 3. Fixed Footer with Subtle Logout (Zero Fillers) */}
      <div className="p-4 border-t border-sky-100/80 bg-white/60 shrink-0">
        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50/80 border border-slate-200/80 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50 group"
          title="Sign out securely"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
              <span>Signing Out...</span>
            </>
          ) : (
            <>
              <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 transition-colors" />
              <span>Log Out</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
