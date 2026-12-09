import React from 'react';
import { notFound } from 'next/navigation';
import { query } from '@/lib/db';
import ApplicationStatusClient, { ApplicationRecord } from '@/components/registration/ApplicationStatusClient';

interface StatusPageProps {
  params: Promise<{
    applicationId: string;
  }>;
}

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Application Status — Alpha Edu Hub',
  description: 'Track the status and verification progression of your institution onboarding application.',
};

export default async function ApplicationStatusPage({ params }: StatusPageProps) {
  let appRecord: ApplicationRecord | null = null;
  const resolvedParams = await params;
  const lookupKey = (resolvedParams.applicationId || '').trim();

  if (!/^(?:APP-[A-Z0-9-]{6,80}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(lookupKey)) {
    notFound();
  }

  try {
    const rows = await query(
      `WITH applications AS (
         SELECT id, name, status, created_at, updated_at,
                CASE WHEN notes IS JSON OBJECT THEN notes::jsonb END AS metadata
         FROM institutions
       )
       SELECT id, name, status, created_at, updated_at,
              metadata->>'application_number' AS application_number,
              metadata->>'institution_type' AS institution_type
       FROM applications
       WHERE metadata->>'application_number' IS NOT NULL
         AND (id::text = lower($1) OR upper(metadata->>'application_number') = upper($1))
       LIMIT 2;`,
      [lookupKey]
    );
    if (rows.length === 1) {
      const inst = rows[0];
      appRecord = {
        id: inst.id,
        applicationNumber: inst.application_number,
        institutionName: inst.name,
        institutionType: inst.institution_type || 'K-12 School',
        status: (inst.status || 'PENDING').toUpperCase(),
        activatedAt: inst.status === 'active' ? inst.updated_at : null,
        createdAt: inst.created_at,
      };
    }
  } catch (dbErr) {
    console.warn('PostgreSQL institutions query in status page warning:', dbErr);
  }

  if (!appRecord) {
    notFound();
  }

  return <ApplicationStatusClient application={appRecord} />;
}
