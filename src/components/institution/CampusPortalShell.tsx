'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { InstitutionSidebar } from '@/components/institution/InstitutionSidebar';
import { InstitutionTopNav } from '@/components/institution/InstitutionTopNav';
import { InstitutionProvider, useInstitution } from '@/context/InstitutionContext';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider, useRoleAuth } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { PaymentDueReminderModal } from '@/components/institution/PaymentDueReminderModal';
import { PasswordSecurityReminderModal } from '@/components/institution/PasswordSecurityReminderModal';
import { cn } from '@/lib/utils';

function CampusShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { institution } = useInstitution();
  const { user } = useRoleAuth();
  const isDashboard = pathname === '/institution';
  const isWhiteLabel = Boolean(institution?.features?.white_label);

  const defaultPrimaryByRole =
    user?.role === 'finance' || user?.role === 'accountant'
      ? '#0f766e'
      : user?.role === 'admissions'
        ? '#4f46e5'
        : user?.role === 'exam_controller'
          ? '#b45309'
          : '#185adb';

  const brandPrimary =
    isWhiteLabel &&
    institution?.primary_color &&
    /^#[0-9a-fA-F]{6}$/.test(institution.primary_color)
      ? institution.primary_color
      : defaultPrimaryByRole;

  const brandTeacher =
    isWhiteLabel &&
    institution?.teacher_primary_color &&
    /^#[0-9a-fA-F]{6}$/.test(institution.teacher_primary_color)
      ? institution.teacher_primary_color
      : '#059669';

  const bgGradient =
    user?.role === 'finance' || user?.role === 'accountant'
      ? 'bg-[#F8FCFB]'
      : user?.role === 'admissions'
        ? 'bg-[#F8F9FE]'
        : user?.role === 'exam_controller'
          ? 'bg-[#FCFBF8]'
          : 'bg-gradient-to-br from-[#F8FAFD] via-slate-50 to-blue-50/25';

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
      className={cn('flex h-screen overflow-hidden', bgGradient)}
    >
      <InstitutionSidebar />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative">
        {!isDashboard && <InstitutionTopNav />}

        <div className="flex-1 min-h-0 overflow-y-auto relative">
          {isDashboard && (
            <div className="px-6 sm:px-8 pt-6 max-w-7xl w-full mx-auto">
              <InstitutionTopNav />
            </div>
          )}

          <main
            className={cn(
              'max-w-7xl w-full mx-auto pb-24',
              isDashboard ? 'px-6 sm:px-8 pt-6' : 'px-6 sm:px-8 pt-6'
            )}
          >
            {children}
          </main>
        </div>

        {!user || user.role === 'institution_admin' || user.role === 'super_admin' ? (
          <PaymentDueReminderModal />
        ) : null}
        <PasswordSecurityReminderModal />
      </div>
    </div>
  );
}

export function CampusPortalShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <InstitutionProvider>
          <CampusShellInner>{children}</CampusShellInner>
          <FloatingAiAssistant />
        </InstitutionProvider>
      </RoleAuthProvider>
    </ToastProvider>
  );
}
