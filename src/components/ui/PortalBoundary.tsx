'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import ErrorState from '@/components/ui/ErrorState';

export function PortalLoadingSkeleton() {
  return (
    <div className="min-h-[340px] w-full flex items-center justify-center p-6">
      <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] text-xs font-medium text-slate-600">
        <Loader2 className="w-4 h-4 text-[#185adb] animate-spin shrink-0" />
        <span>Loading...</span>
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
