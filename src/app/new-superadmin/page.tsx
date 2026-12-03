'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';

// Dynamically load the New Super Admin Operations Console
const SuperAdminDashboard = dynamic(
  () => import('@/components/views/SuperAdminConsole'),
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
