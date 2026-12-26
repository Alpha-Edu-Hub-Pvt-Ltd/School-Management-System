import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PORTAL_REGISTRY, getPortalByKey } from '@/lib/auth/portals';
import { DemoDashboardWorkspace } from '@/components/demo/DemoDashboardWorkspace';

export function generateStaticParams() {
  return PORTAL_REGISTRY.map((p) => ({ portal: p.key }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ portal: string }>;
}): Promise<Metadata> {
  const { portal: key } = await params;
  const portal = getPortalByKey(key);
  if (!portal) {
    return { title: 'Demo Not Found | Alpha Edu Hub' };
  }
  return {
    title: `${portal.label} Demo | Alpha Edu Hub`,
    description: `Interactive demo preview of the Alpha Edu Hub ${portal.label} dashboard using simulated sample data.`,
  };
}

export default async function DemoPortalPage({
  params,
}: {
  params: Promise<{ portal: string }>;
}) {
  const { portal: key } = await params;
  const portal = getPortalByKey(key);
  if (!portal) {
    notFound();
  }
  return <DemoDashboardWorkspace portal={portal} />;
}
