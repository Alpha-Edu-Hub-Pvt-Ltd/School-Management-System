'use client';

import React, { useEffect, useState } from 'react';
import ErrorState from '@/components/ui/ErrorState';

export function PortalLoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {/* Toolbar skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200/70">
        <div className="h-6 w-28 bg-slate-200/80 rounded-full" />
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 bg-slate-100 border border-slate-200/70 rounded-xl" />
          <div className="h-9 w-28 bg-slate-100 border border-slate-200/70 rounded-xl" />
          <div className="h-9 w-36 bg-slate-200/80 rounded-xl" />
        </div>
      </div>

      {/* 4 KPI cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white border border-slate-200/75 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-16 bg-slate-100 rounded" />
              <div className="h-7 w-7 bg-slate-100 rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <div className="h-6 w-14 bg-slate-200/80 rounded-md" />
              <div className="h-3 w-24 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* Filter bar skeleton */}
      <div className="bg-white border border-slate-200/75 rounded-xl p-2.5 flex flex-wrap items-center gap-2.5">
        <div className="h-8 flex-1 min-w-[200px] bg-slate-100 rounded-lg" />
        <div className="h-8 w-28 bg-slate-100 rounded-lg" />
        <div className="h-8 w-24 bg-slate-100 rounded-lg" />
        <div className="h-8 w-24 bg-slate-100 rounded-lg" />
      </div>

      {/* Data table skeleton */}
      <div className="bg-white border border-slate-200/75 rounded-2xl overflow-hidden">
        <div className="h-10 bg-slate-50/80 border-b border-slate-200/70 px-4 flex items-center gap-6">
          <div className="h-3 w-16 bg-slate-200/70 rounded" />
          <div className="h-3 w-28 bg-slate-200/70 rounded" />
          <div className="h-3 w-20 bg-slate-200/70 rounded" />
          <div className="h-3 w-28 bg-slate-200/70 rounded hidden sm:block" />
          <div className="h-3 w-20 bg-slate-200/70 rounded ml-auto" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="px-4 py-3 flex items-center gap-6">
              <div className="h-4 w-20 bg-slate-100 rounded" />
              <div className="h-4 w-32 bg-slate-200/70 rounded" />
              <div className="h-4 w-16 bg-slate-100 rounded" />
              <div className="h-4 w-28 bg-slate-100 rounded hidden sm:block" />
              <div className="h-5 w-14 bg-slate-100 rounded-full ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PortalRouteError({
  error,
  reset,
  portalLabel = 'this section',
}: {
  error: Error & { digest?: string };
  reset: () => void;
  portalLabel?: string;
}) {
  const [errorId, setErrorId] = useState('');

  useEffect(() => {
    const id = error.digest || `AEH-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    setErrorId(id);
    console.error(`[PORTAL-ERROR] [${portalLabel}] [${id}]`, error);
  }, [error, portalLabel]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-slate-50/50 rounded-xl border border-slate-100 p-4 m-4">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 max-w-md w-full">
        <ErrorState
          title="Something went wrong"
          message={`We couldn't load ${portalLabel}. Your saved records remain intact.`}
          errorId={errorId}
          onRetry={reset}
          showHome={true}
        />
      </div>
    </div>
  );
}
