import React from 'react';
import type { Metadata } from 'next';
import { DemoPortalHub } from '@/components/demo/DemoPortalHub';

export const metadata: Metadata = {
  title: 'Interactive Demo — All 12 Portals | Alpha Edu Hub',
  description:
    'Explore all 12 Alpha Edu Hub ERP dashboards with simulated sample data — no login required. Real dashboards remain authentication-protected.',
};

export default function DemoIndexPage() {
  return <DemoPortalHub />;
}
