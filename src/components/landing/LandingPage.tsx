import React from 'react';
import dynamic from 'next/dynamic';
import Navbar from './Navbar';
import HeroSection from './HeroSection';
import type { CommunityStatsProps } from './CommunitySection';
import type { PricingPlan } from './PricingSection';

const FeaturesGrid = dynamic(() => import('./FeaturesGrid'), { ssr: true });
const RoleSection = dynamic(() => import('./RoleSection'), { ssr: true });
const CommunitySection = dynamic(() => import('./CommunitySection'), { ssr: true });
const PricingSection = dynamic(() => import('./PricingSection'), { ssr: true });
const TestimonialsSection = dynamic(() => import('./TestimonialsSection'), { ssr: true });
const FaqSection = dynamic(() => import('./FaqSection'), { ssr: true });
const FinalCtaSection = dynamic(() => import('./FinalCtaSection'), { ssr: true });
const Footer = dynamic(() => import('./Footer'), { ssr: true });

export interface LandingPageProps {
  stats?: CommunityStatsProps;
  plans?: PricingPlan[];
}

export default function LandingPage({ stats, plans }: LandingPageProps) {
  return (
    <div suppressHydrationWarning className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* 1. Header / Navigation */}
      <Navbar />

      <main suppressHydrationWarning className="flex-1 landing-main">
        {/* 2. Hero Section */}
        <HeroSection />

        {/* 3. Features / Module Grid Section */}
        <FeaturesGrid />

        {/* 4. Designed for Everyone Section (Gamma Alternating Role Portals) */}
        <RoleSection />

        {/* 5. Building Stronger School Communities (Institutional Telemetry & Live Pulse) */}
        <CommunitySection stats={stats} />

        {/* 6. Transparent Pricing Section */}
        <PricingSection plans={plans} />

        {/* 7. Testimonials Horizontal Carousel */}
        <TestimonialsSection />

        {/* 8. FAQ Section */}
        <FaqSection />

        {/* 9. Final Call to Action */}
        <FinalCtaSection />
      </main>

      {/* 10. Production-Ready Footer */}
      <Footer />
    </div>
  );
}
