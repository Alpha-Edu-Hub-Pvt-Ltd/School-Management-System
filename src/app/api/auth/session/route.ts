import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import { ROLE_PERMISSIONS, type UserRole } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const user = actor && {
    userId: actor.userId,
    name: actor.name || actor.email,
    email: actor.email,
    role: actor.role,
    institutionId: actor.tenantId,
    isRootOwner: actor.isSuperAdmin && isRootOwnerEmail(actor.email),
    mustChangePassword: Boolean(actor.mustChangePassword),
  };
  const cookieHeader = request.headers.get('cookie') || '';
  const refreshAvailable = !user && /(?:^|;\s*)refresh_token=/.test(cookieHeader);

  return NextResponse.json({
    success: true,
    authenticated: Boolean(user),
    user,
    permissions: user ? ROLE_PERMISSIONS[user.role as UserRole] ?? [] : [],
    refreshAvailable,
  }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
