'use client';

import { PortalRouteError } from '@/components/ui/PortalBoundary';

export default function ResultsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalRouteError error={error} reset={reset} portalLabel="the Results module" />;
}
