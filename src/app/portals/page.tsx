import React from 'react';
import type { Metadata } from 'next';
import { PortalSelector } from '@/components/auth/PortalSelector';

export const metadata: Metadata = {
  title: 'Select Portal | Alpha Edu Hub',
  description:
    'Choose your Alpha Edu Hub ERP dashboard — Super Admin, Institution Admin, Principal, Admissions, Finance, Academics, Attendance, Examination, HR & Payroll, Library, Teacher, or Student.',
};

export default function PortalsPage() {
  return <PortalSelector />;
}
