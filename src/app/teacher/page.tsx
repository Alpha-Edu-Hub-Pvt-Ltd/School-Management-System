'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';
import { ToastProvider } from '../../../insititutional-stuct/src/context/ToastContext';
import { RoleAuthProvider } from '../../../insititutional-stuct/src/context/RoleAuthContext';
import { FloatingAiAssistant } from '../../../insititutional-stuct/src/components/FloatingAiAssistant';

const TeacherDashboard = dynamic(
  () => import('../../../insititutional-stuct/src/app/teacher/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Teacher Portal..." />,
  }
);

export default function TeacherPage() {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <TeacherDashboard />
        <FloatingAiAssistant />
      </RoleAuthProvider>
    </ToastProvider>
  );
}
