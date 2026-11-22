'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';
import { ToastProvider } from '../../../insititutional-stuct/src/context/ToastContext';
import { RoleAuthProvider } from '../../../insititutional-stuct/src/context/RoleAuthContext';
import { FloatingAiAssistant } from '../../../insititutional-stuct/src/components/FloatingAiAssistant';

// Dynamically load the New Super Admin Operations Console from insititutional-stuct
const SuperAdminDashboard = dynamic(
  () => import('../../../insititutional-stuct/src/app/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Super Admin Operations Console..." />,
  }
);

export default function NewSuperAdminPage() {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <SuperAdminDashboard />
        <FloatingAiAssistant />
      </RoleAuthProvider>
    </ToastProvider>
  );
}
