'use client';

import React from 'react';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import SuperAdminDashboard from '@/components/views/SuperAdminConsole';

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
