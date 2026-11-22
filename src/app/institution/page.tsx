'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const InstitutionDashboard = dynamic(
  () => import('../../../insititutional-stuct/src/app/institution/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Institutional Dashboard..." />,
  }
);

export default function InstitutionPage() {
  return <InstitutionDashboard />;
}
