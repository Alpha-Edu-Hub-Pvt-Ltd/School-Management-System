'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
  Briefcase,
  Megaphone,
  BarChart2,
  Settings,
  GraduationCap,
  LogOut,
  Loader2,
  Receipt,
  BadgePercent,
  FileCheck2,
  UserCheck,
  Ticket,
  ClipboardCheck,
  UserPlus,
  MessageSquareWarning,
  Bus,
  Route,
  Activity,
  Package,
  AlertTriangle,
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
  exact?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface SidebarTheme {
  asideBg: string;
  border: string;
  headerBg: string;
  badgeLabel: string;
  accentHex: string;
  ayBadge: string;
  pillClass: string;
  pillIconClass: string;
  sectionLabel: string;
  activeNav: string;
  iconDefault: string;
  iconBadge: string;
}

function getSidebarTheme(role?: string, brandPrimary?: string, isWhiteLabel?: boolean): SidebarTheme {
  if (role === 'finance' || role === 'accountant') {
    return {
      asideBg: 'bg-[#F2FBF9]',
      border: 'border-teal-100/90',
      headerBg: 'bg-[#F2FBF9]',
      badgeLabel: 'FINANCE DESK',
      accentHex: '#0f766e',
      ayBadge: 'text-teal-800 bg-teal-100/80',
      pillClass: 'bg-teal-50 border-teal-200/80 text-[#0f766e]',
      pillIconClass: 'text-[#0f766e]',
      sectionLabel: 'text-teal-800/80',
      activeNav: 'bg-[#0f766e] text-white shadow-xs shadow-teal-600/20 font-semibold',
      iconDefault: 'text-teal-600 group-hover:text-teal-700',
      iconBadge: 'bg-teal-100 text-[#0f766e] border border-teal-200/70',
    };
  }
  if (role === 'admissions') {
    return {
      asideBg: 'bg-[#F5F6FF]',
      border: 'border-indigo-100/90',
      headerBg: 'bg-[#F5F6FF]',
      badgeLabel: 'ADMISSIONS DESK',
      accentHex: '#4f46e5',
      ayBadge: 'text-indigo-800 bg-indigo-100/80',
      pillClass: 'bg-indigo-50 border-indigo-200/80 text-[#4f46e5]',
      pillIconClass: 'text-[#4f46e5]',
      sectionLabel: 'text-indigo-900/75',
      activeNav: 'bg-[#4f46e5] text-white shadow-xs shadow-indigo-600/20 font-semibold',
      iconDefault: 'text-indigo-600 group-hover:text-indigo-700',
      iconBadge: 'bg-indigo-100 text-[#4f46e5] border border-indigo-200/70',
    };
  }
  if (role === 'exam_controller') {
    return {
      asideBg: 'bg-[#FDF9F2]',
      border: 'border-amber-100/90',
      headerBg: 'bg-[#FDF9F2]',
      badgeLabel: 'EXAM CONTROLLER',
      accentHex: '#b45309',
      ayBadge: 'text-amber-900 bg-amber-100/80',
      pillClass: 'bg-amber-50 border-amber-200/80 text-[#b45309]',
      pillIconClass: 'text-[#b45309]',
      sectionLabel: 'text-amber-900/75',
      activeNav: 'bg-[#b45309] text-white shadow-xs shadow-amber-600/20 font-semibold',
      iconDefault: 'text-amber-700 group-hover:text-amber-800',
      iconBadge: 'bg-amber-100 text-[#b45309] border border-amber-200/70',
    };
  }

  if (role === 'operations') {
    return {
      asideBg: 'bg-[#F0F9FF]',
      border: 'border-cyan-100/90',
      headerBg: 'bg-[#F0F9FF]',
      badgeLabel: 'OPERATIONS DESK',
      accentHex: '#0284c7',
      ayBadge: 'text-cyan-800 bg-cyan-100/80',
      pillClass: 'bg-cyan-50 border-cyan-200/80 text-[#0284c7]',
      pillIconClass: 'text-[#0284c7]',
      sectionLabel: 'text-cyan-900/75',
      activeNav: 'bg-[#0284c7] text-white shadow-xs shadow-cyan-600/20 font-semibold',
      iconDefault: 'text-cyan-700 group-hover:text-cyan-800',
      iconBadge: 'bg-cyan-100 text-[#0284c7] border border-cyan-200/70',
    };
  }
  if (role === 'institution_admin' || role === 'super_admin') {
    return {
      asideBg: 'bg-[#F4F9FD]',
      border: 'border-sky-100/90',
      headerBg: 'bg-[#F4F9FD]',
      badgeLabel: 'CAMPUS ADMIN',
      accentHex: isWhiteLabel && brandPrimary ? brandPrimary : '#3e83f7',
      ayBadge: 'text-sky-700 bg-sky-100/80',
      pillClass: 'bg-sky-50 border-sky-200/80 text-[#3e83f7]',
      pillIconClass: 'text-[#3e83f7]',
      sectionLabel: 'text-sky-800',
      activeNav: 'bg-[#3e83f7] text-white shadow-xs shadow-sky-500/25 font-bold',
      iconDefault: 'text-sky-600 group-hover:text-sky-700',
      iconBadge: 'bg-sky-100 text-[#3e83f7] border border-sky-200/70',
    };
  }

  return {
    asideBg: 'bg-slate-50/70',
    border: 'border-slate-200/80',
    headerBg: 'bg-slate-50/70',
    badgeLabel: 'PORTAL',
    accentHex: '#475569',
    ayBadge: 'text-slate-600 bg-slate-200/70',
    pillClass: 'bg-slate-100 border-slate-200 text-slate-600',
    pillIconClass: 'text-slate-500',
    sectionLabel: 'text-slate-500',
    activeNav: 'bg-slate-800 text-white font-semibold',
    iconDefault: 'text-slate-500 group-hover:text-slate-700',
    iconBadge: 'bg-slate-100 text-slate-600 border border-slate-200',
  };
}

