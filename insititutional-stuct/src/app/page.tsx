'use client';

import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Building,
  Users,
  GraduationCap,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Sidebar, NavigationTab } from '@/components/Sidebar';
import { TopNav } from '@/components/TopNav';
import { StatCard } from '@/components/StatCard';
import { PlatformGrowthChart } from '@/components/PlatformGrowthChart';
import { RecentInstitutionsTable } from '@/components/RecentInstitutionsTable';
import { QuickActionsCard } from '@/components/QuickActionsCard';
import { RecentActivityCard } from '@/components/RecentActivityCard';
import { AddInstitutionModal } from '@/components/AddInstitutionModal';
import { ProvisionInstitutionScreen } from '@/components/views/ProvisionInstitutionScreen';
import { SetCapacityModal } from '@/components/SetCapacityModal';
import { InstitutionsView } from '@/components/InstitutionsView';
import { OnboardingView } from '@/components/views/OnboardingView';
import { SubscriptionsView } from '@/components/views/SubscriptionsView';
import { PaymentsView } from '@/components/views/PaymentsView';
import { AnalyticsView } from '@/components/views/AnalyticsView';
import { PlatformUsersView } from '@/components/views/PlatformUsersView';
import { PlatformSettingsView } from '@/components/views/PlatformSettingsView';
import { AuditLogsView } from '@/components/views/AuditLogsView';
import { PlatformSupportView } from '@/components/views/PlatformSupportView';
import { DashboardSkeleton } from '@/components/DashboardSkeleton';
import { useToast } from '@/context/ToastContext';
import { DashboardPayload, Institution } from '@/types';

