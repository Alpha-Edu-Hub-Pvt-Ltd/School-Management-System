import React from 'react';
import type { Metadata } from 'next';
import Navbar from '@/components/landing/Navbar';
import TestimonialsSection from '@/components/landing/TestimonialsSection';
import CommunitySection from '@/components/landing/CommunitySection';
import FinalCtaSection from '@/components/landing/FinalCtaSection';
import Footer from '@/components/landing/Footer';
import { getPublicStats } from '@/lib/public-data';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'School Testimonials — What Educational Leaders Say About Alpha Edu Hub',
  description:
    'Read real reviews and feedback from school principals, teachers, and administrators who trust Alpha Edu Hub for daily school management.',
  alternates: {
    canonical: 'https://alphaeduhub.in/testimonials',
  },
  openGraph: {
    title: 'Alpha Edu Hub School Testimonials & Reviews',
    description:
      'Read real reviews and feedback from school principals, teachers, and administrators using Alpha Edu Hub.',
    url: 'https://alphaeduhub.in/testimonials',
    siteName: 'Alpha Edu Hub',
    images: ['/images/dashboard/open_graph_image.png'],
  },
};

export default async function TestimonialsPage() {
  const stats = await getPublicStats();

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">
      <Navbar />

      <main className="flex-1">
        {/* Testimonials */}
        <TestimonialsSection />

        {/* Community & Stats */}
        <CommunitySection stats={stats} />

        {/* Final CTA */}
        <FinalCtaSection />
      </main>

      <Footer />
    </div>
  );
}
