import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database for School Management System...');

  // 1. Create Subscription Plans (Landing Page Pricing: Lite ₹8/student, Prime ₹11/student, White Label ₹25/student)
  const litePlan = await prisma.subscriptionPlan.upsert({
    where: { id: '00000000-0000-0000-0000-000000000002' },
    update: {
      name: 'Alpha Edu Hub Lite',
      maxStudents: 2000,
      maxStaff: 100,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
      },
      priceMonthly: 8.0,
      priceAnnual: 88.0,
      isActive: true,
    },
    create: {
      id: '00000000-0000-0000-0000-000000000002',
      name: 'Alpha Edu Hub Lite',
      maxStudents: 2000,
      maxStaff: 100,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
      },
      priceMonthly: 8.0,
      priceAnnual: 88.0,
      isActive: true,
    },
  });

  const primePlan = await prisma.subscriptionPlan.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {
      name: 'Alpha Edu Hub Prime',
      maxStudents: 5000,
      maxStaff: 300,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
        portals: true,
        notifications: true,
        timetable: true,
        pwa: true,
        analytics: true,
      },
      priceMonthly: 11.0,
      priceAnnual: 120.0,
      isActive: true,
    },
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Alpha Edu Hub Prime',
      maxStudents: 5000,
      maxStaff: 300,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
        portals: true,
        notifications: true,
        timetable: true,
        pwa: true,
        analytics: true,
      },
      priceMonthly: 11.0,
      priceAnnual: 120.0,
      isActive: true,
    },
  });

  const whiteLabelPlan = await prisma.subscriptionPlan.upsert({
    where: { id: '00000000-0000-0000-0000-000000000003' },
    update: {
      name: 'White Label',
      maxStudents: 10000,
      maxStaff: 1000,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
        portals: true,
        notifications: true,
        timetable: true,
        pwa: true,
        analytics: true,
        customDomain: true,
        whiteLabel: true,
        prioritySupport: true,
      },
      priceMonthly: 25.0,
      priceAnnual: 270.0,
      isActive: true,
    },
    create: {
      id: '00000000-0000-0000-0000-000000000003',
      name: 'White Label',
      maxStudents: 10000,
      maxStaff: 1000,
      features: {
        admission: true,
        attendance: true,
        fees: true,
        exams: true,
        reports: true,
        portals: true,
        notifications: true,
        timetable: true,
        pwa: true,
        analytics: true,
        customDomain: true,
        whiteLabel: true,
        prioritySupport: true,
      },
      priceMonthly: 25.0,
      priceAnnual: 270.0,
      isActive: true,
    },
  });

  const growthPlan = primePlan;

  // 2. Create Super Admin
  const superAdminPassword = await bcrypt.hash('SuperAdmin@123', 12);
  const existingSuperAdmin = await prisma.user.findFirst({
    where: { email: 'superadmin@schoolerp.in', tenantId: null },
  });
  const superAdmin =
    existingSuperAdmin ??
    (await prisma.user.create({
      data: {
        email: 'superadmin@schoolerp.in',
        passwordHash: superAdminPassword,
        firstName: 'Platform',
        lastName: 'SuperAdmin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    }));

  console.log(`✅ Seed complete: Base subscription plans and super admin configured.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
