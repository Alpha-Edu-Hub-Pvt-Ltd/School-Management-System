'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const BillingPage = dynamic(
  () => import('../../../../insititutional-stuct/src/app/institution/billing/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Campus Billing & Invoices..." />,
  }
);

export default function InstitutionBillingRoute() {
  return <BillingPage />;
}
