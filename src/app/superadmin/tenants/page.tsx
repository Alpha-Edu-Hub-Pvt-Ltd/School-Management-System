import { Suspense } from 'react';
import { prisma } from '@/lib/db';
import TenantsManagerClient, {
  TenantListItem,
  PlanOption,
} from '@/components/superadmin/TenantsManagerClient';

export const dynamic = 'force-dynamic';

export default async function SuperAdminTenantsPage() {
  let tenants: any[] = [];
  let plans: any[] = [];
  let studentGroups: any[] = [];
  let teacherGroups: any[] = [];

  try {
    const results = await Promise.all([
      prisma.tenant.findMany({
        include: {
          subscriptionPlan: true,
          branding: true,
          domains: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.subscriptionPlan.findMany({
        where: { isActive: true },
        orderBy: { priceMonthly: 'asc' },
      }),
      prisma.studentProfile.groupBy({
        by: ['tenantId'],
        _count: { id: true },
      }),
      prisma.teacherProfile.groupBy({
        by: ['tenantId'],
        _count: { id: true },
      }),
    ]);
    tenants = results[0];
    plans = results[1];
    studentGroups = results[2];
    teacherGroups = results[3];
  } catch (err) {
    console.warn('[SUPERADMIN] Database unavailable for tenants query, using fallback demo data');
  }

  if (tenants.length === 0) {
    tenants = [
      {
        id: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760',
        name: 'Apex International Academy',
        slug: 'apex-international-academy',
        email: 'admin@apex-international-academy.edu.in',
        phone: '+91 98765 43210',
        address: 'Model Town, Phase II',
        city: 'Ludhiana',
        state: 'Punjab',
        pincode: '141002',
        board: 'CBSE',
        subscriptionPlanId: 'enterprise',
        subscriptionPlan: {
          id: 'enterprise',
          name: 'Enterprise Plan',
          priceMonthly: 14999,
          maxStudents: 2000,
        },
        subscriptionStatus: 'ACTIVE',
        isActive: true,
        domains: [
          { id: 'dom-1', domain: 'apex-international-academy.alphaeduhub.com', isPrimary: true, isVerified: true },
        ],
        branding: {
          primaryColor: '#2563EB',
          tagline: 'Excellence in Education',
        },
        createdAt: new Date('2026-11-21T00:00:00Z'),
      },
    ];
    studentGroups = [{ tenantId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', _count: { id: 1 } }];
    teacherGroups = [{ tenantId: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', _count: { id: 1 } }];
  }

  if (plans.length === 0) {
    plans = [
      { id: '00000000-0000-0000-0000-000000000002', name: 'Alpha Edu Hub Lite', priceMonthly: 8, maxStudents: 2000, maxStaff: 100 },
      { id: '00000000-0000-0000-0000-000000000001', name: 'Alpha Edu Hub Prime', priceMonthly: 11, maxStudents: 5000, maxStaff: 300 },
      { id: '00000000-0000-0000-0000-000000000003', name: 'White Label', priceMonthly: 25, maxStudents: 10000, maxStaff: 1000 },
    ];
  }

  const studentCountMap = new Map<string, number>();
  studentGroups.forEach((g) => studentCountMap.set(g.tenantId, g._count.id));

  const teacherCountMap = new Map<string, number>();
  teacherGroups.forEach((g) => teacherCountMap.set(g.tenantId, g._count.id));

  const tenantItems: TenantListItem[] = tenants.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    email: t.email,
    phone: t.phone,
    address: t.address,
    city: t.city,
    state: t.state,
    pincode: t.pincode,
    board: t.board,
    subscriptionPlanId: t.subscriptionPlanId,
    subscriptionPlanName: t.subscriptionPlan?.name || 'Default Plan',
    subscriptionPlanPrice: Number(t.subscriptionPlan?.priceMonthly || 0),
    maxStudents: t.subscriptionPlan?.maxStudents || 1000,
    subscriptionStatus: t.subscriptionStatus as any,
    isActive: t.isActive,
    studentCount: studentCountMap.get(t.id) || 0,
    teacherCount: teacherCountMap.get(t.id) || 0,
    domains: t.domains.map((d: any) => ({
      id: d.id,
      domain: d.domain,
      isPrimary: d.isPrimary,
      isVerified: d.isVerified,
    })),
    branding: t.branding
      ? {
          primaryColor: t.branding.primaryColor,
          tagline: t.branding.tagline,
        }
      : null,
    createdAt: t.createdAt.toISOString(),
  }));

  const planOptions: PlanOption[] = plans.map((p) => ({
    id: p.id,
    name: p.name,
    priceMonthly: Number(p.priceMonthly),
    maxStudents: p.maxStudents,
    maxStaff: p.maxStaff,
  }));

  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading directory...</div>}>
      <TenantsManagerClient tenants={tenantItems} plans={planOptions} />
    </Suspense>
  );
}
