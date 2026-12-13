import LandingPage from '@/components/landing/LandingPage';
import { getPublicStatsAndPlans } from '@/lib/public-data';
import { unstable_cache } from 'next/cache';

export const revalidate = 3600; // Cache landing page for 1 hour with ISR and SWR

export const metadata = {
  title: 'Alpha Edu Hub | School Management System & School ERP',
  description:
    'Alpha Edu Hub is an all-in-one school management platform that helps schools manage attendance, fee records, administration, and communication through a centralized web application.',
  keywords: [
    'Alpha Edu Hub',
    'AlphaEduHub',
    'Alpha Edu Hub school management system',
    'Alpha Edu Hub founder',
    'Mahammad Bilal Hyder Alpha Edu Hub',
    'School ERP',
    'School Management System',
    'Multi-Tenant School Software',
    'CBSE School Management',
    'ICSE School ERP',
    'Online Fee Collection School',
    'Student Attendance System',
    'Teacher Dashboard',
    'K-12 School Software',
    'School Portal India',
  ],
  alternates: {
    canonical: 'https://alphaeduhub.in',
  },
  openGraph: {
    type: 'website',
    url: 'https://alphaeduhub.in',
    title: 'Alpha Edu Hub | School Management System & School ERP',
    description:
      'Alpha Edu Hub is an all-in-one school management platform that helps schools manage attendance, fee records, administration, and communication through a centralized web application.',
    siteName: 'Alpha Edu Hub',
    images: [
      {
        url: '/images/dashboard/open_graph_image.png',
        width: 1200,
        height: 630,
        alt: 'Alpha Edu Hub — School Management System & School ERP',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Alpha Edu Hub | School Management System & School ERP',
    description:
      'Alpha Edu Hub is an all-in-one school management platform that helps schools manage attendance, fee records, administration, and communication through a centralized web application.',
    images: ['/images/dashboard/open_graph_image.png'],
  },
};

import type { PricingPlan } from '@/components/landing/PricingSection';
import type { PublicPlatformStats } from '@/lib/public-data';

const getCachedLandingData = unstable_cache(
  async (): Promise<{
    stats: PublicPlatformStats;
    customPlans: PricingPlan[] | undefined;
  }> => getPublicStatsAndPlans(),
  ['landing-stats-and-plans-v2'],
  {
    revalidate: 3600,
    tags: ['landing-stats'],
  }
);

export default async function HomePage() {
  const { stats, customPlans } = await getCachedLandingData();
  return <LandingPage stats={stats} plans={customPlans} />;
}
