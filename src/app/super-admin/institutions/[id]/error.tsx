'use client';

import { PortalRouteError } from '@/components/ui/PortalBoundary';

export default function SuperAdminInstitutionDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalRouteError error={error} reset={reset} portalLabel="Tenant Inspector" />;
}
