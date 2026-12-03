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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Institution } from '@/types';
import { performSecureLogout } from '@/lib/logout';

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
  | 'support';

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
    { id: 'analytics' as NavigationTab, label: 'Growth Analytics', icon: BarChart3 },
  ];

  const governanceNav = [
    { id: 'users' as NavigationTab, label: 'Platform Users', icon: Users2 },
    { id: 'settings' as NavigationTab, label: 'System Health', icon: Settings },
    { id: 'audit-logs' as NavigationTab, label: 'Security & Audit Logs', icon: ShieldCheck },
    { id: 'support' as NavigationTab, label: 'Support & Tickets', icon: Headphones },
  ];

  return (
    <aside className="w-[252px] shrink-0 bg-[#FAFBFD] text-slate-600 border-r border-slate-200/70 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none z-30">
      {/* 1. Header */}
      <div className="px-4 py-4 border-b border-slate-200/60 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3b82f6] to-[#2563eb] flex items-center justify-center text-white font-medium text-sm shrink-0 shadow-xs">
            α
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <h1 className="text-sm font-medium text-slate-800 tracking-tight leading-tight truncate">
                Alpha Edu Hub
              </h1>
              <span className="text-[10px] font-mono font-normal text-slate-400 bg-slate-100/90 px-1.5 py-0.5 rounded-md">
                v2.4
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium tracking-wide uppercase bg-sky-50/80 text-[#2563eb] border border-sky-200/60">
                <ShieldCheck className="w-2.5 h-2.5 text-[#3b82f6]" />
                Super Admin
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {/* Section 1: Platform Operations */}
        <div className="space-y-1">
          <div className="px-2.5 pb-1.5 text-[10px] font-medium tracking-wider text-slate-400 uppercase">
            Platform Operations
          </div>
          <nav className="space-y-0.5">
            {operationsNav.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-all text-left group cursor-pointer border',
                    isActive
                      ? 'bg-sky-50/90 text-[#2563eb] border-sky-200/70 font-medium'
                      : 'border-transparent text-slate-600 font-normal hover:text-slate-900 hover:bg-slate-100/70'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0 transition-colors stroke-[1.75]',
                        isActive ? 'text-[#2563eb]' : 'text-slate-400 group-hover:text-slate-600'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        'px-1.5 py-0.5 text-[10px] font-medium rounded-full',
                        isActive
                          ? 'bg-sky-100 text-[#2563eb]'
                          : 'bg-slate-100 text-slate-600'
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
          <div className="px-2.5 pb-1.5 text-[10px] font-medium tracking-wider text-slate-400 uppercase">
            Governance &amp; Controls
          </div>
          <nav className="space-y-0.5">
            {governanceNav.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onTabChange(item.id)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-all text-left group cursor-pointer border',
                    isActive
                      ? 'bg-sky-50/90 text-[#2563eb] border-sky-200/70 font-medium'
                      : 'border-transparent text-slate-600 font-normal hover:text-slate-900 hover:bg-slate-100/70'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0 transition-colors stroke-[1.75]',
                        isActive ? 'text-[#2563eb]' : 'text-slate-400 group-hover:text-slate-600'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* 3. Footer */}
      <div className="p-3.5 border-t border-slate-200/60 shrink-0">
        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white hover:bg-rose-50/70 border border-slate-200/80 hover:border-rose-200/80 text-slate-600 hover:text-rose-600 text-xs font-medium transition-all cursor-pointer disabled:opacity-50 group"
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
