'use client';

import React from 'react';

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="h-4 w-32 bg-slate-200/80 rounded-md mb-2" />
          <div className="h-7 w-64 bg-slate-200/80 rounded-xl" />
          <div className="h-3.5 w-96 bg-slate-200/60 rounded-md mt-2" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-32 bg-slate-200/70 rounded-xl" />
          <div className="h-9 w-9 bg-slate-200/70 rounded-xl" />
          <div className="h-9 w-28 bg-slate-200/70 rounded-xl" />
        </div>
      </div>

      {/* 4 Stat Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-white/80 rounded-2xl p-5 border border-slate-200/70 shadow-2xs h-32 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-slate-200/70" />
              <div className="w-20 h-5 rounded-full bg-slate-200/60" />
            </div>
            <div>
              <div className="h-6 w-24 bg-slate-200/80 rounded-lg" />
              <div className="h-3 w-32 bg-slate-200/50 rounded-md mt-2" />
            </div>
          </div>
        ))}
      </div>

      {/* Two Column Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (8 of 12) */}
        <div className="lg:col-span-8 space-y-5">
          {/* Chart Skeleton */}
          <div className="bg-white/80 rounded-2xl p-6 border border-slate-200/70 shadow-2xs h-72 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-200/70" />
                <div>
                  <div className="h-4 w-32 bg-slate-200/80 rounded-md" />
                  <div className="h-3 w-48 bg-slate-200/60 rounded-md mt-1.5" />
                </div>
              </div>
              <div className="w-24 h-7 rounded-xl bg-slate-200/60" />
            </div>
            <div className="h-40 w-full bg-slate-100/70 rounded-xl flex items-center justify-center">
              <div className="h-24 w-11/12 border-b border-dashed border-slate-200" />
            </div>
          </div>

          {/* Table Skeleton */}
          <div className="bg-white/80 rounded-2xl p-6 border border-slate-200/70 shadow-2xs h-64 space-y-4">
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-200/70" />
                <div>
                  <div className="h-4 w-36 bg-slate-200/80 rounded-md" />
                  <div className="h-3 w-48 bg-slate-200/60 rounded-md mt-1.5" />
                </div>
              </div>
              <div className="w-16 h-5 rounded-md bg-slate-200/60" />
            </div>
            <div className="space-y-3 pt-2">
              {[1, 2, 3].map((r) => (
                <div key={r} className="h-10 w-full bg-slate-100/70 rounded-xl" />
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (4 of 12) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Actions Skeleton */}
          <div className="bg-white/80 rounded-2xl p-6 border border-slate-200/70 shadow-2xs space-y-4">
            <div className="flex items-center gap-3 pb-1">
              <div className="w-9 h-9 rounded-xl bg-slate-200/70" />
              <div className="h-4 w-28 bg-slate-200/80 rounded-md" />
            </div>
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((b) => (
                <div key={b} className="h-12 w-full bg-slate-100/70 rounded-xl" />
              ))}
            </div>
          </div>

          {/* Activity Skeleton */}
          <div className="bg-white/80 rounded-2xl p-6 border border-slate-200/70 shadow-2xs space-y-4">
            <div className="flex items-center gap-3 pb-1">
              <div className="w-9 h-9 rounded-xl bg-slate-200/70" />
              <div className="h-4 w-28 bg-slate-200/80 rounded-md" />
            </div>
            <div className="space-y-3 pt-2">
              {[1, 2, 3].map((b) => (
                <div key={b} className="h-10 w-full bg-slate-100/70 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
