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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { performSecureLogout } from '@/lib/logout';
import { SupportAndPaymentModal } from './SupportAndPaymentModal';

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
  const [isSupportPaymentOpen, setIsSupportPaymentOpen] = useState(false);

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
    <aside className="w-[316px] flex-shrink-0 bg-[#071328] text-slate-300 border-r border-blue-950 flex flex-col justify-between h-screen sticky top-0 overflow-y-auto select-none">
      <div className="p-5">
        {/* Signature Academic Governance Header (Strict Tenant Isolated) */}
        <div className="relative mb-5 pb-4 border-b border-blue-900/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold text-base flex-shrink-0">
              α
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <h1 className="text-[15px] font-bold text-white tracking-tight leading-tight truncate">
                  Alpha Edu Hub
                </h1>
                <span className="text-[11px] font-mono text-blue-300/80">AY 2026-27</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-xs text-slate-400 font-medium">Campus Workspace</span>
              </div>
            </div>
          </div>

          {/* School Badge - Strictly Scoped to this Campus */}
          <div className="mt-3.5">
            <div className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-blue-950/60 border border-blue-800/50 text-xs font-semibold text-white">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span className="truncate text-blue-100">{currentSchoolName}</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/50 border border-emerald-800/40 px-1.5 py-0.5 rounded flex-shrink-0">
                Active Tenant
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Sections */}
        <nav className="space-y-4">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className="px-3 pb-2 pt-1 text-[11px] font-mono font-bold tracking-wider text-blue-400 uppercase">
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
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-slate-300 hover:text-white hover:bg-blue-900/40'
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={cn(
                            'w-[18px] h-[18px] flex-shrink-0 transition-colors',
                            isActive ? 'text-white' : 'text-blue-300/80 group-hover:text-blue-200'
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
                              : 'bg-blue-950 text-blue-300 border border-blue-800/60'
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
      <div className="p-3 border-t border-blue-950 bg-blue-950/40 space-y-2">
        {/* Support & Payment Button (Turns light green signalling satisfaction) */}
        <button
          type="button"
          onClick={() => setIsSupportPaymentOpen(true)}
          className={cn(
            'w-full px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all shadow-xs cursor-pointer group',
            isPaymentPaid
              ? 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-500/40 text-emerald-300 hover:text-emerald-100'
              : 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-500/40 text-amber-300 hover:text-amber-100'
          )}
          title="Open Support & Payment Center"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isPaymentPaid ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-ping'
              )}
            />
            <span
              className={cn(
                'truncate font-bold',
                isPaymentPaid ? 'text-emerald-100' : 'text-amber-100'
              )}
            >
              Support &amp; Payment
            </span>
          </div>

          <span
            className={cn(
              'text-[10px] font-mono px-1.5 py-0.5 rounded font-bold shrink-0',
              isPaymentPaid
                ? 'bg-emerald-900/80 text-emerald-300 border border-emerald-700/60'
                : 'bg-amber-900/80 text-amber-300 border border-amber-700/60'
            )}
          >
            {isPaymentPaid ? 'Satisfied' : 'Due'}
          </span>
        </button>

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

      {/* Support & Payment Center Modal */}
      <SupportAndPaymentModal
        isOpen={isSupportPaymentOpen}
        onClose={() => setIsSupportPaymentOpen(false)}
      />
    </aside>
  );
};
