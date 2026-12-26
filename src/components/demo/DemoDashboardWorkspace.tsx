'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  Sparkles,
  CheckCircle2,
  XCircle,
  Search,
  Menu,
  X,
  LogIn,
  LayoutGrid,
  QrCode,
  Lock,
  ArrowRight,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { PORTAL_REGISTRY, type PortalDefinition, type PortalKey } from '@/lib/auth/portals';
import {
  DEMO_PORTAL_DATA,
  DEMO_SCHOOL_MODULES,
  DEMO_SMART_ID_SCOPES,
  type DemoActionRow,
  type DemoMetric,
} from '@/data/demo-portals';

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

const TONE_CLASSES: Record<DemoMetric['tone'], string> = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200/80',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
};

const STATUS_BADGE: Record<DemoActionRow['status'], string> = {
  Active: 'bg-blue-50 text-blue-700 ring-blue-200',
  Pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Overdue: 'bg-rose-50 text-rose-700 ring-rose-200',
  Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Published: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  Flagged: 'bg-rose-50 text-rose-700 ring-rose-200',
};

interface DemoDashboardWorkspaceProps {
  portal: PortalDefinition;
}

export const DemoDashboardWorkspace: React.FC<DemoDashboardWorkspaceProps> = ({ portal }) => {
  const router = useRouter();
  const data = DEMO_PORTAL_DATA[portal.key];
  const ActiveIcon = ICON_MAP[portal.iconName];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [rowOverrides, setRowOverrides] = useState<Record<string, DemoActionRow['status']>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [modules, setModules] = useState(() => DEMO_SCHOOL_MODULES.map((m) => ({ ...m })));
  const [qrScope, setQrScope] = useState<keyof typeof DEMO_SMART_ID_SCOPES>(() => {
    if (portal.key === 'library') return 'librarian';
    if (portal.key === 'examination') return 'examination';
    if (portal.key === 'finance') return 'accountant';
    return 'teacher';
  });

  const pushToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
    );
  }, [data.rows, search]);

  const handleDecision = (id: string, nextStatus: DemoActionRow['status'], label: string) => {
    setRowOverrides((prev) => ({ ...prev, [id]: nextStatus }));
    pushToast(`Demo updated: ${label} marked as ${nextStatus} (local preview only).`);
  };

  const handleToggleModule = (key: string, school: 'schoolA' | 'schoolB') => {
    setModules((prev) =>
      prev.map((m) => {
        if (m.key !== key) return m;
        const nextVal = !m[school];
        pushToast(
          `Demo toggle: ${m.label} set to ${nextVal ? 'ON' : 'OFF'} for ${school === 'schoolA' ? 'School A' : 'School B'}.`
        );
        return { ...m, [school]: nextVal };
      })
    );
  };

  const handlePortalSwitch = (nextKey: PortalKey) => {
    setMobileMenuOpen(false);
    router.push(`/demo/${nextKey}`);
  };

  const activeScope = DEMO_SMART_ID_SCOPES[qrScope];

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900">
      {/* Persistent Top Demo Mode Banner */}
      <div className="sticky top-0 z-40 border-b border-amber-600/20 bg-amber-400 text-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-bold">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>DEMO MODE · Simulated Sample Data Only</span>
            <span className="hidden font-medium text-slate-900/80 md:inline">
              — No real school records or authentication are bypassed.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/demo"
              className="inline-flex items-center gap-1 rounded-full bg-slate-950/10 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-950/20"
            >
              <LayoutGrid className="h-3 w-3" />
              All 12 Demos
            </Link>
            <Link
              href={portal.loginHref}
              className="inline-flex items-center gap-1 rounded-full bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
            >
              <LogIn className="h-3 w-3" />
              Real Sign In
            </Link>
          </div>
        </div>
      </div>

      <div className="flex min-h-[calc(100vh-40px)]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="border-b border-slate-100 p-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-base font-extrabold text-white">
                α
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">Alpha Edu Hub</div>
                <div className="truncate text-[11px] font-medium text-slate-500">Switch Demo Portal</div>
              </div>
            </Link>
          </div>

          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              All 12 Workspaces
            </div>
            {PORTAL_REGISTRY.map((p) => {
              const Icon = ICON_MAP[p.iconName];
              const isActive = p.key === portal.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handlePortalSwitch(p.key)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#185adb] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{p.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 p-4 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              Auth Protected in Live Mode
            </div>
            <p className="mt-1 leading-relaxed">
              Live routes require signed JWT sessions, RBAC permissions, and enabled module flags.
            </p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-sm font-bold text-slate-900">Switch Demo Portal</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close portal menu"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                {PORTAL_REGISTRY.map((p) => {
                  const Icon = ICON_MAP[p.iconName];
                  const isActive = p.key === portal.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => handlePortalSwitch(p.key)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                        isActive ? 'bg-[#185adb] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Workspace Header */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open portal switcher"
                className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#185adb]">
                <ActiveIcon className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  {data.workspaceTitle}
                </h1>
                <p className="text-xs text-slate-500">{data.campusLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <div className="text-xs font-bold text-slate-900">{data.personaName}</div>
                <div className="text-[11px] font-medium text-slate-500">{data.personaRole}</div>
              </div>
              <select
                aria-label="Quick switch demo portal"
                value={portal.key}
                onChange={(e) => handlePortalSwitch(e.target.value as PortalKey)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#185adb] focus:outline-none"
              >
                {PORTAL_REGISTRY.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </header>

          {/* Toast Feedback */}
          {toastMsg && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2 rounded-xl border border-emerald-200 bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* Body Content */}
          <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
            {/* Hero Context Strip */}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#185adb] to-[#2b74f5] p-5 text-white shadow-sm">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  <span>{portal.label}</span>
                  <span>·</span>
                  <span>Interactive Preview</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-blue-50">{data.bannerSummary}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.quickActions.slice(0, 3).map((action) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => pushToast(`Demo action: "${action}" simulated locally.`)}
                    className="rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/25"
                  >
                    {action}
                  </button>
                ))}
              </div>
            </section>

            {/* KPI Cards */}
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {data.metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs"
                >
                  <div className="text-xs font-medium text-slate-500">{metric.label}</div>
                  <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                    {metric.value}
                  </div>
                  <div
                    className={`mt-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${TONE_CLASSES[metric.tone]}`}
                  >
                    {metric.change}
                  </div>
                </div>
              ))}
            </section>

            {/* Super Admin Interactive Module Toggle Matrix */}
            {data.showModuleToggles && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Institution-Wise Module Activation Matrix (Interactive Demo)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Toggle modules independently for School A and School B — matches real JSONB merge behavior.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                    Simulated
                  </span>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        <th className="py-2.5 pr-4">Module</th>
                        <th className="py-2.5 pr-4">Category</th>
                        <th className="py-2.5 pr-4 text-center">School A (Alpha Public)</th>
                        <th className="py-2.5 text-center">School B (Crescent Valley)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {modules.map((mod) => (
                        <tr key={mod.key} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-4 font-semibold text-slate-800">{mod.label}</td>
                          <td className="py-2.5 pr-4 text-slate-500">{mod.category}</td>
                          <td className="py-2.5 pr-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleModule(mod.key, 'schoolA')}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                                mod.schoolA
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {mod.schoolA ? (
                                <ToggleRight className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <ToggleLeft className="h-4 w-4 text-slate-400" />
                              )}
                              {mod.schoolA ? 'ON' : 'OFF'}
                            </button>
                          </td>
                          <td className="py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleModule(mod.key, 'schoolB')}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                                mod.schoolB
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {mod.schoolB ? (
                                <ToggleRight className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <ToggleLeft className="h-4 w-4 text-slate-400" />
                              )}
                              {mod.schoolB ? 'ON' : 'OFF'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Main 2-Column Panel: Action Table + Analytics Bars */}
            <section className="grid gap-6 xl:grid-cols-3">
              {/* Interactive Queue Table */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">{data.tableTitle}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{data.tableSubtitle}</p>
                  </div>
                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter records..."
                      className="w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-[#185adb] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      No demo rows match &ldquo;{search}&rdquo;.
                    </div>
                  ) : (
                    filteredRows.map((row) => {
                      const effectiveStatus = rowOverrides[row.id] ?? row.status;
                      return (
                        <div
                          key={row.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                                {row.id}
                              </span>
                              <span className="text-xs font-bold text-slate-900">{row.title}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">{row.subtitle}</p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {row.meta}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${STATUS_BADGE[effectiveStatus]}`}
                            >
                              {effectiveStatus}
                            </span>
                            {row.canDecide && effectiveStatus === row.status && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDecision(row.id, 'Approved', row.title)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecision(row.id, 'Flagged', row.title)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  <XCircle className="h-3 w-3" />
                                  Flag
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Analytics Bars + Highlights */}
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                  <h2 className="text-sm font-bold text-slate-900">{data.barsTitle}</h2>
                  <div className="mt-4 space-y-3">
                    {data.bars.map((bar) => (
                      <div key={bar.label}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700">{bar.label}</span>
                          <span className="font-bold text-slate-900">{bar.hint}</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#185adb] to-[#3e83f7]"
                            style={{ width: `${Math.max(4, Math.min(100, bar.value))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                  <h2 className="text-sm font-bold text-slate-900">{data.highlightsTitle}</h2>
                  <ul className="mt-3 space-y-3">
                    {data.highlights.map((item) => (
                      <li key={item.label} className="rounded-xl bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{item.label}</span>
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-[#185adb]">
                            {item.tag}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                          {item.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            {/* Student Digital Smart ID Preview */}
            {data.showSmartIdCard && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Zero-PII Digital Smart ID Card (Sample Preview)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      The QR encodes only an opaque revocable token — personal details are fetched strictly according to the scanner’s role.
                    </p>
                  </div>
                  <Link
                    href="/demo/library"
                    className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#185adb] hover:bg-blue-100"
                  >
                    Simulate Library Scan
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-6 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-[#10254a] to-[#185adb] p-6 text-white">
                  <div className="flex h-28 w-28 items-center justify-center rounded-2xl bg-white p-3 text-slate-900 shadow-lg">
                    <QrCode className="h-full w-full" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-blue-200">
                      Alpha Public School · Demo Smart ID
                    </div>
                    <div className="text-xl font-extrabold">Aarav Sharma</div>
                    <div className="text-xs text-blue-100">Grade 8 · Section A · Roll 08A-14</div>
                    <div className="mt-2 inline-flex rounded-full bg-white/15 px-3 py-1 font-mono text-[11px] font-semibold">
                      Token: aid_demo_9f4c... (No PII inside QR)
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Role-Scoped Smart ID Scanner Simulator */}
            {data.showQrScannerSim && (
              <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Role-Based Smart ID Scanner Simulator
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Switch the scanner role to see how one QR card exposes strictly authorized fields per department.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(DEMO_SMART_ID_SCOPES).map(([key, cfg]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setQrScope(key as keyof typeof DEMO_SMART_ID_SCOPES)}
                        className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                          qrScope === key
                            ? 'bg-[#185adb] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cfg.role.replace(' Scan', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <QrCode className="h-4 w-4 text-[#185adb]" />
                      {activeScope.role} Output
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {activeScope.allowedFields.map((line) => (
                        <li key={line} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-col justify-between gap-3">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                      <strong className="block">Server-Side Scope Guard</strong>
                      {activeScope.blockedNote}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        pushToast(`Demo scan action: "${activeScope.actionLabel}" simulated.`)
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#185adb] px-4 py-2 text-xs font-bold text-white hover:bg-[#144bb8]"
                    >
                      {activeScope.actionLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default DemoDashboardWorkspace;
