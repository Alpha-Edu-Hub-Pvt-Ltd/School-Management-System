import React from 'react';
import { CampusPortalShell } from '@/components/institution/CampusPortalShell';

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  return <CampusPortalShell>{children}</CampusPortalShell>;
}
