'use client';

import React from 'react';
import { BarChart3, TrendingUp, Users, GraduationCap, Activity, Building2 } from 'lucide-react';
import { MetricsHistoryPoint, Institution, DashboardPayload } from '@/types';
import { PlatformGrowthChart } from '@/components/PlatformGrowthChart';
import { RecentActivityCard } from '@/components/RecentActivityCard';

interface AnalyticsViewProps {
  growthHistory: MetricsHistoryPoint[];
  institutions: Institution[];
  recentActivities?: DashboardPayload['recentActivities'];
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  growthHistory,
  institutions,
  recentActivities = [],
}) => {
  const activeInstitutions = institutions.filter((i) => i.status === 'active');
  const students = institutions.reduce((sum, i) => sum + Number(i.student_count ?? 0), 0);
  const staff = institutions.reduce((sum, i) => sum + Number(i.staff_count ?? 0), 0);
  const maxCap = institutions.reduce((sum, i) => sum + Number(i.max_student_capacity ?? 0), 0);
  const capUsage = maxCap > 0 ? Math.min(100, Math.round((students / maxCap) * 100)) : 0;

  const totalRevenue = activeInstitutions.reduce(
    (sum, i) => sum + parseFloat(String(i.monthly_fee ?? 0)),
    0
  );

  const maxStudentsInSchool = Math.max(
    1,
    ...institutions.map((i) => Number(i.max_student_capacity || i.student_count || 1))
  );

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-[#3e83f7]" />
          </div>
          <span className="text-2xl font-bold text-slate-900 block mt-1.5">
            {students.toLocaleString()}
          </span>
          <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
            Across {activeInstitutions.length} active school{activeInstitutions.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Faculty</span>
            <GraduationCap className="w-4 h-4 text-emerald-600" />
          </div>
          <span className="text-2xl font-bold text-slate-900 block mt-1.5">
            {staff.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            Ratio 1:{staff > 0 ? Math.round(students / staff) : students}
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Seat Utilization</span>
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </div>
          <span className="text-2xl font-bold text-[#3e83f7] block mt-1.5">{capUsage}%</span>
          <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">
            {students.toLocaleString()} / {maxCap.toLocaleString()} seats
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Active MRR</span>
            <TrendingUp className="w-4 h-4 text-amber-600" />
          </div>
          <span className="text-2xl font-bold text-slate-900 block mt-1.5">
            ₹{Math.round(totalRevenue).toLocaleString('en-IN')}
          </span>
          <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
            Live recurring platform yield
          </span>
        </div>
      </div>

      {/* Main Chart + Live Platform Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          <PlatformGrowthChart data={growthHistory} />

          {/* Per-Institution Capacity & Enrollment Bars */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#3e83f7]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Institution Enrollment &amp; Capacity Chart
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {institutions.length} tenants
              </span>
            </div>

            <div className="space-y-3">
              {institutions.slice(0, 8).map((inst) => {
                const enrolled = Number(inst.student_count ?? 0);
                const cap = Number(inst.max_student_capacity || enrolled || 1);
                const pct = Math.min(100, Math.round((enrolled / cap) * 100));
                const scaleWidth = Math.max(6, Math.round((cap / maxStudentsInSchool) * 100));
                return (
                  <div key={inst.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 truncate max-w-[240px]">
                        {inst.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {enrolled} / {cap} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-200/70 rounded-full overflow-hidden"
                        style={{ width: `${scaleWidth}%` }}
                      >
                        <div
                          className="h-full bg-[#3e83f7] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Platform Activities */}
        <div className="lg:col-span-4 space-y-5">
          <RecentActivityCard activities={recentActivities} />

          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">Monthly Revenue Trajectory</h3>
            </div>
            <div className="space-y-2 text-xs">
              {growthHistory.slice(-6).map((g) => {
                const rev = parseFloat(String(g.monthly_revenue || 0));
                const maxRev = Math.max(
                  1,
                  ...growthHistory.slice(-6).map((x) => parseFloat(String(x.monthly_revenue || 0)))
                );
                const barPct = Math.max(4, Math.round((rev / maxRev) * 100));
                return (
                  <div key={`${g.year}-${g.month_index}-${g.month_label}`} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600">
                        {g.month_label} {g.year}
                      </span>
                      <span className="font-mono font-bold text-slate-800">
                        ₹{rev.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
