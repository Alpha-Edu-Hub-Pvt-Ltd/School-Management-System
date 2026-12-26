'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users2,
  BookOpen,
  Calendar,
  ShieldCheck,
  Award,
  FileSpreadsheet,
  CreditCard,
  Wallet,
  CalendarDays,
  Briefcase,
  Megaphone,
  BarChart2,
  Settings,
  Building2,
  GraduationCap,
  LogOut,
  Loader2,
  LifeBuoy,
  Receipt,
  UserPlus,
  Library,
  QrCode,
  ClipboardCheck,
  FileClock,
  Crown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { performSecureLogout } from '@/lib/logout';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: string | number;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export const InstitutionSidebar: React.FC = () => {
  const pathname = usePathname();
  const { institution, stats } = useInstitution();
  const { isModuleEnabled, role, hasErpPerm } = useRoleAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const leaveEnabled = institution?.features?.leave_management !== false;
  const isAdmin = role === 'super_admin' || role === 'institution_admin';
  const showPrincipal = isModuleEnabled('principal_dashboard') && (isAdmin || hasErpPerm('principal_dashboard:view'));
  const showAdmissions = isModuleEnabled('admissions') && (isAdmin || hasErpPerm('admissions:view'));
  const showLibrary = isModuleEnabled('library') && (isAdmin || hasErpPerm('library:view'));
  const showSmartId = isModuleEnabled('smart_id') && (isAdmin || hasErpPerm('smart_id:view'));
  const showApprovals = isModuleEnabled('approval_workflows') && (isAdmin || hasErpPerm('approval_workflows:view'));

  const navSections: NavSection[] = [
    {
      title: 'CORE',
      items: [
        { label: 'Dashboard', href: '/institution', icon: LayoutDashboard },
        ...(showPrincipal ? [{ label: 'Principal Desk', href: '/institution/principal', icon: Crown }] : []),
        ...(showAdmissions ? [{ label: 'Admissions', href: '/institution/admissions', icon: UserPlus }] : []),
        { label: 'Classes', href: '/institution/classes', icon: BookOpen },
        { label: 'Students', href: '/institution/students', icon: GraduationCap, badge: stats?.studentCount },
        { label: 'Faculty', href: '/institution/staff', icon: Users2, badge: stats?.staffCount },
        { label: 'Timetable', href: '/institution/timetable', icon: Calendar },
        { label: 'Attendance', href: '/institution/attendance', icon: ShieldCheck },
      ],
    },
    {
      title: 'EXAMS & CAMPUS',
      items: [
        { label: 'Examinations', href: '/institution/examinations', icon: Award },
        { label: 'Results', href: '/institution/results', icon: FileSpreadsheet },
        ...(showLibrary ? [{ label: 'Library', href: '/institution/library', icon: Library }] : []),
        ...(showSmartId ? [{ label: 'Smart ID', href: '/institution/smart-id', icon: QrCode }] : []),
      ],
    },
    {
      title: 'OPERATIONS',
      items: [
        { label: 'Fees', href: '/institution/fees', icon: CreditCard },
        { label: 'Billing', href: '/institution/billing', icon: Receipt },
        { label: 'Payroll', href: '/institution/payroll', icon: Wallet },
        ...(leaveEnabled ? [{ label: 'Leaves', href: '/institution/leaves', icon: CalendarDays }] : []),
        { label: 'Duties', href: '/institution/duties', icon: Briefcase },
        { label: 'Notices', href: '/institution/notices', icon: Megaphone },
        { label: 'Reports', href: '/institution/reports', icon: BarChart2 },
        { label: 'Support', href: '/institution/support', icon: LifeBuoy },
      ],
    },
    ...(isAdmin || showApprovals
      ? [
          {
            title: 'GOVERNANCE',
            items: [
              ...(showApprovals ? [{ label: 'Approvals', href: '/institution/approvals', icon: ClipboardCheck }] : []),
              ...(isAdmin
                ? [
                    { label: 'Access Control', href: '/institution/access', icon: ShieldCheck },
                    { label: 'Audit Logs', href: '/institution/audit-logs', icon: FileClock },
                    { label: 'Settings', href: '/institution/settings', icon: Settings },
                  ]
                : []),
            ],
          },
        ]
      : []),
  ];

  const currentSchoolName = institution?.name || 'Loading Campus...';
  const isWhiteLabel = Boolean(institution?.features?.white_label);
  const brandTitle =
    isWhiteLabel && institution?.app_display_name?.trim()
      ? institution.app_display_name.trim()
      : isWhiteLabel && institution?.name
        ? institution.name
        : 'Alpha Edu Hub';
  const brandLogoUrl = isWhiteLabel ? institution?.logo_url || null : null;
  const brandPrimary =
    isWhiteLabel && institution?.primary_color && /^#[0-9a-fA-F]{6}$/.test(institution.primary_color)
      ? institution.primary_color
      : '#3e83f7';

  return (
    <aside className="w-[272px] shrink-0 bg-[#F4F9FD] text-slate-700 border-r border-sky-100/90 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(14,165,233,0.03)] z-20">
      {/* 1. Fixed Signature Brand & Campus Authority Header */}
      <div className="p-5 pb-3.5 border-b border-sky-100/80 shrink-0 bg-[#F4F9FD]">
        <div className="flex items-center gap-3">
          {brandLogoUrl ? (
            <img
              src={brandLogoUrl}
              alt={brandTitle}
              className="w-9 h-9 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-xs shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl shadow-xs flex items-center justify-center text-white font-bold text-base shrink-0"
              style={{ backgroundColor: brandPrimary }}
            >
              {isWhiteLabel ? brandTitle.charAt(0).toUpperCase() : 'α'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                {brandTitle}
              </h1>
              <span className="text-[10px] font-mono font-bold text-sky-700 bg-sky-100/80 px-1.5 py-0.5 rounded">
                AY 26-27
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase bg-sky-50 border border-sky-200/80"
                style={{ color: brandPrimary }}
              >
                <ShieldCheck className="w-3 h-3" style={{ color: brandPrimary }} />
                CAMPUS ADMIN
              </span>
            </div>
          </div>
        </div>

        {/* Pinned School Context */}
        <div className="mt-3">
          <div className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-sky-200/80 shadow-2xs text-xs font-bold text-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">{currentSchoolName}</span>
          </div>
        </div>
      </div>

      {/* 2. Scrollable Navigation List (Isolated Scroll, Never Moves Header or Footer) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 pb-2 text-[10.5px] font-mono font-bold tracking-wider text-sky-800 uppercase">
              {section.title}
            </div>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === '/institution'
                    ? pathname === '/institution'
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    style={isActive && isWhiteLabel ? { backgroundColor: brandPrimary } : undefined}
                    className={cn(
                      'w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
                      isActive
                        ? 'bg-[#3e83f7] text-white shadow-xs shadow-sky-500/25 font-bold'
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
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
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
