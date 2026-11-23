'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const PaymentPage = dynamic(
  () => import('../../../../insititutional-stuct/src/app/institution/payment/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Institutional Payment Terminal..." />,
  }
);

export default function InstitutionPaymentRoute() {
  return <PaymentPage />;
}
