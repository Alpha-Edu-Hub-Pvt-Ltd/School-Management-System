'use client';

import React from 'react';
import {
  Zap,
  Plus,
  FileCheck2,
  GraduationCap,
  BarChart2,
  ChevronRight,
} from 'lucide-react';

interface QuickActionsCardProps {
  onAddInstitution: () => void;
  onReviewApplications: () => void;
  onManagePlans: () => void;
  onGenerateReport: () => void;
}

export const QuickActionsCard: React.FC<QuickActionsCardProps> = ({
  onAddInstitution,
  onReviewApplications,
  onManagePlans,
  onGenerateReport,
}) => {
  const actions = [
    {
      label: 'Add Institution',
      icon: Plus,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50',
      onClick: onAddInstitution,
    },
    {
      label: 'Review Applications',
      icon: FileCheck2,
      iconColor: 'text-emerald-600',
      iconBg: 'bg-emerald-50',
      onClick: onReviewApplications,
    },
    {
      label: 'Manage Plans',
      icon: GraduationCap,
      iconColor: 'text-indigo-600',
      iconBg: 'bg-indigo-50',
      onClick: onManagePlans,
    },
    {
      label: 'Generate Report',
      icon: BarChart2,
      iconColor: 'text-purple-600',
      iconBg: 'bg-purple-50',
      onClick: onGenerateReport,
    },
  ];

  return (
    <div className="bg-white/85 backdrop-blur-sm rounded-2xl p-6 border border-slate-200/70 shadow-2xs hover:shadow-md transition-all duration-200">
      {/* Header */}
      <div className="flex items-center gap-3 mb-5">
        <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-2xs flex-shrink-0">
          <Zap className="w-4.5 h-4.5 fill-indigo-600" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 leading-tight">Quick Actions</h3>
          <p className="text-xs text-slate-500 mt-0.5">Frequent administrative shortcuts</p>
        </div>
      </div>

      {/* Action Buttons List */}
      <div className="space-y-2.5">
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.label}
              onClick={act.onClick}
              className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200/70 hover:border-indigo-200 hover:bg-indigo-50/40 hover:shadow-2xs transition-all group text-left"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-lg ${act.iconBg} ${act.iconColor} flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform shadow-2xs`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-slate-800 group-hover:text-indigo-700 transition-colors">
                  {act.label}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
