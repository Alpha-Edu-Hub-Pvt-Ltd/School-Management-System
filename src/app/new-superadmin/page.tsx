'use client';

import React, { Suspense } from 'react';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { DashboardSkeleton } from '@/components/DashboardSkeleton';
import SuperAdminDashboard from '@/components/views/SuperAdminConsole';

export default function NewSuperAdminPage() {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <Suspense fallback={<DashboardSkeleton />}>
          <SuperAdminDashboard />
        </Suspense>
        <FloatingAiAssistant />
      </RoleAuthProvider>
    </ToastProvider>
  );
}
