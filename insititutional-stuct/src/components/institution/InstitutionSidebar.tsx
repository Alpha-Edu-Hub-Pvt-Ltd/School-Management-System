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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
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
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const navSections: NavSection[] = [
    {
      title: 'ACADEMIC CORE',
      items: [
        { label: 'Campus Dashboard', href: '/institution', icon: LayoutDashboard },
        { label: 'Infrastructure & Rooms', href: '/institution/infrastructure', icon: Building2 },
        { label: 'Student Admissions', href: '/institution/students', icon: GraduationCap, badge: stats?.studentCount },
        { label: 'Faculty & Staff', href: '/institution/staff', icon: Users2, badge: stats?.staffCount },
        { label: 'Classes & Sections', href: '/institution/classes', icon: BookOpen },
        { label: 'Master Timetable', href: '/institution/timetable', icon: Calendar },
        { label: 'Attendance Registers', href: '/institution/attendance', icon: ShieldCheck },
      ],
    },
    {
      title: 'CURRICULUM & EVALUATION',
      items: [
        { label: 'Examinations', href: '/institution/examinations', icon: Award },
        { label: 'Academic Results', href: '/institution/results', icon: FileSpreadsheet },
      ],
    },
    {
      title: 'CAMPUS OPERATIONS & FINANCE',
      items: [
        { label: 'Student Fees & Invoicing', href: '/institution/fees', icon: CreditCard },
        { label: 'Campus Platform Billing', href: '/institution/billing', icon: Receipt },
        { label: 'Support & Queries Desk', href: '/institution/support', icon: LifeBuoy },
        { label: 'Payroll & Compensation', href: '/institution/payroll', icon: Wallet },
        { label: 'Leave Management', href: '/institution/leaves', icon: CalendarDays },
        { label: 'Staff Duties & Substitutions', href: '/institution/duties', icon: Briefcase },
        { label: 'Circulars & Notices', href: '/institution/notices', icon: Megaphone },
        { label: 'Analytics & Reports', href: '/institution/reports', icon: BarChart2 },
        { label: 'Campus Settings', href: '/institution/settings', icon: Settings },
      ],
    },
  ];

  const currentSchoolName = institution?.name || 'Loading Campus...';

  return (
    <aside className="w-[272px] shrink-0 bg-[#F4F9FD] text-slate-700 border-r border-sky-100/90 flex flex-col justify-between h-screen sticky top-0 overflow-hidden select-none shadow-[1px_0_4px_rgba(14,165,233,0.03)] z-30">
      {/* 1. Fixed Signature Brand & Campus Authority Header */}
      <div className="p-5 pb-3.5 border-b border-sky-100/80 shrink-0 bg-[#F4F9FD]">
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
                AY 26-27
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase bg-sky-50 text-[#3e83f7] border border-sky-200/80">
                <ShieldCheck className="w-3 h-3 text-[#3e83f7]" />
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
