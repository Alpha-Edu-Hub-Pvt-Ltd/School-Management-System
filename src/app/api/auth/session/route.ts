import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import { ROLE_PERMISSIONS, type UserRole } from '@/lib/auth/rbac';
import { resolveEffectivePermissions } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

function readCookie(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const user = actor && {
    userId: actor.userId,
    name: actor.name || actor.email,
    email: actor.email,
    role: actor.role,
    institutionId: actor.tenantId,
    isRootOwner: actor.isSuperAdmin && isRootOwnerEmail(actor.email),
  };
  const cookieHeader = request.headers.get('cookie') || '';
  const refreshAvailable = !user && /(?:^|;\s*)refresh_token=/.test(cookieHeader);

  let erpContext: {
    erpPermissions: string[];
    enabledModules: Record<string, boolean>;
    roleSlugs: string[];
    workspaces: Array<{ key: string; label: string; href: string; roleSlug?: string }>;
    activeWorkspace: string | null;
  } | null = null;

  if (actor) {
    const resolved = await resolveEffectivePermissions(actor);
    const cookieWorkspace = readCookie(request, 'alpha_workspace');
    const validWorkspace =
      cookieWorkspace && resolved.workspaces.some((w) => w.key === cookieWorkspace)
        ? cookieWorkspace
        : resolved.workspaces[0]?.key || null;

    erpContext = {
      erpPermissions: resolved.permissions,
      enabledModules: resolved.enabledModules,
      roleSlugs: resolved.roleSlugs,
      workspaces: resolved.workspaces,
      activeWorkspace: validWorkspace,
    };
  }

  return NextResponse.json(
    {
      success: true,
      authenticated: Boolean(user),
      user,
      permissions: user ? ROLE_PERMISSIONS[user.role as UserRole] ?? [] : [],
      erpPermissions: erpContext?.erpPermissions ?? [],
      enabledModules: erpContext?.enabledModules ?? {},
      roleSlugs: erpContext?.roleSlugs ?? [],
      workspaces: erpContext?.workspaces ?? [],
      activeWorkspace: erpContext?.activeWorkspace ?? null,
      refreshAvailable,
    },
    {
      headers: { 'Cache-Control': 'private, no-store' },
    }
  );
}
