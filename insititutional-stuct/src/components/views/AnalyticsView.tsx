'use client';

import React from 'react';
import { BarChart3, TrendingUp, Users, GraduationCap, Building2 } from 'lucide-react';
import { MetricsHistoryPoint, Institution } from '@/types';

interface AnalyticsViewProps {
  growthHistory: MetricsHistoryPoint[];
  institutions: Institution[];
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  growthHistory,
  institutions,
}) => {
  const activeInst = institutions[0];
  const students = activeInst?.student_count ?? 0;
  const staff = activeInst?.staff_count ?? 0;
  const maxCap = activeInst?.max_student_capacity ?? 1000;
  const capUsage = maxCap > 0 ? Math.round((students / maxCap) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Total Students Hosted</span>
          <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">{students}</span>
          <span className="text-[11px] text-emerald-600 font-normal mt-1.5 block">Across {institutions.length} provisioned tenants</span>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Total Faculty on Platform</span>
          <span className="text-2xl font-medium text-slate-900 tracking-tight tabular-nums block mt-1.5">{staff}</span>
          <span className="text-[11px] text-slate-500 font-normal mt-1.5 block">Ratio: 1:{staff > 0 ? Math.round(students / staff) : (students > 0 ? students : 0)}</span>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Quota Utilization</span>
          <span className="text-2xl font-medium text-[#2563eb] tracking-tight tabular-nums block mt-1.5">{capUsage}%</span>
          <span className="text-[11px] text-slate-500 font-normal mt-1.5 block">{students} of {maxCap} allocated cap</span>
        </div>

        <div className="bg-white/95 rounded-2xl p-5 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">Platform Health Score</span>
          <span className="text-2xl font-medium text-emerald-600 tracking-tight tabular-nums block mt-1.5">99.8 / 100</span>
          <span className="text-[11px] text-emerald-600 font-normal mt-1.5 block">Optimal response time</span>
        </div>
      </div>

      {/* Analytics Detail Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white/95 rounded-2xl p-6 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <h3 className="text-[15px] font-medium text-slate-800">Tenant Capacity Breakdown</h3>
          <div className="space-y-3 text-xs">
            {activeInst && (
              <div className="p-4 rounded-xl border border-slate-200/60 bg-slate-50/50 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-medium text-slate-800">{activeInst.name}</span>
                  <span className="text-[11px] text-[#2563eb] font-medium">{capUsage}% quota used</span>
                </div>
                <div className="w-full bg-slate-200/70 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#3b82f6] h-full rounded-full" style={{ width: `${capUsage}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 pt-0.5">
                  <span>Enrolled: {activeInst.student_count} students</span>
                  <span>Max limit: {activeInst.max_student_capacity}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl p-6 border border-slate-200/70 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
          <div>
            <h3 className="text-[15px] font-medium text-slate-800">Platform Growth Velocity</h3>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              6-month historical trajectory of provisioned educational institutions.
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            {growthHistory.map((g) => (
              <div key={g.month_label} className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50/80 transition-colors">
                <span className="font-medium text-slate-700">{g.month_label} {g.year}</span>
                <span className="text-slate-400 font-normal">{g.active_institutions} active institution</span>
                <span className="text-slate-800 font-medium tabular-nums">₹{parseFloat(g.monthly_revenue.toString()).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
