'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';

const TeacherDashboard = dynamic(
  () => import('@/components/teacher/TeacherPortalView'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Teacher Portal..." />,
  }
);

export default function TeacherPortalPage() {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <TeacherDashboard />
        <FloatingAiAssistant />
      </RoleAuthProvider>
    </ToastProvider>
  );
}
