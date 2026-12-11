import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import {
  ShieldCheck,
  Lock,
  FileText,
  Database,
  Server,
  EyeOff,
  ArrowRight,
  CreditCard,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy — Alpha Edu Hub School ERP',
  description:
    'Alpha Edu Hub Privacy Policy: Learn how multi-tenant student records, attendance logs, encrypted payment secrets, and institutional data are protected across Web and Mobile.',
  alternates: {
    canonical: 'https://alphaeduhub.in/privacy-policy',
  },
  openGraph: {
    title: 'Privacy Policy — Alpha Edu Hub',
    description:
      'Multi-tenant data governance, encryption standards, student privacy, and retention policies for Alpha Edu Hub.',
    url: 'https://alphaeduhub.in/privacy-policy',
    siteName: 'Alpha Edu Hub',
  },
};

export default function PrivacyPolicyPage() {
  const lastUpdated = 'December 2026';

  const highlights = [
    {
      label: 'Tenant Isolation',
      value: '100% Logical Isolation',
      icon: Database,
    },
    {
      label: 'Transport & Hashing',
      value: 'TLS 1.3 + Bcrypt',
      icon: Lock,
    },
    {
      label: 'Gateway Secrets',
      value: 'AES-256-GCM Encrypted',
      icon: CreditCard,
    },
    {
      label: 'Zero Ad Monetization',
      value: 'Never Sold or Shared',
      icon: EyeOff,
    },
  ];

  const sections = [
    {
      num: '01',
      title: 'Multi-Tenant Architecture & Data Ownership',
      icon: Database,
      body: [
        'Alpha Edu Hub operates as a multi-tenant cloud software platform serving K-12 schools and educational institutions across India. Each subscribing institution ("Tenant") retains 100% legal ownership and administrative control over its student records, faculty profiles, examination marks, financial receipts, and attendance logs.',
        'Alpha Edu Hub acts strictly as a data processor on behalf of the institution. We never sell, rent, profile, or disclose student, parent, or faculty information to advertisers, data brokers, or unrelated third parties.',
      ],
    },
    {
      num: '02',
      title: 'Categories of Information Processed',
      icon: FileText,
      body: [
        'To power campus administration and the stu-Teach mobile companion application, we process only the operational data entered or authorized by the institution:',
      ],
      bullets: [
        'Student & Guardian Records: Full names, registration numbers, date of birth, class/section assignments, guardian contact details, and residential addresses.',
        'Academic & Attendance Telemetry: Daily attendance statuses, lesson logs, assignment submissions, examination schedules, hall seating allocations, and report card marks.',
        'Faculty & Payroll Data: Staff codes, designations, subject qualifications, leave requests, and salary slip breakdowns.',
        'Fee & Payment Metadata: Class fee structures, payment receipts, Razorpay order/payment IDs, and transaction references. Card numbers and UPI PINs are processed directly by Razorpay and never stored on Alpha Edu Hub servers.',
        'Private Homeroom Messages: End-to-end role-restricted messages exchanged between a student and their assigned homeroom teacher, governed by strict Row-Level Security (RLS) so school administrators and other users cannot inspect private DMs.',
        'Security & Telemetry Logs: IP addresses, session identifiers, and authenticated crash reports used solely for security auditing and uptime reliability.',
      ],
    },
    {
      num: '03',
      title: 'Encryption, Access Control & Payment Isolation',
      icon: ShieldCheck,
      body: [
        'All network communication across web portals and mobile APIs is encrypted in transit using TLS 1.3. User passwords are salted and hashed with bcrypt, and authentication tokens enforce strict role-based access control (RBAC) across Super Admin, Institution Admin, Teacher, and Student personas.',
        'Per-institution Razorpay API keys and webhook secrets are encrypted at rest using AES-256-GCM inside isolated server-only storage, ensuring student fee collections settle directly into the respective school’s merchant account without cross-tenant access.',
      ],
    },
    {
      num: '04',
      title: 'Push Notifications & Device Permissions',
      icon: Server,
      body: [
        'When users enable mobile alerts on the stu-Teach app, Expo Push Tokens are stored against the verified user ID and role to deliver attendance updates, circulars, fee confirmations, salary slip alerts, and homeroom messages. Users can disable categories or revoke tokens at any time from mobile settings or upon sign-out.',
      ],
    },
    {
      num: '05',
      title: 'Data Retention, Exports & Account Deletion',
      icon: Lock,
      body: [
        'Institutions may export student rosters, examination results, and financial ledgers in Excel (.xlsx) or PDF formats at any time. Upon verified contract termination or an authorized institutional deletion request, tenant data is scheduled for permanent purge in accordance with Indian data protection standards and statutory financial retention rules.',
        'Individual users may also initiate an account deletion review via our dedicated deletion workflow or through their school administrator.',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-sky-100 selection:text-slate-900">
      <Navbar />

      <main className="flex-1 bg-[#f8fbff]">
        {/* Header */}
        <section className="pt-14 pb-10 sm:pt-20 sm:pb-12 bg-white border-b border-slate-200/80">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200/80 text-[#185adb] text-xs font-semibold uppercase tracking-wider mb-4">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Security &amp; Data Governance</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              Privacy Policy
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 max-w-2xl">
              Clear commitments on how Alpha Edu Hub collects, isolates, encrypts, and governs institutional, faculty, and student information.
            </p>
            <p className="mt-2 text-xs font-mono text-slate-400">
              Last Updated: {lastUpdated} • Effective across alphaeduhub.in &amp; stu-Teach Mobile Apps
            </p>

            {/* Quick Summary Strip */}
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-1"
                  >
                    <Icon className="w-4 h-4 text-[#185adb]" />
                    <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider pt-1">
                      {item.label}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900">
                      {item.value}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Policy Sections */}
        <section className="py-12 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
            {sections.map((sec) => {
              const Icon = sec.icon;
              return (
                <article
                  key={sec.num}
                  className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/90 space-y-4"
                >
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#185adb] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono font-bold text-slate-400 uppercase block">
                        Section {sec.num}
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        {sec.title}
                      </h2>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                    {sec.body.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}
                    {sec.bullets && (
                      <ul className="space-y-2 pt-1 pl-4 list-disc text-slate-600">
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}

            {/* Privacy Officer Box */}
            <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold">Data Protection &amp; Compliance Inquiries</h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Contact our privacy team at{' '}
                  <a href="mailto:support@alphaeduhub.in" className="text-sky-400 hover:underline font-semibold">
                    support@alphaeduhub.in
                  </a>{' '}
                  or schedule a walkthrough with our team.
                </p>
              </div>
              <Link
                href="/register/institution?tab=schedule#register-section"
                className="px-4 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Schedule Meeting</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
