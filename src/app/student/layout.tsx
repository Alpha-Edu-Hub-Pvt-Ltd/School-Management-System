import React from 'react';
import { StudentSidebar } from '@/components/student/StudentSidebar';
import { ModuleGate } from '@/components/shared/ModuleGate';

export default function StudentPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <StudentSidebar />
      <main className="flex-1">
        <ModuleGate moduleKey="student_web_portal" backHref="/login">
          {children}
        </ModuleGate>
      </main>
    </div>
  );
}
