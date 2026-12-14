import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

/**
 * GET /api/mobile/bundle
 * Redis-cached wrapper around `get_student_complete_bundle` and `get_faculty_complete_bundle`.
 * Identity and tenant scope are derived strictly from the verified session token (`actor`).
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId || !['student', 'faculty'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_mobile_bundle_${actor.role}_${actor.tenantId}_${actor.userId}`;
    const forceRefresh = new URL(request.url).searchParams.get('refresh') === '1';
    if (forceRefresh) {
      await invalidateCacheAsync(cacheKey);
    }

    const { data: bundle, hit } = await withCachedQuery(cacheKey, 30, async () => {
      const rpcName =
        actor.role === 'faculty'
          ? 'get_faculty_complete_bundle'
          : 'get_student_complete_bundle';
      const rows = await query<{ bundle: unknown }>(
        `SELECT ${rpcName}($1::uuid, $2::uuid) AS bundle;`,
        [actor.userId, actor.tenantId]
      );
      return rows[0]?.bundle ?? null;
    });

    return NextResponse.json(
      { success: true, bundle },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load mobile bundle' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
