import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import {
  CreditCard,
  RotateCcw,
  CheckCircle2,
  Building2,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy — Alpha Edu Hub',
  description:
    'Transparent subscription cancellation, 14-day onboarding guarantee, student fee settlement clarification, and data export policy for Alpha Edu Hub.',
  alternates: {
    canonical: 'https://alphaeduhub.in/refund-policy',
  },
  openGraph: {
    title: 'Refund & Cancellation Policy — Alpha Edu Hub',
    description:
      'Transparent subscription cancellation, 14-day onboarding guarantee, and data export policy for Alpha Edu Hub.',
    url: 'https://alphaeduhub.in/refund-policy',
    siteName: 'Alpha Edu Hub',
  },
};

export default function RefundPolicyPage() {
  const lastUpdated = 'December 2026';

  const summaryCards = [
    { label: 'Onboarding Guarantee', value: '14-Day Refund Window' },
    { label: 'Cancellation Notice', value: 'Cancel Anytime' },
    { label: 'Refund Processing', value: '5–7 Business Days' },
    { label: 'Data Portability', value: 'Full Excel / PDF Export' },
  ];

  const sections = [
    {
      num: '01',
      title: 'SaaS Subscription Cancellation',
      icon: CreditCard,
      body: [
        'Subscribing schools may cancel their Alpha Edu Hub SaaS subscription at any time by notifying billing support at support@alphaeduhub.in prior to the next renewal date.',
        'Following cancellation, the Institution retains full access to its workspace until the end of the current paid billing cycle. No future recurring subscription charges will be billed after the cycle concludes.',
      ],
    },
    {
      num: '02',
      title: '14-Day Onboarding Guarantee & Eligibility',
      icon: RotateCcw,
      body: [
        'New institutional deployments are covered by a 14-day money-back guarantee from the date of initial subscription activation if the core platform fails to meet documented operational requirements or technical onboarding cannot be completed.',
        'Refund requests must be submitted in writing by an authorized school administrator to support@alphaeduhub.in within 14 calendar days of activation, including the invoice number and payment reference. Approved refunds are credited back to the original payment method within 5–7 business days.',
      ],
    },
    {
      num: '03',
      title: 'Student-to-School Fee Payments (Direct Settlement)',
      icon: Building2,
      body: [
        'Online school fees paid by students or parents through the Institution’s office counter or stu-Teach mobile checkout are processed directly via the respective school’s own Razorpay merchant account.',
        'Because Alpha Edu Hub does not hold or pool school tuition collections, any refund or adjustment of student tuition, exam, or transport fees is governed strictly by the respective school’s internal fee refund policy and must be requested directly from the school’s accounts office.',
      ],
    },
    {
      num: '04',
      title: 'Complete Data Export Prior to Offboarding',
      icon: FileSpreadsheet,
      body: [
        'We believe schools should never face vendor lock-in. Prior to subscription end, campus administrators can export class rosters, attendance registers, examination marksheets, and fee receipts in standard Excel (.xlsx) and PDF formats.',
      ],
    },
    {
      num: '05',
      title: 'Non-Refundable Custom Scope',
      icon: CheckCircle2,
      body: [
        'Custom one-time white-label mobile app store publishing fees or bespoke third-party SMS/hardware integration charges, once provisioned and delivered, are non-refundable after deployment sign-off.',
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
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Billing &amp; Cancellations</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              Refund &amp; Cancellation Policy
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 max-w-2xl">
              Clear guidelines on institutional SaaS cancellations, onboarding refunds, direct student fee settlements, and data portability.
            </p>
            <p className="mt-2 text-xs font-mono text-slate-400">
              Last Updated: {lastUpdated} • Alpha Edu Hub Billing
            </p>

            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {summaryCards.map((c) => (
                <div
                  key={c.label}
                  className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80"
                >
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    {c.label}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 mt-1">
                    {c.value}
                  </div>
                </div>
              ))}
            </div>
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
                        Policy {sec.num}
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
                <h3 className="text-base font-bold">Billing &amp; GST Invoice Support</h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Email{' '}
                  <a href="mailto:support@alphaeduhub.in" className="text-sky-400 hover:underline font-semibold">
                    support@alphaeduhub.in
                  </a>{' '}
                  for GST tax receipts, subscription updates, or refund status.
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
