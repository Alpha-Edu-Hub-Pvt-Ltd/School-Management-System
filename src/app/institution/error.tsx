'use client';

import { PortalRouteError } from '@/components/ui/PortalBoundary';

export default function InstitutionError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalRouteError error={error} reset={reset} portalLabel="the Institution Portal" />;
}
