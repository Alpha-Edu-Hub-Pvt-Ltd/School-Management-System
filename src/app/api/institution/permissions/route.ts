import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, { actor, permission: 'rbac:view' });
  if (!auth.ok) return auth.response;

  try {
    const permissions = await query(
      `SELECT id, code, module_key, action, description, is_sensitive
       FROM permissions
       ORDER BY module_key ASC, action ASC;`
    );
    return NextResponse.json({ success: true, permissions });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to load permission catalog' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
