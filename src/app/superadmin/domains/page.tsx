import { prisma } from '@/lib/db';
import DomainsManagerClient, {
  DomainRecordItem,
  TenantSimpleOption,
} from '@/components/superadmin/DomainsManagerClient';

export const dynamic = 'force-dynamic';

export default async function SuperAdminDomainsPage() {
  let domainRecords: any[] = [];
  let tenantRecords: any[] = [];

  try {
    const results = await Promise.all([
      prisma.tenantDomain.findMany({
        include: {
          tenant: {
            select: {
              name: true,
              slug: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.tenant.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
        },
        orderBy: { name: 'asc' },
      }),
    ]);
    domainRecords = results[0];
    tenantRecords = results[1];
  } catch (err) {
    console.warn('[SUPERADMIN] Database unavailable for domains query, using fallback demo data');
  }

  if (domainRecords.length === 0) {
    domainRecords = [
      {
        id: 'dom-1',
        tenantId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
        tenant: { name: 'Apex International Academy', slug: 'apex-international-academy' },
        domain: 'apex-international-academy.alphaeduhub.com',
        isPrimary: true,
        isVerified: true,
        verificationToken: null,
        verifiedAt: new Date('2026-11-21T00:00:00Z'),
        createdAt: new Date('2026-11-21T00:00:00Z'),
      },
    ];
    tenantRecords = [
      {
        id: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
        name: 'Apex International Academy',
        slug: 'apex-international-academy',
      },
    ];
  }

  const domainItems: DomainRecordItem[] = domainRecords.map((d) => ({
    id: d.id,
    tenantId: d.tenantId,
    tenantName: d.tenant.name,
    tenantSlug: d.tenant.slug,
    domain: d.domain,
    isPrimary: d.isPrimary,
    isVerified: d.isVerified,
    verificationToken: d.verificationToken,
    verifiedAt: d.verifiedAt ? d.verifiedAt.toISOString() : null,
    createdAt: d.createdAt.toISOString(),
  }));

  const tenantOptions: TenantSimpleOption[] = tenantRecords.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
  }));

  return <DomainsManagerClient domains={domainItems} tenants={tenantOptions} />;
}
