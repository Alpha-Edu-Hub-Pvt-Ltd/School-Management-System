'use client';

import React from 'react';
import { InstitutionSidebar } from '@/components/institution/InstitutionSidebar';
import { InstitutionTopNav } from '@/components/institution/InstitutionTopNav';
import { InstitutionProvider } from '@/context/InstitutionContext';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { PaymentDueReminderModal } from '@/components/institution/PaymentDueReminderModal';

export default function InstitutionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <RoleAuthProvider>
        <InstitutionProvider>
          <div className="flex h-screen overflow-hidden bg-gradient-to-br from-[#F8FAFD] via-slate-50 to-blue-50/25">
            {/* 1. Constant Fixed Sidebar (Flat 2-D, 316px) */}
            <InstitutionSidebar />

            {/* 2. Main Area with Constant Header & Dynamic Body */}
            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative">
              {/* Constant Top Navbar - Strict 70px Fixed Height, Zero Layout Shift */}
              <InstitutionTopNav />

              {/* Dynamic Scrollable Body Content */}
              <div className="flex-1 min-h-0 overflow-y-auto relative">
                <main className="p-8 max-w-7xl w-full mx-auto">
                  {children}
                </main>
              </div>

              {/* Payment Due Windowed Modal Reminder - Windowed strictly in Content Area, not on Sidebar */}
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
