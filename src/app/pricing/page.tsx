import React from 'react';
import type { Metadata } from 'next';
import Navbar from '@/components/landing/Navbar';
import PricingSection from '@/components/landing/PricingSection';
import FaqSection from '@/components/landing/FaqSection';
import FinalCtaSection from '@/components/landing/FinalCtaSection';
import Footer from '@/components/landing/Footer';

export const metadata: Metadata = {
  title: 'Alpha Edu Hub Pricing — Plans Coming Soon',
  description:
    'Transparent per-student pricing plans for schools coming soon. Request early access and special introductory rates for your institution.',
  alternates: {
    canonical: 'https://alphaeduhub.in/pricing',
  },
  openGraph: {
    title: 'Alpha Edu Hub Pricing — Coming Soon',
    description:
      'Transparent per-student pricing plans for schools coming soon. Request early access and special introductory rates.',
    url: 'https://alphaeduhub.in/pricing',
    siteName: 'Alpha Edu Hub',
    images: ['/images/dashboard/open_graph_image.png'],
  },
};

import { getPublicPricingPlans } from '@/lib/public-data';

export const revalidate = 3600;

export default async function PricingPage() {
  const customPlans = await getPublicPricingPlans();

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">
      <Navbar />

      <main className="flex-1">
        {/* Transparent Pricing 3-Tier Matrix */}
        <PricingSection plans={customPlans} />

        {/* Pricing FAQs */}
        <FaqSection />

        {/* Final CTA */}
        <FinalCtaSection />
      </main>

      <Footer />
    </div>
  );
}