export const InstitutionSidebar: React.FC = () => {
  const pathname = usePathname();
  const { institution, stats } = useInstitution();
  const { user, isLoading: roleLoading } = useRoleAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const role = user?.role;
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

  const theme = getSidebarTheme(role, brandPrimary, isWhiteLabel);
  const useCustomBrandBg = isWhiteLabel && (!role || role === 'institution_admin' || role === 'super_admin');

  let navSections: NavSection[] = [];

  if (role === 'finance' || role === 'accountant') {
    navSections = [
      {
        title: 'FINANCE DESK',
        items: [
          { label: 'Dashboard', href: '/finance', icon: LayoutDashboard, exact: true },
          { label: 'Expenses & Vouchers', href: '/finance/expenses', icon: Receipt },
          { label: 'Fee Waivers', href: '/finance/waivers', icon: BadgePercent },
        ],
      },
      {
        title: 'LEDGER & PAYROLL',
        items: [
          { label: 'Fees', href: '/institution/fees', icon: CreditCard },
          { label: 'Payroll', href: '/institution/payroll', icon: Wallet },
          { label: 'Tally & CA Export', href: '/finance/tally-export', icon: FileSpreadsheet },
          { label: 'Billing', href: '/institution/billing', icon: FileCheck2 },
          { label: 'Grievances', href: '/institution/grievances', icon: MessageSquareWarning },
        ],
      },
      ...(role === 'finance'
        ? [
            {
              title: 'DIRECTORY',
              items: [
                {
                  label: 'Students',
                  href: '/institution/students',
                  icon: GraduationCap,
                  badge: stats?.studentCount,
                },
              ],
            },
          ]
        : []),
    ];
  } else if (role === 'admissions') {
    navSections = [
      {
        title: 'ADMISSIONS',
        items: [
          { label: 'Dashboard', href: '/admissions', icon: LayoutDashboard, exact: true },
          { label: 'Enquiry Pipeline', href: '/admissions/pipeline', icon: UserCheck },
          { label: 'Seat Matrix & Docs', href: '/admissions/seats', icon: FileCheck2 },
        ],
      },
      {
        title: 'CAMPUS ROSTER',
        items: [
          { label: 'Students', href: '/institution/students', icon: GraduationCap, badge: stats?.studentCount, exact: true },
          { label: 'Enroll Student', href: '/institution/students/onboard', icon: UserPlus },
          { label: 'Classes', href: '/institution/classes', icon: BookOpen },
        ],
      },
    ];
  } else if (role === 'exam_controller') {
    navSections = [
      {
        title: 'EXAMINATION CELL',
        items: [
          { label: 'Dashboard', href: '/exam-controller', icon: LayoutDashboard, exact: true },
          { label: 'Hall Tickets & Seating', href: '/exam-controller/hall-tickets', icon: Ticket },
          { label: 'Marks Moderation', href: '/exam-controller/moderation', icon: ClipboardCheck },
        ],
      },
      {
        title: 'SHARED DIRECTORIES',
        items: [
          { label: 'Examinations', href: '/institution/examinations', icon: Award },
          { label: 'Results', href: '/institution/results', icon: FileSpreadsheet },
          { label: 'Duties', href: '/institution/duties', icon: Briefcase },
          { label: 'Students', href: '/institution/students', icon: GraduationCap, badge: stats?.studentCount },
          { label: 'Classes', href: '/institution/classes', icon: BookOpen },
          { label: 'Grievances', href: '/institution/grievances', icon: MessageSquareWarning },
        ],
      },
    ];
  } else if (role === 'operations') {
    navSections = [
      {
        title: 'OPERATIONS DESK',
        items: [
          { label: 'Dashboard', href: '/operations', icon: LayoutDashboard, exact: true },
          { label: 'Tasks & Repairs', href: '/operations/tasks', icon: ClipboardCheck },
          { label: 'Grievances', href: '/institution/grievances', icon: MessageSquareWarning },
          { label: 'Notices', href: '/institution/notices', icon: Megaphone },
        ],
      },
      {
        title: 'LIBRARY & LMS',
        items: [
          { label: 'Catalog & OPAC', href: '/operations/library', icon: BookOpen, exact: true },
          { label: 'Issue & Return', href: '/operations/library/circulation', icon: ClipboardCheck },
          { label: 'Clearance & Audits', href: '/operations/library/audits', icon: ShieldCheck },
        ],
      },
      {
        title: 'INVENTORY & ASSETS',
        items: [
          { label: 'Assets & Stock', href: '/operations/inventory', icon: Package, exact: true },
          { label: 'Stock-In / Out Logs', href: '/operations/inventory/movements', icon: Activity },
          { label: 'Low-Stock & Repairs', href: '/operations/inventory/alerts', icon: AlertTriangle },
        ],
      },
      {
        title: 'TRANSPORT & FLEET',
        items: [
          { label: 'Buses & Live Status', href: '/operations/transport', icon: Bus, exact: true },
          { label: 'Routes & Checkpoints', href: '/operations/transport/routes', icon: Route },
          { label: 'Drivers & Conductors', href: '/operations/transport/drivers', icon: UserPlus },
          { label: 'Conductor Log', href: '/operations/transport/logs', icon: Activity },
        ],
      },
    ];
  } else if (role === 'institution_admin' || role === 'super_admin') {
    navSections = [
      {
        title: 'CORE',
        items: [
          { label: 'Dashboard', href: '/institution', icon: LayoutDashboard, exact: true },
          { label: 'Classes', href: '/institution/classes', icon: BookOpen },
          { label: 'Students', href: '/institution/students', icon: GraduationCap, badge: stats?.studentCount },
          { label: 'Faculty', href: '/institution/staff', icon: Users2, badge: stats?.staffCount },
          { label: 'Timetable', href: '/institution/timetable', icon: Calendar },
          { label: 'Attendance', href: '/institution/attendance', icon: ShieldCheck },
          { label: 'Analysis', href: '/institution/analysis', icon: BarChart2 },
        ],
      },
      {
        title: 'EXAMS & GRADING',
        items: [
          { label: 'Examinations', href: '/institution/examinations', icon: Award },
          { label: 'Results', href: '/institution/results', icon: FileSpreadsheet },
        ],
      },
      {
        title: 'OPERATIONS',
        items: [
          { label: 'Fees', href: '/institution/fees', icon: CreditCard },
          { label: 'Payroll', href: '/institution/payroll', icon: Wallet },
          { label: 'Notices', href: '/institution/notices', icon: Megaphone },
          { label: 'Grievances & Tasks', href: '/institution/grievances', icon: MessageSquareWarning },
          { label: 'Activity & Logs', href: '/institution/activity-logs', icon: Activity },
          { label: 'Settings', href: '/institution/settings', icon: Settings },
        ],
      },
    ];
  }

  const currentSchoolName = institution?.name || 'Loading Campus...';

  return (
    <aside
      className={cn(
        'w-[272px] shrink-0 text-slate-700 border-r flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(15,23,42,0.03)] z-20',
        theme.asideBg,
        theme.border
      )}
    >
      {/* 1. Signature Brand & Role Authority Header */}
      <div className={cn('p-5 pb-3.5 border-b shrink-0', theme.headerBg, theme.border)}>
        <div className="flex items-center gap-3">
          {brandLogoUrl && failedLogoUrl !== brandLogoUrl ? (
            <Image
              src={brandLogoUrl}
              alt={brandTitle}
              width={36}
              height={36}
              unoptimized
              onError={() => setFailedLogoUrl(brandLogoUrl)}
              className="w-9 h-9 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-xs shrink-0"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-xl shadow-xs flex items-center justify-center text-white font-bold text-base shrink-0"
              style={{ backgroundColor: theme.accentHex }}
            >
              {isWhiteLabel ? brandTitle.charAt(0).toUpperCase() : 'α'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                {brandTitle}
              </h1>
              <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded', theme.ayBadge)}>
                AY 26-27
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase border',
                  theme.pillClass
                )}
              >
                <ShieldCheck className={cn('w-3 h-3', theme.pillIconClass)} />
                {theme.badgeLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Pinned School Context */}
        <div className="mt-3">
          <div className="w-full flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs text-xs font-bold text-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">{currentSchoolName}</span>
          </div>
        </div>
      </div>

      {/* 2. Scrollable Navigation List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {roleLoading || !role ? (
          <div className="py-6 px-3 text-[11px] font-medium text-slate-400">
            Loading navigation...
          </div>
        ) : (
        navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className={cn('px-3 pb-1.5 text-[10.5px] font-mono font-bold tracking-wider uppercase', theme.sectionLabel)}>
              {section.title}
            </div>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    style={isActive && useCustomBrandBg ? { backgroundColor: brandPrimary } : undefined}
                    className={cn(
                      'w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-all text-left group cursor-pointer',
                      isActive ? theme.activeNav : 'text-slate-600 hover:text-slate-900 hover:bg-white/90'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          'w-4 h-4 shrink-0 transition-colors',
                          isActive ? 'text-white' : theme.iconDefault
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className={cn(
                          'px-2 py-0.5 text-[10px] font-bold rounded-full',
                          isActive ? 'bg-white/25 text-white' : theme.iconBadge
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
        ))
        )}
      </div>

      {/* 3. Fixed Footer */}
      <div className={cn('p-4 border-t bg-white/60 shrink-0', theme.border)}>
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
