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
  Server,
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
    <aside className="w-[316px] flex-shrink-0 bg-[#0B0F19] text-slate-300 border-r border-slate-800/80 flex flex-col justify-between h-screen sticky top-0 overflow-y-auto select-none">
      <div className="p-5">
        {/* Signature Brand & Role Authority Header (Flat 2-D) */}
        <div className="mb-6 pb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#3e83f7] flex items-center justify-center text-white font-bold text-base flex-shrink-0 shadow-sm shadow-blue-500/30">
              α
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h1 className="text-[15px] font-bold text-white tracking-tight leading-tight truncate">
                  Alpha Edu Hub
                </h1>
                <span className="text-[11px] font-mono text-slate-400">v2.4</span>
              </div>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tracking-wider uppercase bg-slate-800 text-sky-300 border border-slate-700">
                  <ShieldCheck className="w-3 h-3 text-[#3e83f7]" />
                  SUPER ADMIN
                </span>
                <span className="text-xs text-slate-400 font-medium">Platform Console</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 1: Platform Operations */}
        <div className="space-y-1">
          <div className="px-3 pb-2 text-[11px] font-mono font-bold tracking-wider text-slate-400 uppercase">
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
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    isActive
                      ? 'bg-[#3e83f7] text-white font-semibold shadow-sm shadow-blue-500/20'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        'px-2 py-0.5 text-xs font-bold rounded-md',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-800 text-sky-300 border border-slate-700'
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
        <div className="pt-6 space-y-1">
          <div className="px-3 pb-2 text-[11px] font-mono font-bold tracking-wider text-slate-400 uppercase">
            Governance & Controls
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
                    'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                    isActive
                      ? 'bg-[#3e83f7] text-white font-semibold shadow-sm shadow-blue-500/20'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={cn(
                        'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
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

      {/* Clean Flat 2-D Footer */}
      <div className="p-4 border-t border-slate-800/80 space-y-2">
        <div className="px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-400 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="font-medium text-slate-300">Root Governance Active</span>
        </div>

        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/50 text-rose-300 hover:text-rose-100 text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50"
          title="Sign out securely"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300" />
              <span>Signing Out...</span>
            </>
          ) : (
            <>
              <LogOut className="w-3.5 h-3.5 text-rose-300" />
              <span>Log Out</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
