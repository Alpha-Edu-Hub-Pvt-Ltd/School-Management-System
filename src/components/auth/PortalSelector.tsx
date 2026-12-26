'use client';

import React, { useEffect, useState, useMemo } from 'react';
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
  ArrowRight,
  LogOut,
  Loader2,
  Lock,
  CheckCircle2,
  Search,
  Home,
  Sparkles,
} from 'lucide-react';
import { PORTAL_REGISTRY, type PortalCategory, type PortalDefinition } from '@/lib/auth/portals';
import { performSecureLogout } from '@/lib/logout';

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
  all: 'All Portals',
  executive: 'Administration',
  department: 'Departments',
  campus: 'Teaching & Learning',
};

interface SessionSnapshot {
  authenticated: boolean;
  user?: {
    userId: string;
    name: string;
    email: string;
    role: string;
  } | null;
  authorizedPortals?: string[];
  activeWorkspace?: string | null;
}

export const PortalSelector: React.FC = () => {
  const router = useRouter();
  const [session, setSession] = useState<SessionSnapshot | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [category, setCategory] = useState<'all' | PortalCategory>('all');
  const [search, setSearch] = useState('');
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;
        if (res.ok && data?.success && data.authenticated) {
          setSession({
            authenticated: true,
            user: data.user,
            authorizedPortals: Array.isArray(data.authorizedPortals) ? data.authorizedPortals : [],
            activeWorkspace: typeof data.activeWorkspace === 'string' ? data.activeWorkspace : null,
          });
        } else {
          setSession({ authenticated: false });
        }
      } catch {
        if (active) setSession({ authenticated: false });
      } finally {
        if (active) setLoadingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const isAuthenticated = Boolean(session?.authenticated && session?.user);
  const authorizedSet = useMemo(
    () => new Set(session?.authorizedPortals || []),
    [session?.authorizedPortals]
  );

  // Authenticated users ONLY see portals they are authorized for and that are enabled for their tenant
  const visiblePortals = useMemo(() => {
    const base = isAuthenticated
      ? PORTAL_REGISTRY.filter((p) => authorizedSet.has(p.key))
      : [...PORTAL_REGISTRY];

    return base.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.label.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [isAuthenticated, authorizedSet, category, search]);

  const hiddenCount = isAuthenticated ? PORTAL_REGISTRY.length - authorizedSet.size : 0;

  const handlePortalClick = async (portal: PortalDefinition) => {
    setFeedbackError(null);

    if (!isAuthenticated) {
      router.push(portal.loginHref);
      return;
    }

    // Authenticated one-click launch: verify server-side via /api/auth/workspace before redirecting
    setLaunchingKey(portal.key);
    try {
      const res = await fetch('/api/auth/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: portal.key }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.destinationUrl) {
        window.location.href = data.destinationUrl;
        return;
      }
      setFeedbackError(data.error || 'You do not have permission to open that portal.');
    } catch {
      setFeedbackError('Network error while switching portal workspace.');
    } finally {
      setLaunchingKey(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFD] via-white to-blue-50/40">
      {/* Compact Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#185adb] to-[#3e83f7] text-lg font-extrabold text-white shadow-sm">
              α
            </div>
            <div>
              <div className="text-sm font-bold leading-tight text-slate-900">Alpha Edu Hub</div>
              <div className="text-[11px] font-medium text-slate-500">Centralized ERP Portal Hub</div>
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
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => performSecureLogout('/portals')}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#185adb] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#144bb8]"
              >
                <span>Standard Login</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero Heading */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50 px-3.5 py-1 text-[11px] font-bold text-[#185adb]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Single Sign-On · Role &amp; Module Protected</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {isAuthenticated ? 'Your Authorized Workspaces' : 'Select Your Alpha Edu Hub Portal'}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            {isAuthenticated
              ? 'Click any enabled portal below to enter directly using your active session — no second login required.'
              : 'Choose your department or campus dashboard to continue to the centralized sign-in screen.'}
          </p>
        </div>

        {/* Demo Mode Callout Banner */}
        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Previewing without credentials?</strong> Explore all 12 ERP dashboards in our safe Interactive Demo using simulated sample data.
            </span>
          </div>
          <Link
            href="/demo"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs hover:bg-amber-400"
          >
            <span>Open Demo Hub</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Authenticated User Banner */}
        {isAuthenticated && session?.user && (
          <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/90 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Signed in as <strong>{session.user.name || session.user.email}</strong>{' '}
                <span className="ml-1 inline-flex rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
                  {session.user.role.replace(/_/g, ' ')}
                </span>
              </span>
            </div>
            <span className="text-[11px] font-medium text-emerald-800">
              {authorizedSet.size} authorized portal{authorizedSet.size === 1 ? '' : 's'}
              {hiddenCount > 0 ? ` · ${hiddenCount} restricted or disabled` : ''}
            </span>
          </div>
        )}

        {feedbackError && (
          <div
            role="alert"
            className="mx-auto mt-5 flex max-w-3xl items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
          >
            <Lock className="h-4 w-4 shrink-0" />
            <span>{feedbackError}</span>
          </div>
        )}

        {/* Filter & Search Bar */}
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
              placeholder="Search portals..."
              className="w-full rounded-full border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-[#185adb] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {/* Loading State */}
        {loadingSession ? (
          <div className="flex items-center justify-center py-20 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#185adb]" />
            Checking session &amp; authorized portals...
          </div>
        ) : visiblePortals.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
            <Lock className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              {isAuthenticated ? 'No matching authorized portals' : 'No portals match your search'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {isAuthenticated
                ? 'Contact your Institution Admin if you believe a module or department role should be enabled for your account.'
                : 'Clear your search filter to view all 12 Alpha Edu Hub portals.'}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visiblePortals.map((portal) => {
              const Icon = ICON_MAP[portal.iconName];
              const accent = ACCENT_STYLES[portal.accent];
              const isLaunching = launchingKey === portal.key;
              const isActiveWorkspace = isAuthenticated && session?.activeWorkspace === portal.workspaceKey;

              return (
                <div
                  key={portal.key}
                  className={`group flex flex-col justify-between rounded-2xl border bg-white p-5 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isActiveWorkspace ? 'border-[#185adb] ring-2 ring-blue-100' : 'border-slate-200/90'
                  } ${accent.ring}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent.bg} ${accent.icon}`}>
                        <Icon className="h-5 w-5" strokeWidth={1.9} />
                      </div>
                      {isActiveWorkspace ? (
                        <span className="rounded-full bg-[#185adb] px-2 py-0.5 text-[10px] font-bold text-white">
                          Active
                        </span>
                      ) : portal.authMethod === 'google_oauth' ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Google SSO
                        </span>
                      ) : (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${accent.badge}`}>
                          {portal.category === 'department' ? 'ERP' : portal.category === 'campus' ? 'Portal' : 'Admin'}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-4 text-sm font-bold text-slate-900 group-hover:text-[#185adb]">
                      {portal.label}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {portal.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/demo/${portal.key}`}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-200"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Demo</span>
                    </Link>

                    <button
                      type="button"
                      disabled={Boolean(launchingKey)}
                      onClick={() => handlePortalClick(portal)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#185adb] hover:text-[#144bb8] disabled:opacity-60"
                    >
                      <span>
                        {isLaunching
                          ? 'Opening...'
                          : isAuthenticated
                            ? 'Open Dashboard'
                            : 'Sign In'}
                      </span>
                      {isLaunching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Security Footer Note */}
        <p className="mt-10 text-center text-[11px] leading-relaxed text-slate-500">
          All portals share one centralized authentication service and enforce tenant-level module flags and capability-based RBAC on both the website and backend APIs.
        </p>
      </main>
    </div>
  );
};

export default PortalSelector;
