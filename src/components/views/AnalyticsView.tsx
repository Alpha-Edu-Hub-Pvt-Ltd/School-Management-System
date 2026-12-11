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
  const activeInstitutions = institutions.filter((i) => i.status === 'active');
  const activeInst = activeInstitutions[0] || institutions[0];
  const students = institutions.reduce((sum, i) => sum + Number(i.student_count ?? 0), 0);
  const staff = institutions.reduce((sum, i) => sum + Number(i.staff_count ?? 0), 0);
  const maxCap = institutions.reduce((sum, i) => sum + Number(i.max_student_capacity ?? 0), 0);
  const capUsage = maxCap > 0 ? Math.min(100, Math.round((students / maxCap) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Total Students Hosted</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">{students}</span>
          <span className="text-[10px] text-emerald-600 font-medium mt-0.5 block">
            {activeInstitutions.length} Active Tenant{activeInstitutions.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Total Faculty on Platform</span>
          <span className="text-2xl font-bold text-slate-900 block mt-1">{staff}</span>
          <span className="text-[10px] text-slate-500 font-medium mt-0.5 block">Ratio: 1:{staff > 0 ? Math.round(students / staff) : (students > 0 ? students : 0)}</span>
        </div>

        <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-4 border border-slate-200/70 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-400 block">Quota Utilization</span>
          <span className="text-2xl font-bold text-[#3e83f7] block mt-1">{capUsage}%</span>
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
                  <span className="text-[11px] text-[#3e83f7] font-bold">{capUsage}% Quota Used</span>
                </div>
                <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                  <div className="bg-[#3e83f7] h-full rounded-full" style={{ width: `${capUsage}%` }} />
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
            {growthHistory.slice(-6).map((g) => {
              const count = Number(g.active_institutions || 0);
              return (
                <div key={`${g.year}-${g.month_index}-${g.month_label}`} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50">
                  <span className="font-medium text-slate-700">{g.month_label} {g.year}</span>
                  <span className="text-slate-500 font-semibold">{count} active {count === 1 ? 'institution' : 'institutions'}</span>
                  <span className="text-slate-800 font-bold">₹{parseFloat(g.monthly_revenue.toString()).toLocaleString('en-IN')}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
