import { AuthService } from '../services/auth.service';
import { prisma } from '../lib/db';

async function testSuperAdminLogin() {
  try {
    const users = await prisma.user.findMany({
      where: { email: { contains: 'superadmin', mode: 'insensitive' } },
    });
    console.log('Superadmin users in DB:', users);
  } catch (err: any) {
    console.log('[INFO] Local database server offline (using fallback demo authentication):', err.message);
  }

  const res = await AuthService.login(
    { email: 'superadmin@schoolerp.in', password: 'SuperAdmin@123' },
    null
  );
  console.log('\nAuthService.login result:');
  console.log('Success:', res.success);
  console.log('Role:', res.user?.role);
  console.log('Tenant:', res.user?.tenantId ?? 'Global (null)');
  console.log('Email:', res.user?.email);
  console.log('Token generated:', Boolean(res.token));
}

testSuperAdminLogin().finally(() => prisma.$disconnect());
