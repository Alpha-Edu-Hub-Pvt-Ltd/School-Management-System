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
  FileEdit,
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
  Sparkles,
  LogOut,
  Loader2,
  LifeBuoy,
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

  // Determine payment status satisfaction
  const studentCount = institution?.student_count ?? stats?.studentCount ?? 0;
  const perStudentCharge = parseFloat(institution?.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution?.base_fee?.toString() || '0');
  const monthlyFallback = parseFloat(institution?.monthly_fee?.toString() || '0');
  const calculatedCharge = studentCount * perStudentCharge + baseFee > 0
    ? studentCount * perStudentCharge + baseFee
    : perStudentCharge === 0 && baseFee === 0 && monthlyFallback > 0
    ? monthlyFallback
    : studentCount * perStudentCharge + baseFee;

  const isPaymentPaid =
    institution?.payment_status === 'paid' ||
    calculatedCharge === 0 ||
    (institution?.next_due_date &&
      new Date(institution.next_due_date).getTime() > Date.now() &&
      institution?.payment_status !== 'overdue');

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
        { label: 'Fees & Invoicing', href: '/institution/fees', icon: CreditCard },
        { label: 'Support & Help Desk', href: '/institution/support', icon: LifeBuoy },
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
    <aside className="w-[316px] flex-shrink-0 bg-[#F4F9FD] text-slate-700 border-r border-sky-100 flex flex-col justify-between h-screen sticky top-0 overflow-y-auto select-none shadow-[1px_0_4px_rgba(14,165,233,0.03)]">
      <div className="p-5">
        {/* Signature Academic Governance Header (Strict Tenant Isolated) */}
        <div className="relative mb-5 pb-4 border-b border-sky-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-sky-600 shadow-xs flex items-center justify-center text-white font-bold text-base flex-shrink-0">
              α
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h1 className="text-[15px] font-bold text-slate-900 tracking-tight leading-tight truncate">
                  Alpha Edu Hub
                </h1>
                <span className="text-[11px] font-mono text-sky-600 font-semibold">AY 2026-27</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-xs text-slate-500 font-medium">Campus Workspace</span>
              </div>
            </div>
          </div>

          {/* School Badge - Strictly Scoped to this Campus */}
          <div className="mt-3.5">
            <div className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-sky-200/80 shadow-2xs text-xs font-semibold text-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span className="truncate text-slate-800 font-bold">{currentSchoolName}</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded font-bold flex-shrink-0">
                Active Tenant
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-4">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-sky-700 uppercase">
                {section.title}
              </div>
              <div className="space-y-1">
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
                        'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left group',
                        isActive
                          ? 'bg-sky-500 text-white font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-sky-900 hover:bg-sky-100/60'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={cn(
                            'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                            isActive ? 'text-white' : 'text-sky-500 group-hover:text-sky-600'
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
                              : 'bg-sky-100 text-sky-700 border border-sky-200'
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Status Card & Log Out */}
      <div className="p-3 border-t border-sky-100 bg-white/80 space-y-2">
        {/* Support & Payment Button - Navigates to Full Main Body View (Turns light green signalling satisfaction) */}
        <Link
          href="/institution/support"
          className={cn(
            'w-full px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all shadow-xs cursor-pointer group',
            isPaymentPaid
              ? 'bg-emerald-50/90 hover:bg-emerald-100/80 border-emerald-200 text-emerald-800'
              : 'bg-amber-50/90 hover:bg-amber-100/80 border-amber-200 text-amber-800'
          )}
          title="Open Support & Payment Desk in Main Workspace"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isPaymentPaid ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-ping'
              )}
            />
            <span
              className={cn(
                'truncate font-bold',
                isPaymentPaid ? 'text-emerald-900' : 'text-amber-900'
              )}
            >
              Support &amp; Payment
            </span>
          </div>

          <span
            className={cn(
              'text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0',
              isPaymentPaid
                ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                : 'bg-amber-100 text-amber-800 border border-amber-200'
            )}
          >
            {isPaymentPaid ? 'Satisfied' : 'Due'}
          </span>
        </Link>

        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-semibold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
          title="Sign out securely"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
              <span>Signing Out...</span>
            </>
          ) : (
            <>
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>Log Out</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
