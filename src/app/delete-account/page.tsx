import React from 'react';
import type { Metadata } from 'next';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import { Trash2, ShieldAlert } from 'lucide-react';
import { DeleteAccountForm } from '@/components/legal/DeleteAccountForm';

export const metadata: Metadata = {
  title: 'Account & Data Deletion — Alpha Edu Hub',
  description:
    'Request deletion of your Alpha Edu Hub mobile app account and associated personal profile data.',
  alternates: {
    canonical: 'https://alphaeduhub.in/delete-account',
  },
};

export default function DeleteAccountPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 py-14 sm:py-20 bg-[#f8fbff]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-left space-y-8">
          <div className="border-b border-slate-200 pb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-100 text-red-600 text-xs font-bold uppercase tracking-wider mb-3">
              <Trash2 className="w-3.5 h-3.5" />
              <span>Data &amp; Privacy Rights</span>
            </div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">
              Request Account Deletion
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Alpha Edu Hub Mobile App (in.alphaeduhub.mobile) • Data Safety Portal
            </p>
          </div>

          <section className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-500" />
              <span>What Gets Deleted &amp; Retention</span>
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed">
              Submitting this form requests permanent removal of your app credentials, device
              session tokens, and personal contact details. Mandatory statutory academic
              transcripts or fee payment receipts may be retained by your school institution as
              required by educational governance laws, or purged upon your institution
              administrator&apos;s authorization.
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">
              Requests are processed within <strong>7 business days</strong>. You can also
              trigger this directly inside the Alpha Edu Hub mobile app under{' '}
              <strong>Profile → Account &amp; Security → Request Account Deletion</strong>, or by
              emailing{' '}
              <a
                href="mailto:support@alphaeduhub.in"
                className="text-[#1d8cfd] font-semibold hover:underline"
              >
                support@alphaeduhub.in
              </a>
              .
            </p>
          </section>

          <section className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Submit Request</h2>
            <DeleteAccountForm />
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
