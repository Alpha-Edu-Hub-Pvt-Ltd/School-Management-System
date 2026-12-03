import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const users = await query(`
      SELECT 
        id, full_name, email, role, avatar_initials, last_active, status
      FROM platform_users
      ORDER BY created_at ASC;
    `);

    return NextResponse.json({
      success: true,
      users: users.map((u) => ({
        id: u.id,
        name: u.full_name,
        email: u.email,
        role: u.role === 'super_admin' ? 'Super Admin' : u.role === 'admin' ? 'Admin' : 'Support Lead',
        initials: u.avatar_initials || u.full_name.slice(0, 2).toUpperCase(),
        status: u.status || 'active',
        access: u.role === 'super_admin' ? 'Full Platform Root & Shard Access' : 'Tenant Management & Operations',
        lastActive: 'Active today',
      })),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: getHttpErrorStatus(error) }
    );
  }
}
