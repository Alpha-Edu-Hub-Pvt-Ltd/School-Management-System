import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import {
  FileText,
  ShieldCheck,
  Users,
  CreditCard,
  Scale,
  Server,
  ArrowRight,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Terms of Service — Alpha Edu Hub School ERP',
  description:
    'Terms of Service and Institutional SaaS Licensing Agreement for schools and organizations operating on Alpha Edu Hub.',
  alternates: {
    canonical: 'https://alphaeduhub.in/terms',
  },
  openGraph: {
    title: 'Terms of Service — Alpha Edu Hub',
    description:
      'Institutional SaaS Licensing Agreement, SLA, access governance, and billing terms for Alpha Edu Hub.',
    url: 'https://alphaeduhub.in/terms',
    siteName: 'Alpha Edu Hub',
  },
};

export default function TermsPage() {
  const lastUpdated = 'December 2026';

  const sections = [
    {
      num: '01',
      title: 'Acceptance of Institutional Agreement',
      icon: FileText,
      body: [
        'By provisioning an institution tenant, accessing the Alpha Edu Hub web console, or authorizing staff and students on the stu-Teach mobile applications ("Service"), your school, trust, or educational society ("Institution") agrees to be bound by these Terms of Service.',
        'The individual accepting these terms represents that they hold valid authority from the Institution’s management to enter into this agreement.',
      ],
    },
    {
      num: '02',
      title: 'Scope of Service & Availability SLA',
      icon: Server,
      body: [
        'Alpha Edu Hub provides a multi-tenant cloud School ERP covering academic classes, universal subject/designation catalogs, student & faculty onboarding, AI-assisted timetable drafting, examination schedules & hall seating, fee ledgers, payroll generation, and mobile companion portals.',
        'We target a 99.9% monthly uptime Service Level Agreement (SLA) excluding scheduled maintenance windows, which are communicated ahead of time and executed outside peak school hours wherever feasible.',
      ],
    },
    {
      num: '03',
      title: 'Role Governance & Acceptable Use',
      icon: Users,
      body: [
        'Each Institution is responsible for configuring accurate role assignments (Institution Admin, Faculty/Teacher, Student) and safeguarding administrative credentials. Passwords must remain confidential, and deprecated staff accounts should be promptly deactivated by the campus administrator.',
        'Users must not attempt to bypass tenant boundaries, probe unauthorized endpoints, submit automated spam traffic, or upload unlawful content.',
      ],
    },
    {
      num: '04',
      title: 'Subscription Billing & School Payment Gateways',
      icon: CreditCard,
      body: [
        'Platform subscriptions are billed on a recurring monthly or annual cycle based on the Institution’s selected tier (per-student usage pricing or fixed enterprise licensing). Pricing revisions are communicated at least 30 calendar days before taking effect.',
        'When an Institution enables online student fee collection via Razorpay, funds are settled directly to the Institution’s configured merchant account. The Institution remains solely responsible for its merchant KYC compliance, fee policies, and student fee disputes.',
      ],
    },
    {
      num: '05',
      title: 'Intellectual Property & Tenant Content',
      icon: ShieldCheck,
      body: [
        'All software source code, UI architectures, AI scheduling algorithms, and branding of Alpha Edu Hub remain the exclusive intellectual property of Alpha Edu Hub.',
        'All institutional data—including student rosters, marks, attendance logs, notices, and uploaded study materials—remains the exclusive property of the respective Institution.',
      ],
    },
    {
      num: '06',
      title: 'Limitation of Liability & Governing Law',
      icon: Scale,
      body: [
        'To the maximum extent permitted under Indian law, Alpha Edu Hub shall not be liable for indirect, incidental, or consequential damages arising from third-party network outages, credential compromise caused by user negligence, or inaccurate data entered by campus personnel.',
        'These Terms are governed by the laws of India, with disputes subject to the competent courts of jurisdiction in India.',
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-sky-100 selection:text-slate-900">
      <Navbar />

      <main className="flex-1 bg-[#f8fbff]">
        <section className="pt-14 pb-10 sm:pt-20 sm:pb-12 bg-white border-b border-slate-200/80">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200/80 text-[#185adb] text-xs font-semibold uppercase tracking-wider mb-4">
              <FileText className="w-3.5 h-3.5" />
              <span>Service Agreement</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              Terms of Service
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 max-w-2xl">
              Master SaaS terms governing institutional workspaces, uptime commitments, role access, and billing operations on Alpha Edu Hub.
            </p>
            <p className="mt-2 text-xs font-mono text-slate-400">
              Last Updated: {lastUpdated} • Alpha Edu Hub SaaS Platform
            </p>
          </div>
        </section>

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
                        Clause {sec.num}
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        {sec.title}
                      </h2>
                    </div>
                  </div>
                  <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                    {sec.body.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </article>
              );
            })}

            <div className="bg-slate-900 rounded-2xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold">Licensing &amp; Legal Questions</h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Reach out to{' '}
                  <a href="mailto:support@alphaeduhub.in" className="text-sky-400 hover:underline font-semibold">
                    support@alphaeduhub.in
                  </a>{' '}
                  for enterprise agreements or custom institutional terms.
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
