'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { InstitutionSidebar } from '@/components/institution/InstitutionSidebar';
import { InstitutionTopNav } from '@/components/institution/InstitutionTopNav';
import { InstitutionProvider } from '@/context/InstitutionContext';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { PaymentDueReminderModal } from '@/components/institution/PaymentDueReminderModal';
import { cn } from '@/lib/utils';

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
          <div className="flex h-screen overflow-hidden bg-gradient-to-br from-[#F8FAFD] via-slate-50 to-blue-50/25">
            {/* 1. Constant Fixed Sidebar (Flat 2-D, 272px, Rigid Scroll Lock) */}
            <InstitutionSidebar />

            {/* 2. Main Area with Dynamic Body & Contextual Header */}
            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative">
              {/* For directory subpages: Fixed 70px slim header pinned at top */}
              {!isDashboard && <InstitutionTopNav />}

              {/* Dynamic Scrollable Body Content */}
              <div className="flex-1 min-h-0 overflow-y-auto relative">
                {/* For main dashboard: Signature Sky-Blue Hero Banner Header at top of scroll area */}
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
          {/* Floating Fixed AI Pill across all roles, pages and navigation */}
          <FloatingAiAssistant />
        </InstitutionProvider>
      </RoleAuthProvider>
    </ToastProvider>
  );
}
