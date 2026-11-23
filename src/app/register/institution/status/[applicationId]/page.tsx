import React from 'react';
import { notFound } from 'next/navigation';
import { query, prisma } from '@/lib/db';
import ApplicationStatusClient, { ApplicationRecord } from '@/components/registration/ApplicationStatusClient';

interface StatusPageProps {
  params: {
    applicationId: string;
  };
}

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Application Status — Alpha Edu Hub',
  description: 'Track the status and verification progression of your institution onboarding application.',
};

export default async function ApplicationStatusPage({ params }: StatusPageProps) {
  let appRecord: ApplicationRecord | null = null;
  const lookupKey = (params.applicationId || '').trim();

  // 1. Fetch from institutions table in Supabase PostgreSQL by UUID or application reference number
  try {
    const rows = await query<any>(
      `SELECT * FROM institutions 
       WHERE id::text = $1 
          OR (notes IS NOT NULL AND notes::text ILIKE '%' || $1 || '%')
       LIMIT 1`,
      [lookupKey]
    );
    if (rows && rows.length > 0) {
      const inst = rows[0];
      let notes: any = {};
      try {
        notes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : (inst.notes || {});
      } catch {}

      appRecord = {
        id: inst.id,
        applicationNumber: notes.application_number || `APP-${inst.id.substring(0, 8).toUpperCase()}`,
        institutionName: inst.name,
        institutionType: notes.institution_type || 'K-12 School',
        officialEmail: inst.contact_email,
        officialPhone: inst.contact_phone,
        administratorName: notes.admin_name || `${inst.name} Administrator`,
        administratorEmail: inst.contact_email,
        administratorPhone: inst.contact_phone,
        administratorDesignation: notes.admin_designation || 'Institutional Principal',
        status: (inst.status || 'PENDING').toUpperCase() as any,
        rejectionReason: notes.rejection_reason || null,
        activationToken: null,
        activatedAt: inst.status === 'active' ? inst.updated_at : null,
        createdAt: inst.created_at || new Date().toISOString(),
      };
    }
  } catch (dbErr) {
    console.warn('PostgreSQL institutions query in status page warning:', dbErr);
  }

  // 2. Fallback to Prisma if not found in institutions table
  if (!appRecord) {
    try {
      const application = await prisma.institutionApplication.findUnique({
        where: { id: params.applicationId },
      });
      if (application) {
        appRecord = application as any;
      }
    } catch (prismaErr) {
      console.warn('Prisma status lookup fallback warning:', prismaErr);
    }
  }

  if (!appRecord) {
    notFound();
  }

  return <ApplicationStatusClient application={appRecord} />;
}
