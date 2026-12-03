'use client';

import { PortalRouteError } from '@/components/ui/PortalBoundary';

export default function ClassesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalRouteError error={error} reset={reset} portalLabel="the Classes module" />;
}
