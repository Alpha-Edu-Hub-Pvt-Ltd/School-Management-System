'use client';

import dynamic from 'next/dynamic';
import React from 'react';
import BrandLoader from '@/components/ui/BrandLoader';

const StudentOnboardingPage = dynamic(
  () => import('../../../../../insititutional-stuct/src/app/institution/students/onboard/page'),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Student Admissions Studio..." />,
  }
);

export default function StudentOnboardRoute() {
  return <StudentOnboardingPage />;
}
