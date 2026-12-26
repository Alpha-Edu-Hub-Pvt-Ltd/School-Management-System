'use client';

import React from 'react';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { StudentSidebar } from '@/components/student/StudentSidebar';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function StudentPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
          <StudentSidebar />
          <main className="flex-1">
            <ModuleGate moduleKey="student_web_portal" backHref="/portals">
              {children}
            </ModuleGate>
          </main>
        </div>
      </RoleAuthProvider>
    </ToastProvider>
  );
}
