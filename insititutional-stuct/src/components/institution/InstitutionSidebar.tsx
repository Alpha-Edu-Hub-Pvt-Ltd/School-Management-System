'use client';

import React, { useState, useEffect, useRef } from 'react';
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
  ChevronDown,
  Building2,
  GraduationCap,
  Plus,
  Sparkles,
  LogOut,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInstitution } from '@/context/InstitutionContext';
import { Institution } from '@/types';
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

let cachedClientInstitutions: Institution[] | null = null;

export const InstitutionSidebar: React.FC = () => {
  const pathname = usePathname();
  const { institution, stats, refresh } = useInstitution();
  const [showInstitutionSelector, setShowInstitutionSelector] = useState(false);
  const [availableInstitutions, setAvailableInstitutions] = useState<Institution[]>(() => cachedClientInstitutions || []);
  const [switching, setSwitching] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const selectorRef = useRef<HTMLDivElement>(null);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await performSecureLogout('/login');
  };

  const fetchInstitutionsList = () => {
    fetch('/api/institutions')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.institutions) {
          cachedClientInstitutions = data.institutions;
          setAvailableInstitutions(data.institutions);
        }
      })
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    if (!cachedClientInstitutions || cachedClientInstitutions.length === 0) {
      fetchInstitutionsList();
    }
  }, []);

  const handleSelectInstitution = async (instId: string) => {
    try {
      setSwitching(true);
      setShowInstitutionSelector(false);
      if (typeof document !== 'undefined') {
        document.cookie = `alpha_active_institution_id=${instId}; path=/; max-age=2592000; SameSite=Lax`;
      }
      const res = await fetch('/api/institution/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ institutionId: instId }),
      });
      const data = await res.json();
      if (data.success) {
        window.location.href = `/institution?institutionId=${instId}`;
      }
    } catch (err) {
      console.error('Error switching institution:', err);
    } finally {
      setSwitching(false);
    }
  };

  const handleProvisionFreshTenant = async () => {
    try {
      setSwitching(true);
      setShowInstitutionSelector(false);
      const res = await fetch('/api/institution/provision-fresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New Institution', city: 'Campus' }),
      });
      const data = await res.json();
      if (data.success) {
        await refresh();
        window.dispatchEvent(new CustomEvent('platform-data-changed'));
        window.location.reload();
      }
    } catch (err) {
      console.error('Error provisioning fresh tenant:', err);
    } finally {
      setSwitching(false);
    }
  };

  // Click-outside listener for school selector dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (selectorRef.current && !selectorRef.current.contains(e.target as Node)) {
        setShowInstitutionSelector(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
        {/* Signature Academic Governance Header (Flat 2-D) */}
        <div className="relative mb-5 pb-4 border-b border-blue-900/60" ref={selectorRef}>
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

          {/* School Selector Dropdown Trigger (Flat 2-D) */}
          <div className="mt-3.5">
            <button
              onClick={() => setShowInstitutionSelector(!showInstitutionSelector)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-blue-950/70 hover:bg-blue-900/60 border border-blue-800/60 text-xs font-semibold text-white transition-colors text-left group"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span className="truncate text-blue-100">{currentSchoolName}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-blue-300 group-hover:text-white flex-shrink-0" />
            </button>
          </div>

          {/* School Selector Dropdown Menu */}
          {showInstitutionSelector && (
            <div className="absolute left-0 top-24 w-full bg-[#0B1B38] border border-blue-800/90 rounded-2xl shadow-xl py-2 z-50 text-xs text-slate-200">
              <div className="px-3.5 py-1.5 text-[10px] font-bold text-blue-400 uppercase tracking-wider font-mono">
                Select Provisioned Tenant
              </div>
              {availableInstitutions.length === 0 ? (
                <div className="px-3.5 py-2 text-slate-400">Loading tenants...</div>
              ) : (
                availableInstitutions.map((inst) => (
                  <button
                    key={inst.id}
                    onClick={() => handleSelectInstitution(inst.id)}
                    className={cn(
                      'w-full px-3.5 py-2 text-left hover:bg-blue-900/60 flex items-center justify-between transition-colors',
                      institution?.id === inst.id ? 'font-bold text-white bg-blue-600/30' : 'text-slate-300'
                    )}
                  >
                    <span className="truncate">{inst.name}</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
                  </button>
                ))
              )}
              <div className="border-t border-blue-900/80 my-1.5" />
              <button
                onClick={handleProvisionFreshTenant}
                disabled={switching}
                className="w-full px-3.5 py-2 text-left text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40 flex items-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Provision Fresh Demo Campus</span>
              </button>
              <div className="border-t border-blue-900/80 my-1" />
              <Link
                href="/new-superadmin"
                className="w-full px-3.5 py-2 text-left text-blue-300 hover:text-white hover:bg-blue-900/50 flex items-center gap-1.5 text-xs font-medium"
              >
                <Building2 className="w-3.5 h-3.5" /> Return to Super Admin
              </Link>
            </div>
          )}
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
        <div className="px-3 py-2 rounded-xl bg-blue-950/60 border border-blue-900/60 text-[11px] text-blue-300 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-white">Campus Engine Online</span>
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
