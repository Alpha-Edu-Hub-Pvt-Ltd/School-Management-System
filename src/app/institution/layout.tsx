'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { InstitutionSidebar } from '@/components/institution/InstitutionSidebar';
import { InstitutionTopNav } from '@/components/institution/InstitutionTopNav';
import { InstitutionProvider, useInstitution } from '@/context/InstitutionContext';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { PaymentDueReminderModal } from '@/components/institution/PaymentDueReminderModal';
import { cn } from '@/lib/utils';

function InstitutionThemeShell({
  isDashboard,
  children,
}: {
  isDashboard: boolean;
  children: React.ReactNode;
}) {
  const { institution } = useInstitution();
  const isWhiteLabel = Boolean(institution?.features?.white_label);
  const brandPrimary =
    isWhiteLabel &&
    institution?.primary_color &&
    /^#[0-9a-fA-F]{6}$/.test(institution.primary_color)
      ? institution.primary_color
      : '#185adb';
  const brandTeacher =
    isWhiteLabel &&
    institution?.teacher_primary_color &&
    /^#[0-9a-fA-F]{6}$/.test(institution.teacher_primary_color)
      ? institution.teacher_primary_color
      : '#059669';

  useEffect(() => {
    if (!isWhiteLabel || !institution) return;
    const title = (institution.app_display_name || institution.name || '').trim();
    if (title) {
      document.title = `${title} | Portal`;
    }
  }, [isWhiteLabel, institution]);

  return (
    <div
      style={
        {
          '--brand-primary': brandPrimary,
          '--brand-teacher': brandTeacher,
        } as React.CSSProperties
      }
      className="flex h-screen overflow-hidden bg-gradient-to-br from-[#F8FAFD] via-slate-50 to-blue-50/25"
    >
      {/* 1. Constant Fixed Sidebar (Flat 2-D, 272px, Rigid Scroll Lock) */}
      <InstitutionSidebar />

      {/* 2. Main Area with Dynamic Body & Contextual Header */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative">
        {/* For directory subpages: Fixed 70px slim header pinned at top */}
        {!isDashboard && <InstitutionTopNav />}

        {/* Dynamic Scrollable Body Content */}
        <div className="flex-1 min-h-0 overflow-y-auto relative">
          {/* For main dashboard: Signature Hero Banner Header at top of scroll area */}
          {isDashboard && (
            <div className="px-6 sm:px-8 pt-6 max-w-7xl w-full mx-auto">
              <InstitutionTopNav />
            </div>
          )}

          {/* Main Page Content Body */}
          <main
            className={cn(
              'max-w-7xl w-full mx-auto',
              isDashboard ? 'px-6 sm:px-8 pb-8 pt-6' : 'p-8'
            )}
          >
            {children}
          </main>
        </div>

        {/* Payment Due Windowed Modal Reminder */}
        <PaymentDueReminderModal />
      </div>
    </div>
  );
}

export default function InstitutionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isDashboard = pathname === '/institution';

  return (
    <ToastProvider>
      <RoleAuthProvider>
        <InstitutionProvider>
          <InstitutionThemeShell isDashboard={isDashboard}>
            {children}
          </InstitutionThemeShell>
          {/* Floating Fixed AI Pill across all roles, pages and navigation */}
          <FloatingAiAssistant />
        </InstitutionProvider>
      </RoleAuthProvider>
    </ToastProvider>
  );
}
