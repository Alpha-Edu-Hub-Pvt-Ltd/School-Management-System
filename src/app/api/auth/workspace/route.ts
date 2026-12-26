import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { resolveEffectivePermissions } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  if (!actor) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const requestedWorkspace = String(body.workspace || '').trim();
  if (!requestedWorkspace) {
    return NextResponse.json({ success: false, error: 'Workspace key is required' }, { status: 400 });
  }

  const ctx = await resolveEffectivePermissions(actor);
  const matched = ctx.workspaces.find((w) => w.key === requestedWorkspace);
  if (!matched) {
    return NextResponse.json(
      { success: false, error: 'Forbidden: You are not authorized for this workspace.' },
      { status: 403 }
    );
  }

  const response = NextResponse.json({
    success: true,
    activeWorkspace: matched.key,
    destinationUrl: matched.href,
  });
  response.cookies.set('alpha_workspace', matched.key, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
