import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'payments:manage');
  if (!auth.ok) return auth.response;

  try {
    const cacheKey = 'api_subscriptions_overview_v1';
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const [plans, distribution] = await Promise.all([
      query('SELECT * FROM subscription_plans ORDER BY monthly_price ASC;'),
      query(`
        SELECT 
          plan_id, 
          COUNT(*)::int as institution_count,
          SUM(monthly_fee)::numeric as total_monthly_revenue
        FROM institutions
        WHERE status = 'active'
        GROUP BY plan_id;
      `),
    ]);

    const payload = { success: true, plans, distribution };
    setCached(cacheKey, payload, 60);
    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch subscription plans' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
