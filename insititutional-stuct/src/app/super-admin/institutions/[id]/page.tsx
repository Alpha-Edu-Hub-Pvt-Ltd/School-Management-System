'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { InstitutionProfileView } from '@/components/views/InstitutionProfileView';
import { ToastProvider } from '@/context/ToastContext';
import { RoleAuthProvider } from '@/context/RoleAuthContext';

export default function SuperAdminInstitutionProfilePage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  return (
    <ToastProvider>
      <RoleAuthProvider>
        <div className="min-h-screen bg-slate-50/60 p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            <InstitutionProfileView
              institutionId={id}
              onBack={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  router.back();
                } else {
                  router.push('/new-superadmin');
                }
              }}
              onRefreshDirectory={() => router.refresh()}
            />
          </div>
        </div>
      </RoleAuthProvider>
    </ToastProvider>
  );
}
