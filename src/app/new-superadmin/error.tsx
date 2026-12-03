'use client';

import { PortalRouteError } from '@/components/ui/PortalBoundary';

export default function NewSuperAdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <PortalRouteError error={error} reset={reset} portalLabel="the Super Admin Console" />;
}
