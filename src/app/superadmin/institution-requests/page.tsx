import { prisma } from '@/lib/db';
import InstitutionRequestsManagerClient from '@/components/superadmin/InstitutionRequestsManagerClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Institution Requests — Super Admin Alpha Edu Hub',
  description: 'Manage and review school and college registration applications for Alpha Edu Hub.',
};

export default async function SuperAdminInstitutionRequestsPage() {
  let applications: any[] = [];
  let totalCount = 0;

  try {
    const results = await Promise.all([
      prisma.institutionApplication.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          reviewedBy: {
            select: { firstName: true, lastName: true, email: true },
          },
          tenant: {
            select: { id: true, name: true, slug: true },
          },
        },
        take: 100,
      }),
      prisma.institutionApplication.count(),
    ]);
    applications = results[0];
    totalCount = results[1];
  } catch (err) {
    console.warn('[SUPERADMIN] Database unavailable for institution requests query, using fallback demo data');
  }

  return (
    <InstitutionRequestsManagerClient
      initialApplications={applications as any}
      totalCount={totalCount}
    />
  );
}
