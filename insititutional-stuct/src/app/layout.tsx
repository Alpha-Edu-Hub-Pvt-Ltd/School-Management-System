import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { FloatingAiAssistant } from '@/components/FloatingAiAssistant';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Alpha Edu Hub — Institutional Operating System',
  description: 'Standardized institutional digital management platform backed by Supabase',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans bg-[#F8FAFD] min-h-screen text-slate-800 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <ToastProvider>
          <RoleAuthProvider>
            {children}
            {/* Floating Fixed AI Pill across all roles, pages and navigation */}
            <FloatingAiAssistant />
          </RoleAuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
