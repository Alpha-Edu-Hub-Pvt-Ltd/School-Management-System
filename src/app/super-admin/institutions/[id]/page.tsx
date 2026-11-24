'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const SuperAdminInstitutionProfilePage = dynamic(
  () => import('../../../../../insititutional-stuct/src/app/super-admin/institutions/[id]/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading 360° Institution Profile..." />,
  }
);

export default function Page() {
  return <SuperAdminInstitutionProfilePage />;
}
