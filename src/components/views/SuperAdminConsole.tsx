'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Calendar,
  Building,
  Users,
  GraduationCap,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  X,
  Key,
  Download,
} from 'lucide-react';
import { Sidebar, NavigationTab } from '@/components/Sidebar';
import { TopNav } from '@/components/TopNav';
import { StatCard } from '@/components/StatCard';
import { PlatformGrowthChart } from '@/components/PlatformGrowthChart';
import { RecentInstitutionsTable } from '@/components/RecentInstitutionsTable';
import { QuickActionsCard } from '@/components/QuickActionsCard';
import { RecentActivityCard } from '@/components/RecentActivityCard';
import { SetCapacityModal } from '@/components/SetCapacityModal';
import { DashboardSkeleton } from '@/components/DashboardSkeleton';
import { downloadCsv } from '@/lib/csv';

const tabLoading = () => <DashboardSkeleton />;
const ProvisionInstitutionScreen = dynamic(
  () => import('@/components/views/ProvisionInstitutionScreen').then((m) => m.ProvisionInstitutionScreen),
  { ssr: false, loading: tabLoading }
);
const InstitutionsView = dynamic(
  () => import('@/components/InstitutionsView').then((m) => m.InstitutionsView),
  { ssr: false, loading: tabLoading }
);
const OnboardingView = dynamic(
  () => import('@/components/views/OnboardingView').then((m) => m.OnboardingView),
  { ssr: false, loading: tabLoading }
);
const PaymentsView = dynamic(
  () => import('@/components/views/PaymentsView').then((m) => m.PaymentsView),
  { ssr: false, loading: tabLoading }
);
const AnalyticsView = dynamic(
  () => import('@/components/views/AnalyticsView').then((m) => m.AnalyticsView),
  { ssr: false, loading: tabLoading }
);
const PlatformUsersView = dynamic(
  () => import('@/components/views/PlatformUsersView').then((m) => m.PlatformUsersView),
  { ssr: false, loading: tabLoading }
);
const PlatformSettingsView = dynamic(
  () => import('@/components/views/PlatformSettingsView').then((m) => m.PlatformSettingsView),
  { ssr: false, loading: tabLoading }
);
const AuditLogsView = dynamic(
  () => import('@/components/views/AuditLogsView').then((m) => m.AuditLogsView),
  { ssr: false, loading: tabLoading }
);
const PlatformSupportView = dynamic(
  () => import('@/components/views/PlatformSupportView').then((m) => m.PlatformSupportView),
  { ssr: false, loading: tabLoading }
);
const BackupsView = dynamic(
  () => import('@/components/views/BackupsView').then((m) => m.BackupsView),
  { ssr: false, loading: tabLoading }
);
const DestructiveFinanceView = dynamic(
  () => import('@/components/views/DestructiveFinanceView').then((m) => m.DestructiveFinanceView),
  { ssr: false, loading: tabLoading }
);
const RootAuditView = dynamic(
  () => import('@/components/views/RootAuditView').then((m) => m.RootAuditView),
  { ssr: false, loading: tabLoading }
);
import { useToast } from '@/context/ToastContext';
import { useRoleAuth } from '@/context/RoleAuthContext';
import {
  buildSuperAdminProvisionUrl,
  buildSuperAdminTabUrl,
  DEFAULT_SUPERADMIN_TAB,
  PROVISION_QUERY_PARAM,
  resolveSuperAdminTab,
} from '@/lib/superadmin-tabs';
import { DashboardPayload, Institution } from '@/types';

