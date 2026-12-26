'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Building2,
  Crown,
  UserPlus,
  CreditCard,
  BookOpen,
  CalendarCheck2,
  Award,
  Briefcase,
  Library,
  GraduationCap,
  Users,
  ArrowRight,
  Search,
  Home,
  Sparkles,
  Lock,
  LayoutGrid,
} from 'lucide-react';
import { PORTAL_REGISTRY, type PortalCategory, type PortalDefinition } from '@/lib/auth/portals';

const ICON_MAP: Record<PortalDefinition['iconName'], React.ElementType> = {
  ShieldCheck,
  Building2,
  Crown,
  UserPlus,
  CreditCard,
  BookOpen,
  CalendarCheck2,
  Award,
  Briefcase,
  Library,
  GraduationCap,
  ChalkboardTeacher: Users,
};

const ACCENT_STYLES: Record<PortalDefinition['accent'], { bg: string; icon: string; ring: string; badge: string }> = {
  blue: { bg: 'bg-blue-50', icon: 'text-[#185adb]', ring: 'hover:border-[#3e83f7]/60 hover:shadow-blue-100/70', badge: 'bg-blue-50 text-blue-700' },
  indigo: { bg: 'bg-indigo-50', icon: 'text-indigo-600', ring: 'hover:border-indigo-300 hover:shadow-indigo-100/70', badge: 'bg-indigo-50 text-indigo-700' },
  emerald: { bg: 'bg-emerald-50', icon: 'text-emerald-600', ring: 'hover:border-emerald-300 hover:shadow-emerald-100/70', badge: 'bg-emerald-50 text-emerald-700' },
  amber: { bg: 'bg-amber-50', icon: 'text-amber-600', ring: 'hover:border-amber-300 hover:shadow-amber-100/70', badge: 'bg-amber-50 text-amber-700' },
  rose: { bg: 'bg-rose-50', icon: 'text-rose-600', ring: 'hover:border-rose-300 hover:shadow-rose-100/70', badge: 'bg-rose-50 text-rose-700' },
  slate: { bg: 'bg-slate-100', icon: 'text-slate-700', ring: 'hover:border-slate-400 hover:shadow-slate-200/70', badge: 'bg-slate-100 text-slate-700' },
  cyan: { bg: 'bg-cyan-50', icon: 'text-cyan-700', ring: 'hover:border-cyan-300 hover:shadow-cyan-100/70', badge: 'bg-cyan-50 text-cyan-700' },
  violet: { bg: 'bg-violet-50', icon: 'text-violet-600', ring: 'hover:border-violet-300 hover:shadow-violet-100/70', badge: 'bg-violet-50 text-violet-700' },
};

const CATEGORY_LABELS: Record<'all' | PortalCategory, string> = {
  all: 'All 12 Demo Portals',
  executive: 'Administration',
  department: 'Departments',
  campus: 'Teaching & Learning',
};

export const DemoPortalHub: React.FC = () => {
  const [category, setCategory] = useState<'all' | PortalCategory>('all');
  const [search, setSearch] = useState('');

  const visiblePortals = useMemo(() => {
    return PORTAL_REGISTRY.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return p.label.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [category, search]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFD] via-white to-amber-50/30">
      {/* Persistent Safety Banner */}
      <div className="bg-amber-500 text-slate-950">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold sm:px-6">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>
            Interactive Demo Sandbox · Simulated sample data only — no login required. Real dashboards &amp; APIs remain strictly protected.
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-lg font-extrabold text-white shadow-sm">
              α
            </div>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">Alpha Edu Hub</div>
              <div className="text-[11px] font-medium text-amber-700">12-Portal Interactive Demo</div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <Link
              href="/portals"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Real Sign-In</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1 text-[11px] font-bold text-amber-800">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Zero Login · Explore Every Role Safely</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Explore All 12 ERP Demo Portals
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            Click any dashboard below to preview KPIs, workflows, module toggles, approvals, and Smart ID scanning with realistic sample data — without hitting Unauthorized.
          </p>
        </div>

        {/* Filter & Search */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'executive', 'department', 'campus'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-[#185adb] text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search demo portals..."
              className="w-full rounded-full border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-[#185adb] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {/* Grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visiblePortals.map((portal) => {
            const Icon = ICON_MAP[portal.iconName];
            const accent = ACCENT_STYLES[portal.accent];

            return (
              <Link
                key={portal.key}
                href={`/demo/${portal.key}`}
                className={`group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${accent.ring}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent.bg} ${accent.icon}`}>
                      <Icon className="h-5 w-5" strokeWidth={1.9} />
                    </div>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                      Demo
                    </span>
                  </div>

                  <h2 className="mt-4 text-sm font-bold text-slate-900 group-hover:text-[#185adb]">
                    {portal.label}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {portal.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-[#185adb]">
                  <span>Launch Demo Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>

        {/* Footer Security Clarification */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-center text-[11px] text-slate-600">
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          <span>
            Ready for production access? Real institutional dashboards at{' '}
            <Link href="/portals" className="font-semibold text-[#185adb] hover:underline">
              /portals
            </Link>{' '}
            enforce authenticated sessions, RBAC, and tenant module flags.
          </span>
        </div>
      </main>
    </div>
  );
};

export default DemoPortalHub;
