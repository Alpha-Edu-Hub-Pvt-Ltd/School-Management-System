import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { TENANT_COOKIE_NAME, isValidUUID } from '@/lib/tenant';
import { invalidateCache } from '@/lib/cache';
import { authenticateRequest, hasPlatformPermission } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const institutionId = String(body?.institutionId || '').trim();

    if (!institutionId || !isValidUUID(institutionId)) {
      return NextResponse.json({ success: false, error: 'Valid institutionId is required' }, { status: 400 });
    }

    const canCrossTenant = hasPlatformPermission(actor, 'institutions:manage');
    if (!canCrossTenant && (!actor.tenantId || actor.tenantId !== institutionId)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: You may only switch into your assigned institution.' },
        { status: 403 }
      );
    }

    const rows = await query(
      `SELECT id, name, slug, domain, status FROM institutions WHERE id = $1 LIMIT 1;`,
      [institutionId]
    );

    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
    }

    const institution = rows[0];

    // Invalidate global caches so UI pulls fresh data for this tenant
    invalidateCache('api_institution_data');
    invalidateCache('api_institution_students');
    invalidateCache('api_dashboard');

    const res = NextResponse.json({
      success: true,
      message: `Switched active campus to ${institution.name}`,
      institution,
    });

    // Set active tenant cookie (30 days validity)
    res.cookies.set(TENANT_COOKIE_NAME, institution.id, {
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: false, // accessible to client for fast state sync
    });

    return res;
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
