'use client';

import React from 'react';
import { CampusPortalShell } from '@/components/institution/CampusPortalShell';

export default function ExamControllerLayout({ children }: { children: React.ReactNode }) {
  return <CampusPortalShell>{children}</CampusPortalShell>;
}
