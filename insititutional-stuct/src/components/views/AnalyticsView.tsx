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
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50/90 border border-indigo-100 text-indigo-700 text-[10px] font-mono font-semibold tracking-wider uppercase mb-1">
          Telemetry & Intelligence
        </div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          Platform Analytics & Capacity Telemetry
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Aggregated tenant growth metrics, student-to-faculty ratios, and infrastructure load
        </p>
      </div>

      {/* Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Total Students Hosted</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">{students}</span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">1 Active Tenant (Test)</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Total Faculty on Platform</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">{staff}</span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">Ratio: 1:{staff > 0 ? Math.round(students / staff) : (students > 0 ? students : 0)}</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Quota Utilization</span>
          <span className="text-2xl font-bold text-indigo-600 block mt-1">{capUsage}%</span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">{students} of {maxCap} allocated cap</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Platform Health Score</span>
          <span className="text-2xl font-bold text-emerald-600 block mt-1">99.8 / 100</span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">Optimal response time</span>
        </div>
      </div>

      {/* Analytics Detail Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Tenant Capacity Breakdown</h3>
          <div className="space-y-3 text-xs">
            {activeInst && (
              <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-800">{activeInst.name}</span>
                  <span className="text-[11px] text-indigo-600 font-bold">{capUsage}% Quota Used</span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${capUsage}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 pt-0.5">
                  <span>Enrolled: {activeInst.student_count} students</span>
                  <span>Max Limit: {activeInst.max_student_capacity}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.03)] space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Platform Growth Velocity</h3>
          <p className="text-xs text-slate-400">
            6-month historical trajectory of provisioned educational institutions.
          </p>
          <div className="space-y-2 text-xs">
            {growthHistory.map((g) => (
              <div key={g.month_label} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50">
                <span className="font-medium text-slate-700">{g.month_label} {g.year}</span>
                <span className="text-slate-500 font-semibold">{g.active_institutions} active institution</span>
                <span className="text-slate-800 font-bold">₹{parseFloat(g.monthly_revenue.toString()).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