export default function SuperAdminDashboard() {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('dashboard');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [allInstitutions, setAllInstitutions] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const { success, error: toastError, info } = useToast();

  // Full-Screen Provisioning Studio State (replaces floating popup modal)
  const [isProvisioningScreen, setIsProvisioningScreen] = useState(false);
  const [provisioningInitialData, setProvisioningInitialData] = useState<any>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedInstForCapacity, setSelectedInstForCapacity] = useState<Institution | null>(null);

  // Fetch dashboard payload
  const fetchDashboardData = async () => {
    try {
      const res = await fetch('/api/dashboard');
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch institutions
  const fetchAllInstitutions = async () => {
    try {
      const res = await fetch('/api/institutions');
      const json = await res.json();
      if (json.success) {
        setAllInstitutions(json.institutions || []);
      }
    } catch (err) {
      console.error('Failed to load all institutions:', err);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    fetchAllInstitutions();

    const handleDataChanged = () => {
      fetchDashboardData();
      fetchAllInstitutions();
    };

    window.addEventListener('platform-data-changed', handleDataChanged);
    return () => {
      window.removeEventListener('platform-data-changed', handleDataChanged);
    };
  }, []);

  const handleRefresh = () => {
    info('Synchronizing platform telemetry with Supabase...');
    fetchDashboardData();
    fetchAllInstitutions();
  };

  // Status toggle handler
  const handleToggleStatus = async (inst: Institution, newStatus: string) => {
    try {
      const res = await fetch(`/api/institutions/${inst.id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        success(`Institution "${inst.name}" updated to ${newStatus}`);
        handleRefresh();
      } else {
        toastError('Failed to update institution status');
      }
    } catch (err: any) {
      console.error(err);
      toastError(err.message || 'Error updating institution status');
    }
  };

  // Export report
  const handleGenerateReport = () => {
    if (!data) return;
    try {
      const reportData = {
        generatedAt: new Date().toISOString(),
        superAdmin: 'Platform Administrator',
        summary: data.summary,
        institutionsCount: allInstitutions.length,
        institutions: allInstitutions.map((i) => ({
          name: i.name,
          location: i.location,
          plan: i.plan_id,
          students: i.student_count,
          staff: i.staff_count,
          monthlyFee: i.monthly_fee,
          status: i.status,
        })),
      };

      const blob = new Blob([JSON.stringify(reportData, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `alpha_edu_hub_platform_report_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      success('Platform telemetry summary report exported (JSON)');
    } catch (err: any) {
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
        {/* Top Indigo Aura */}
        <div className="absolute -top-[15%] left-[20%] w-[650px] h-[550px] rounded-full bg-gradient-to-br from-indigo-100/50 via-purple-50/30 to-transparent blur-[120px]" />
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
          setIsProvisioningScreen(false);
          setCurrentTab(tab);
        }}
        pendingCount={data?.summary?.pendingApprovalsCount ?? 0}
        activeInstitution={allInstitutions[0] || null}
      />

      {/* 2. Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative z-10">
        {/* Constant Top Navbar - Strict 70px Fixed Height, Zero Layout Shift */}
        <TopNav
          searchQuery={searchQuery}
          onSearchChange={(query) => {
            setSearchQuery(query);
            if (query.trim() && currentTab !== 'institutions') {
              setIsProvisioningScreen(false);
              setCurrentTab('institutions');
            }
          }}
          onTabChange={(tab) => {
            setIsProvisioningScreen(false);
            setCurrentTab(tab);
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
              onBack={() => setIsProvisioningScreen(false)}
              onSuccess={() => {
                setIsProvisioningScreen(false);
                success('Institution successfully created and provisioned!');
                handleRefresh();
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
                onClick={handleRefresh}
                className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Connection
              </button>
            </div>
          ) : currentTab === 'institutions' ? (
            /* Dedicated Institutions View */
            <InstitutionsView
              institutions={allInstitutions}
              onAddInstitution={() => {
                setProvisioningInitialData(null);
                setIsProvisioningScreen(true);
              }}
              onSetCapacity={(inst) => setSelectedInstForCapacity(inst)}
              onToggleStatus={handleToggleStatus}
              onNavigateToOnboarding={() => setCurrentTab('onboarding')}
            />
          ) : currentTab === 'onboarding' ? (
            /* Dedicated Onboarding & Approvals View */
            <OnboardingView
              onAddInstitution={() => {
                setProvisioningInitialData(null);
                setIsProvisioningScreen(true);
              }}
              onSelectForProvisioning={(meetingData) => {
                setProvisioningInitialData(meetingData);
                setIsProvisioningScreen(true);
              }}
              onRefreshDashboard={handleRefresh}
            />
          ) : currentTab === 'subscriptions' ? (
            /* Dedicated Subscriptions View */
            <SubscriptionsView
              plans={data?.subscriptionPlans || []}
              institutions={allInstitutions}
            />
          ) : currentTab === 'payments' ? (
            /* Dedicated Payments View */
            <PaymentsView institutions={allInstitutions} />
          ) : currentTab === 'analytics' ? (
            /* Dedicated Analytics View */
            <AnalyticsView
              growthHistory={data?.growthHistory || []}
              institutions={allInstitutions}
            />
          ) : currentTab === 'users' ? (
            /* Dedicated Platform Users View */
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
          ) : (
            /* Dashboard View */
            <>
              {/* Header Greeting */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
                    Platform Administrator
                  </div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                    {getGreeting()}
                  </h1>
                  <p className="text-xs text-slate-500 font-normal mt-0.5">
                    Live operational telemetry and institutional management across connected tenants.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-white/90 backdrop-blur-sm border border-slate-200/90 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{formattedDate}</span>
                  </div>
                  <button
                    onClick={handleRefresh}
                    title="Refresh data"
                    className="p-2 bg-white/90 backdrop-blur-sm border border-slate-200/90 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-50 shadow-2xs transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleGenerateReport}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-2xs flex items-center gap-1.5 transition-all"
                  >
                    Export Report
                  </button>
                </div>
              </div>

              {/* 4 Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  icon={Building}
                  iconBgColor="bg-sky-50"
                  iconTextColor="text-sky-600"
                  value={data?.summary?.totalInstitutions ?? allInstitutions.length ?? 1}
                  label="Total Institutions"
                  trend={data?.summary?.institutionsTrend || '1 active tenant'}
                />

                <StatCard
                  icon={Users}
                  iconBgColor="bg-purple-50"
                  iconTextColor="text-purple-600"
                  value={
                    data?.summary?.totalStudents != null
                      ? data.summary.totalStudents.toLocaleString()
                      : '1'
                  }
                  label="Total Students"
                  trend={data?.summary?.studentsTrend || '1 enrolled student'}
                />

                <StatCard
                  icon={GraduationCap}
                  iconBgColor="bg-emerald-50"
                  iconTextColor="text-emerald-600"
                  value={
                    data?.summary?.totalStaff != null
                      ? data.summary.totalStaff.toLocaleString()
                      : '1'
                  }
                  label="Total Staff"
                  trend={data?.summary?.staffTrend || '1 active faculty'}
                />

                <StatCard
                  icon="₹"
                  iconBgColor="bg-amber-50"
                  iconTextColor="text-amber-600"
                  value={data?.summary?.monthlyRevenueFormatted || '₹15.0k'}
                  label="Monthly Revenue"
                  trend={data?.summary?.revenueTrend || 'Active MRR'}
                />
              </div>

              {/* Two Column Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column (8 of 12) */}
                <div className="lg:col-span-8 space-y-5">
                  <PlatformGrowthChart data={data?.growthHistory || []} />

                  <RecentInstitutionsTable
                    institutions={allInstitutions}
                    onViewAll={() => setCurrentTab('institutions')}
                    onSetCapacity={(inst) => setSelectedInstForCapacity(inst)}
                    onToggleStatus={handleToggleStatus}
                  />
                </div>

                {/* Right Column (4 of 12) */}
                <div className="lg:col-span-4 space-y-5">
                  <QuickActionsCard
                    onAddInstitution={() => {
                      setProvisioningInitialData(null);
                      setIsProvisioningScreen(true);
                    }}
                    onReviewApplications={() => {
                      setIsProvisioningScreen(false);
                      setCurrentTab('onboarding');
                    }}
                    onManagePlans={() => {
                      setIsProvisioningScreen(false);
                      setCurrentTab('subscriptions');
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

      {/* Creation / Edit Modals */}
      <AddInstitutionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={handleRefresh}
        plans={data?.subscriptionPlans || []}
      />

      <SetCapacityModal
        institution={selectedInstForCapacity}
        isOpen={!!selectedInstForCapacity}
        onClose={() => setSelectedInstForCapacity(null)}
        onSuccess={handleRefresh}
      />
    </div>
  );
}