export default function SuperAdminDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isRootOwner, isLoading: isAuthLoading } = useRoleAuth();

  const rawTabParam = searchParams.get('tab');
  const currentTab = useMemo(
    () => resolveSuperAdminTab(rawTabParam, { isRootOwner, isAuthLoading }),
    [rawTabParam, isRootOwner, isAuthLoading]
  );

  const navigateToUrl = useCallback(
    (nextUrl: string, replace = false) => {
      const currentQuery = searchParams.toString();
      const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname;
      if (nextUrl === currentUrl) return;

      if (replace) {
        router.replace(nextUrl, { scroll: false });
      } else {
        router.push(nextUrl, { scroll: false });
      }
    },
    [pathname, router, searchParams]
  );

  const navigateToTab = useCallback(
    (tab: NavigationTab, options?: { replace?: boolean }) => {
      const safeTab = resolveSuperAdminTab(tab, { isRootOwner, isAuthLoading });
      const nextUrl = buildSuperAdminTabUrl(pathname, searchParams, safeTab);
      navigateToUrl(nextUrl, options?.replace);
    },
    [isAuthLoading, isRootOwner, navigateToUrl, pathname, searchParams]
  );

  useEffect(() => {
    if (isAuthLoading || rawTabParam === null) return;
    // Clean up invalid, redundant (?tab=dashboard), or unauthorized root-only params
    if (rawTabParam !== currentTab || currentTab === DEFAULT_SUPERADMIN_TAB) {
      const nextUrl = buildSuperAdminTabUrl(pathname, searchParams, currentTab);
      router.replace(nextUrl, { scroll: false });
    }
  }, [currentTab, isAuthLoading, pathname, rawTabParam, router, searchParams]);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [allInstitutions, setAllInstitutions] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const { success, error: toastError, info } = useToast();

  // Full-Screen Provisioning Studio State (URL-backed via ?provision=1)
  const isProvisioningScreen = searchParams.get(PROVISION_QUERY_PARAM) === '1';
  const [provisioningInitialData, setProvisioningInitialData] = useState<any>(null);
  const [selectedInstForCapacity, setSelectedInstForCapacity] = useState<Institution | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const openProvisioningScreen = useCallback(
    (initialData: any = null) => {
      setProvisioningInitialData(initialData);
      navigateToUrl(buildSuperAdminProvisionUrl(pathname, searchParams, true));
    },
    [navigateToUrl, pathname, searchParams]
  );

  const closeProvisioningScreen = useCallback(() => {
    setProvisioningInitialData(null);
    navigateToUrl(buildSuperAdminProvisionUrl(pathname, searchParams, false), true);
  }, [navigateToUrl, pathname, searchParams]);

  useEffect(() => {
    if (!isProvisioningScreen) {
      setProvisioningInitialData(null);
    }
  }, [isProvisioningScreen]);

  // Activated Credentials Modal State
  const [activatedCredentialsModal, setActivatedCredentialsModal] = useState<{
    institutionName: string;
    adminEmail: string;
    password: string;
    emailSent: boolean;
    domain?: string;
  } | null>(null);

  // Keep dashboard requests single-flight. The server already caches the payload;
  // automatic retry loops and 30-second forced refreshes made cold loads and normal
  // navigation wait on repeated full database queries.
  const dashboardRequestRef = React.useRef<Promise<void> | null>(null);
  const institutionsRequestRef = React.useRef<Promise<Institution[]> | null>(null);
  const institutionsLoadedRef = React.useRef(false);
  const lastDashboardFetchAtRef = React.useRef(0);

  const fetchDashboardData = async (forceRefresh = false) => {
    if (dashboardRequestRef.current) return dashboardRequestRef.current;

    const pending = (async () => {
      try {
        const url = forceRefresh ? '/api/dashboard?refresh=1' : '/api/dashboard';
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Dashboard request failed (${res.status})`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Dashboard data unavailable');
        setData(json.data);
        lastDashboardFetchAtRef.current = Date.now();
      } catch (err) {
        console.error('Failed to load dashboard:', err);
      } finally {
        setLoading(false);
        dashboardRequestRef.current = null;
      }
    })();

    dashboardRequestRef.current = pending;
    return pending;
  };

  const fetchAllInstitutions = async (forceRefresh = false): Promise<Institution[]> => {
    if (institutionsRequestRef.current) return institutionsRequestRef.current;

    const pending = (async () => {
      try {
        const url = forceRefresh ? '/api/institutions?refresh=1' : '/api/institutions';
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Institutions request failed (${res.status})`);
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Institution list unavailable');
        const institutions = (json.institutions || []) as Institution[];
        setAllInstitutions(institutions);
        institutionsLoadedRef.current = true;
        return institutions;
      } catch (err) {
        console.error('Failed to load all institutions:', err);
        return [];
      } finally {
        institutionsRequestRef.current = null;
      }
    })();

    institutionsRequestRef.current = pending;
    return pending;
  };

  const fetchDashboardDataRef = React.useRef(fetchDashboardData);
  fetchDashboardDataRef.current = fetchDashboardData;
  const fetchAllInstitutionsRef = React.useRef(fetchAllInstitutions);
  fetchAllInstitutionsRef.current = fetchAllInstitutions;

  useEffect(() => {
    // The dashboard API already returns its ten most recent institutions.
    // Defer the full, potentially large institution roster until a tab needs it.
    void fetchDashboardDataRef.current();

    const handleDataChanged = () => {
      void fetchDashboardDataRef.current();
      if (institutionsLoadedRef.current) {
        void fetchAllInstitutionsRef.current();
      }
    };

    const handleVisibility = () => {
      // Refresh only after a meaningful stale interval, not on every tab focus.
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastDashboardFetchAtRef.current > 120000
      ) {
        void fetchDashboardDataRef.current();
      }
    };

    window.addEventListener('platform-data-changed', handleDataChanged);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('platform-data-changed', handleDataChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (
      ['institutions', 'payments', 'analytics'].includes(currentTab) &&
      !institutionsLoadedRef.current
    ) {
      void fetchAllInstitutionsRef.current();
    }
  }, [currentTab]);

  const handleRefresh = async (options?: { silent?: boolean }) => {
    setIsRetrying(true);
    if (!options?.silent) {
      info('Synchronizing platform data with Supabase...');
    }
    try {
      const needsFullRoster = institutionsLoadedRef.current ||
        ['institutions', 'payments', 'analytics'].includes(currentTab);
      await Promise.all([
        fetchDashboardData(true),
        ...(needsFullRoster ? [fetchAllInstitutions(true)] : []),
      ]);
    } finally {
      setIsRetrying(false);
    }
  };

  // Status toggle handler
  const handleToggleStatus = async (inst: Institution, newStatus: string) => {
    try {
      const res = await fetch(`/api/institutions/${inst.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json();
      if (res.ok) {
        const updatedInstitution = json.institution as Partial<Institution> | undefined;
        const resolvedStatus = (updatedInstitution?.status ?? newStatus) as Institution['status'];
        const patchInstitution = (item: Institution): Institution =>
          item.id === inst.id
            ? { ...item, ...(updatedInstitution || {}), status: resolvedStatus }
            : item;
        setAllInstitutions((prev) => prev.map(patchInstitution));
        setData((prev) =>
          prev
            ? {
                ...prev,
                recentInstitutions: (prev.recentInstitutions || []).map(patchInstitution),
              }
            : prev
        );
        if (newStatus === 'active' && json.temporary_password) {
          setActivatedCredentialsModal({
            institutionName: inst.name,
            adminEmail: inst.contact_email || '',
            password: json.temporary_password,
            emailSent: json.emailStatus?.success ?? false,
            domain: inst.domain,
          });
        }
        success(`Institution "${inst.name}" updated to ${newStatus}`);
        // Let any older requests finish, so the refresh starts new ones
        await Promise.all([
          dashboardRequestRef.current,
          institutionsRequestRef.current,
        ]);
        await handleRefresh({ silent: true });
      } else {
        toastError(json.error || 'Failed to update institution status');
      }
    } catch (err: any) {
      console.error(err);
      toastError(err.message || 'Error updating institution status');
    }
  };

  // Export report (UTF-8 BOM CSV for Excel/Sheets)
  const handleGenerateReport = async () => {
    if (!data) return;
    try {
      const institutions = institutionsLoadedRef.current
        ? allInstitutions
        : await fetchAllInstitutionsRef.current();
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadCsv(
        `alpha_edu_hub_platform_report_${dateStamp}.csv`,
        ['Institution', 'Location', 'Plan', 'Students', 'Staff', 'Monthly Fee (INR)', 'Status'],
        institutions.map((i) => [
          i.name,
          i.location ?? '',
          i.plan_id ?? '',
          i.student_count ?? 0,
          i.staff_count ?? 0,
          i.monthly_fee ?? 0,
          i.status ?? '',
        ])
      );
      success('Platform summary report exported (CSV)');
    } catch {
      toastError('Failed to generate report export');
    }
  };

  // Greeting
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning, Administrator';
    if (hour < 17) return 'Good Afternoon, Administrator';
    return 'Good Evening, Administrator';
  };

  const formattedDate = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] relative">
      {/* Atmospheric Subtle Ambient Gradients & Texture */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {/* Top Sky Blue Aura */}
        <div className="absolute -top-[15%] left-[20%] w-[650px] h-[550px] rounded-full bg-gradient-to-br from-sky-100/50 via-blue-50/25 to-transparent blur-[120px]" />
        {/* Mid Slate-Blue Soft Glow */}
        <div className="absolute top-[35%] right-[5%] w-[600px] h-[600px] rounded-full bg-gradient-to-bl from-blue-100/40 via-sky-50/25 to-transparent blur-[130px]" />
        {/* Bottom Emerald Subtle Tint */}
        <div className="absolute bottom-[5%] left-[25%] w-[650px] h-[500px] rounded-full bg-gradient-to-tr from-emerald-100/25 via-slate-100/30 to-transparent blur-[140px]" />
        {/* Subtle Micro-Grid Texture */}
        <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:24px_24px] opacity-40" />
      </div>

      {/* 1. Constant Left Sidebar (Fixed in place) */}
      <Sidebar
        currentTab={currentTab}
        onTabChange={(tab) => {
          navigateToTab(tab);
        }}
        pendingCount={data?.summary?.pendingApprovalsCount ?? 0}
        activeInstitution={allInstitutions[0] || data?.recentInstitutions?.[0] || null}
      />

      {/* 2. Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative z-10">
        {/* Constant Top Navbar - Strict 70px Fixed Height, Zero Layout Shift */}
        <TopNav
          currentTab={currentTab}
          isProvisioningScreen={isProvisioningScreen}
          onRefresh={() => void handleRefresh({ silent: true })}
          searchQuery={searchQuery}
          onSearchChange={(query) => {
            setSearchQuery(query);
            if (query.trim() && (currentTab !== 'institutions' || isProvisioningScreen)) {
              navigateToTab('institutions', { replace: true });
            }
          }}
          onTabChange={(tab) => {
            navigateToTab(tab);
          }}
        />

        {/* Dynamic Scrollable Main Body Content */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <main className="p-8 max-w-7xl w-full mx-auto space-y-6">
          {loading ? (
            <DashboardSkeleton />
          ) : isProvisioningScreen ? (
            /* Dedicated Full-Screen Provisioning Studio */
            <ProvisionInstitutionScreen
              onBack={closeProvisioningScreen}
              onSuccess={() => {
                closeProvisioningScreen();
                success('Institution successfully created and provisioned!');
                void handleRefresh({ silent: true });
              }}
              plans={data?.subscriptionPlans || []}
              initialData={provisioningInitialData}
            />
          ) : !data && allInstitutions.length === 0 ? (
            <div className="h-96 flex flex-col items-center justify-center text-slate-500 bg-white/90 backdrop-blur-sm rounded-2xl border border-slate-200/80 p-8 shadow-xs">
              <p className="text-sm font-semibold text-slate-800 mb-1">Unable to connect to database engine</p>
              <p className="text-xs text-slate-500 mb-4 text-center max-w-md">
                The platform engine could not reach Supabase. Please verify connection credentials or retry.
              </p>
              <button
                onClick={() => void handleRefresh()}
                disabled={isRetrying}
                className="px-4 py-2 bg-[#3e83f7] text-white text-xs font-semibold rounded-xl hover:bg-[#2563eb] transition-colors flex items-center gap-2 shadow-xs disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
                {isRetrying ? 'Connecting to Supabase...' : 'Retry Connection'}
              </button>
            </div>
          ) : currentTab === 'institutions' ? (
            /* Dedicated Institutions View */
            <InstitutionsView
              institutions={allInstitutions.length > 0 ? allInstitutions : (data?.recentInstitutions || [])}
              onAddInstitution={() => openProvisioningScreen(null)}
              onSetCapacity={(inst) => setSelectedInstForCapacity(inst)}
              onToggleStatus={handleToggleStatus}
              onNavigateToOnboarding={() => navigateToTab('onboarding')}
            />
          ) : currentTab === 'onboarding' ? (
            /* Dedicated Onboarding & Approvals View */
            <OnboardingView
              onAddInstitution={() => openProvisioningScreen(null)}
              onSelectForProvisioning={(meetingData) => openProvisioningScreen(meetingData)}
              onRefreshDashboard={() => void handleRefresh({ silent: true })}
            />
          ) : currentTab === 'payments' ? (
            /* Dedicated Payments View */
            <PaymentsView institutions={allInstitutions} />
          ) : currentTab === 'analytics' && isRootOwner ? (
            /* Root Owner Only: Dedicated Analysis View */
            <AnalyticsView />
          ) : currentTab === 'destructive-finance' && isRootOwner ? (
            /* Root Owner Only: Destructive & Financial Guardrails */
            <DestructiveFinanceView onPlatformChanged={() => void handleRefresh({ silent: true })} />
          ) : currentTab === 'root-audit' && isRootOwner ? (
            /* Root Owner Only: Root Audit Trail & Impersonation Log */
            <RootAuditView />
          ) : currentTab === 'users' && isRootOwner ? (
            /* Root Owner Only: Dedicated Platform Users View */
            <PlatformUsersView />
          ) : currentTab === 'settings' ? (
            /* Dedicated Settings & Health View */
            <PlatformSettingsView services={data?.systemHealth || []} />
          ) : currentTab === 'audit-logs' ? (
            /* Dedicated Audit Logs View */
            <AuditLogsView />
          ) : currentTab === 'support' ? (
            /* Dedicated Support View */
            <PlatformSupportView />
          ) : currentTab === 'backups' && isRootOwner ? (
            /* Root Owner Only: Cloudflare R2 Backups & Disaster Recovery */
            <BackupsView />
          ) : (
            /* Dashboard View */
            <>
              {/* Clean Controls Strip (Redundant Greeting Banner Removed) */}
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80">
                <span className="px-2.5 py-0.5 text-[10px] font-bold bg-sky-50 text-[#3e83f7] rounded-full border border-sky-200">
                  Live Operations Active
                </span>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{formattedDate}</span>
                  </div>
                  <button
                    onClick={handleGenerateReport}
                    className="px-3.5 py-1.5 bg-[#3e83f7] hover:bg-[#2b73eb] text-white rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Report</span>
                  </button>
                </div>
              </div>

              {/* 4 Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  icon={Building}
                  iconBgColor="bg-sky-50"
                  iconTextColor="text-[#3e83f7]"
                  value={data?.summary?.totalInstitutions ?? allInstitutions.length ?? '—'}
                  label="Total Institutions"
                  trend={data?.summary?.institutionsTrend || '—'}
                />

                <StatCard
                  icon={Users}
                  iconBgColor="bg-sky-50"
                  iconTextColor="text-[#3e83f7]"
                  value={
                    data?.summary?.totalStudents != null
                      ? data.summary.totalStudents.toLocaleString()
                      : '—'
                  }
                  label="Total Students"
                  trend={data?.summary?.studentsTrend || '—'}
                />

                <StatCard
                  icon={GraduationCap}
                  iconBgColor="bg-emerald-50"
                  iconTextColor="text-emerald-600"
                  value={
                    data?.summary?.totalStaff != null
                      ? data.summary.totalStaff.toLocaleString()
                      : '—'
                  }
                  label="Total Staff"
                  trend={data?.summary?.staffTrend || '—'}
                />

                <StatCard
                  icon="₹"
                  iconBgColor="bg-amber-50"
                  iconTextColor="text-amber-600"
                  value={data?.summary?.monthlyRevenueFormatted || '—'}
                  label="Monthly Revenue"
                  trend={data?.summary?.revenueTrend || '—'}
                />
              </div>

              {/* Two Column Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column (8 of 12) */}
                <div className="lg:col-span-8 space-y-5">
                  <PlatformGrowthChart data={data?.growthHistory || []} />

                  <RecentInstitutionsTable
                    institutions={data?.recentInstitutions || []}
                    onViewAll={() => navigateToTab('institutions')}
                    onSetCapacity={(inst) => setSelectedInstForCapacity(inst)}
                    onToggleStatus={handleToggleStatus}
                  />
                </div>

                {/* Right Column (4 of 12) */}
                <div className="lg:col-span-4 space-y-5">
                  <QuickActionsCard
                    onAddInstitution={() => openProvisioningScreen(null)}
                    onReviewApplications={() => {
                      navigateToTab('onboarding');
                    }}
                    onManagePlans={() => {
                      navigateToTab('payments');
                    }}
                    onGenerateReport={handleGenerateReport}
                  />

                  <RecentActivityCard
                    activities={data?.recentActivities || []}
                  />
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>

      {/* Capacity Modal */}
      <SetCapacityModal
        institution={selectedInstForCapacity}
        isOpen={!!selectedInstForCapacity}
        onClose={() => setSelectedInstForCapacity(null)}
        onSuccess={() => void handleRefresh({ silent: true })}
      />

      {/* Activated Credentials Modal */}
      {activatedCredentialsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Institution Activated</h3>
                  <p className="text-xs text-slate-500">{activatedCredentialsModal.institutionName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivatedCredentialsModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3.5">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2.5">
                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Administrator Login</span>
                  <span className="text-xs font-mono font-semibold text-slate-800 select-all">{activatedCredentialsModal.adminEmail}</span>
                </div>
                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Temporary Password</span>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-sm font-mono font-bold text-[#3e83f7] select-all tracking-wider bg-white px-2 py-0.5 rounded border border-sky-100">{activatedCredentialsModal.password}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`Username: ${activatedCredentialsModal.adminEmail}\nPassword: ${activatedCredentialsModal.password}\nLogin Portal: https://alphaeduhub.in/login`);
                        success('Credentials copied to clipboard!');
                      }}
                      className="text-xs text-[#3e83f7] hover:text-[#2563eb] font-semibold flex items-center gap-1 cursor-pointer bg-sky-50 hover:bg-sky-100 px-2 py-1 rounded-lg transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              {activatedCredentialsModal.emailSent ? (
                <p className="text-xs text-emerald-600 font-medium flex items-center gap-1.5 bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-100">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  Credentials email successfully dispatched to administrator.
                </p>
              ) : (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block mb-0.5">Automated Dispatch Notice:</span>
                    Email service returned an unconfigured status. The credentials above have been saved safely in the database and can be copied directly.
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setActivatedCredentialsModal(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
