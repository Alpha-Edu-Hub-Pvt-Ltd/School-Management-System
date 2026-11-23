'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const SupportPage = dynamic(
  () => import('../../../../insititutional-stuct/src/app/institution/support/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Institutional Support Desk..." />,
  }
);

export default function InstitutionSupportRoute() {
  return <SupportPage />;
}
