'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-5">
      {/* 4 Even Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] h-24 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 skel-bar" />
              <div className="w-7 h-7 rounded-lg skel-bar" />
            </div>
            <div className="h-6 w-16 skel-bar" />
          </div>
        ))}
      </div>

      {/* Clean Centered Status Panel */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] min-h-[260px] flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-600">
          <Loader2 className="w-4 h-4 text-[#185adb] animate-spin" />
          <span>Loading workspace...</span>
        </div>
      </div>
    </div>
  );
};
