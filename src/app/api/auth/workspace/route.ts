import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { resolveEffectivePermissions } from '@/lib/auth/permissions';
import { canAccessPortal, getPortalByKey, getPortalDashboardUrl } from '@/lib/auth/portals';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const requestedPortal = typeof body.portal === 'string' ? body.portal.trim() : '';
  const requestedWorkspace = typeof body.workspace === 'string' ? body.workspace.trim() : '';

  if (!requestedPortal && !requestedWorkspace) {
    return NextResponse.json(
      { success: false, error: 'portal or workspace key is required' },
      { status: 400 }
    );
  }

  const ctx = await resolveEffectivePermissions(actor);

  let targetWorkspace: string | null = null;
  let destinationUrl: string | null = null;

  if (requestedPortal) {
    const portal = getPortalByKey(requestedPortal);
    if (!portal) {
      return NextResponse.json({ success: false, error: 'Unknown portal key' }, { status: 400 });
    }
    const accessCtx = {
      role: actor.role,
      roleSlugs: ctx.roleSlugs,
      erpPermissions: ctx.permissions,
      enabledModules: ctx.enabledModules,
    };
    if (!canAccessPortal(portal, accessCtx)) {
      return NextResponse.json(
        {
          success: false,
          code: 'PORTAL_FORBIDDEN',
          error: 'Forbidden: This portal is either disabled for your institution or not authorized for your role.',
        },
        { status: 403 }
      );
    }
    targetWorkspace = portal.workspaceKey;
    destinationUrl = getPortalDashboardUrl(portal, accessCtx);
  } else {
    const matched = ctx.workspaces.find((w) => w.key === requestedWorkspace);
    if (!matched) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You are not authorized for this workspace.' },
        { status: 403 }
      );
    }
    targetWorkspace = matched.key;
    destinationUrl = matched.href;
  }

  const response = NextResponse.json({
    success: true,
    activeWorkspace: targetWorkspace,
    destinationUrl,
  });
  response.cookies.set('alpha_workspace', targetWorkspace, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
