import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

/**
 * GET /api/mobile/institution-brand
 * Returns institutional app display name (excluding legal institution name) for mobile headers.
 * Cached for 5 minutes per tenant.
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_mobile_inst_brand_${actor.tenantId}`;
    const { data, hit } = await withCachedQuery(cacheKey, 300, async () => {
      const rows = await query<{ app_display_name: string | null }>(
        `SELECT app_display_name
         FROM public.institutions
         WHERE id = $1::uuid
         LIMIT 1;`,
        [actor.tenantId]
      );
      return {
        app_display_name: (rows[0]?.app_display_name || '').trim(),
      };
    });

    return NextResponse.json(
      { success: true, ...data },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load institution branding' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
