'use client';

import React, { useEffect, useState } from 'react';
import ErrorState from '@/components/ui/ErrorState';

export function PortalLoadingSkeleton() {
  return (
    <div className="space-y-4">
      {/* 4 Crisp KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white border border-slate-200 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-16 skel-bar" />
              <div className="h-6 w-6 skel-bar rounded-lg" />
            </div>
            <div className="h-6 w-14 skel-bar" />
          </div>
        ))}
      </div>

      {/* Single Defined Table Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="h-10 bg-slate-50 border-b border-slate-200 px-4 flex items-center gap-6">
          <div className="h-2.5 w-16 skel-bar" />
          <div className="h-2.5 w-28 skel-bar" />
          <div className="h-2.5 w-20 skel-bar hidden sm:block" />
          <div className="h-2.5 w-16 skel-bar ml-auto" />
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="px-4 py-3.5 flex items-center gap-6">
              <div className="h-3.5 w-20 skel-bar" />
              <div className="h-3.5 w-36 skel-bar" />
              <div className="h-3.5 w-24 skel-bar hidden sm:block" />
              <div className="h-4 w-14 skel-bar rounded-full ml-auto" />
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
