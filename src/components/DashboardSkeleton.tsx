'use client';

import React from 'react';

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="h-3.5 w-32 skel-bar mb-2" />
          <div className="h-7 w-64 skel-bar rounded-xl" />
          <div className="h-3 w-80 skel-bar mt-2" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 skel-bar rounded-xl" />
          <div className="h-9 w-9 skel-bar rounded-xl" />
        </div>
      </div>

      {/* 4 Stat Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-white rounded-2xl p-5 border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] h-32 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl skel-bar" />
              <div className="w-16 h-5 rounded-full skel-bar" />
            </div>
            <div>
              <div className="h-6 w-20 skel-bar" />
              <div className="h-3 w-28 skel-bar mt-2" />
            </div>
          </div>
        ))}
      </div>

      {/* Two Column Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] h-72 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl skel-bar" />
                <div className="space-y-1.5">
                  <div className="h-4 w-32 skel-bar" />
                  <div className="h-3 w-48 skel-bar" />
                </div>
              </div>
              <div className="w-24 h-7 rounded-xl skel-bar" />
            </div>
            <div className="h-40 w-full bg-slate-50 border border-slate-200/80 rounded-xl" />
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-4">
            <div className="h-4 w-36 skel-bar" />
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
              {[1, 2, 3].map((r) => (
                <div key={r} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="h-3.5 w-32 skel-bar" />
                  <div className="h-3.5 w-20 skel-bar" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="h-4 w-28 skel-bar" />
            {[1, 2, 3].map((b) => (
              <div key={b} className="h-11 w-full bg-slate-50 border border-slate-200/80 rounded-xl px-3 flex items-center">
                <div className="h-3 w-28 skel-bar" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
