'use client';

import React from 'react';
import { CampusPortalShell } from '@/components/institution/CampusPortalShell';

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return <CampusPortalShell>{children}</CampusPortalShell>;
}
