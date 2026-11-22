import { prisma } from '@/lib/db';
import SubscriptionsManagerClient, {
  PlanItem,
} from '@/components/superadmin/SubscriptionsManagerClient';

export const dynamic = 'force-dynamic';

export default async function SuperAdminSubscriptionsPage() {
  let plans: any[] = [];
  let studentGroups: any[] = [];

  try {
    const results = await Promise.all([
      prisma.subscriptionPlan.findMany({
        include: {
          tenants: {
            select: {
              id: true,
              subscriptionStatus: true,
              isActive: true,
            },
          },
        },
        orderBy: { priceMonthly: 'asc' },
      }),
      prisma.studentProfile.groupBy({
        by: ['tenantId'],
        _count: { id: true },
      }),
    ]);
    plans = results[0];
    studentGroups = results[1];
  } catch (err) {
    console.warn('[SUPERADMIN] Database unavailable for subscriptions query, using fallback demo plans');
  }

  if (plans.length === 0) {
    plans = [
      {
        id: '00000000-0000-0000-0000-000000000002',
        name: 'Alpha Edu Hub Lite',
        priceMonthly: 8,
        priceAnnual: 88,
        maxStudents: 2000,
        maxStaff: 100,
        isActive: true,
        features: { admission: true, attendance: true, fees: true, exams: true, reports: true },
        tenants: [],
      },
      {
        id: '00000000-0000-0000-0000-000000000001',
        name: 'Alpha Edu Hub Prime',
        priceMonthly: 11,
        priceAnnual: 120,
        maxStudents: 5000,
        maxStaff: 300,
        isActive: true,
        features: { admission: true, attendance: true, fees: true, exams: true, reports: true, portals: true, notifications: true, timetable: true, pwa: true, analytics: true },
        tenants: [
          { id: '1d3f0120-3bc2-4e42-92a2-fa67f86ae760', subscriptionStatus: 'ACTIVE', isActive: true },
        ],
      },
      {
        id: '00000000-0000-0000-0000-000000000003',
        name: 'White Label',
        priceMonthly: 25,
        priceAnnual: 270,
        maxStudents: 10000,
        maxStaff: 1000,
        isActive: true,
        features: { admission: true, attendance: true, fees: true, exams: true, reports: true, portals: true, notifications: true, timetable: true, pwa: true, analytics: true, customDomain: true, whiteLabel: true, prioritySupport: true },
        tenants: [],
      },
    ];
    studentGroups = [{ tenantId: '3c9a7747-cffd-40e1-be07-374b47817e5f', _count: { id: 1240 } }];
  }

  const studentCountMap = new Map<string, number>();
  studentGroups.forEach((g) => {
    studentCountMap.set(g.tenantId, g._count.id);
  });

  let totalMrr = 0;

  const planItems: PlanItem[] = plans.map((p) => {
    const activeTenants = p.tenants.filter(
      (t: any) => t.subscriptionStatus === 'ACTIVE' && t.isActive
    );
    const activeTenantsCount = activeTenants.length;
    const enrolledStudents = activeTenants.reduce(
      (acc: number, t: any) => acc + (studentCountMap.get(t.id) || 0),
      0
    );
    const perStudentRate = Number(p.priceMonthly);
    const monthlyRev =
      enrolledStudents > 0
        ? enrolledStudents * perStudentRate
        : activeTenantsCount * perStudentRate;

    totalMrr += monthlyRev;

    return {
      id: p.id,
      name: p.name,
      maxStudents: p.maxStudents,
      maxStaff: p.maxStaff,
      features: (p.features as Record<string, boolean>) || {},
      priceMonthly: perStudentRate,
      priceAnnual: Number(p.priceAnnual),
      isActive: p.isActive,
      tenantCount: activeTenantsCount,
      enrolledStudents,
      totalMonthlyRevenue: monthlyRev,
    };
  });

  const totalArr = totalMrr * 12;

  return (
    <SubscriptionsManagerClient
      plans={planItems}
      totalMrr={totalMrr}
      totalArr={totalArr}
    />
  );
}
