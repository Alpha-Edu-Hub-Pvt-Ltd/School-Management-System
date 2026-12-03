'use client';

import React, { useEffect, useState } from 'react';
import ErrorState from '@/components/ui/ErrorState';

export function PortalLoadingSkeleton() {
  return (
    <div className="min-h-[60vh] p-6 space-y-6 animate-pulse">
      <div className="fixed inset-x-0 top-0 z-[9999] h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-sky-400" />
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-52 bg-slate-200 rounded-lg" />
          <div className="h-3.5 w-80 bg-slate-100 rounded-lg" />
        </div>
        <div className="h-9 w-32 bg-slate-200 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div className="h-3 w-24 bg-slate-100 rounded" />
            <div className="h-7 w-16 bg-slate-200 rounded-md" />
          </div>
        ))}
      </div>
      <div className="h-72 bg-white border border-slate-200/80 rounded-2xl" />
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
