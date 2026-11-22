import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const plans = await query('SELECT * FROM subscription_plans ORDER BY monthly_price ASC;');
    
    // Aggregate subscriptions per plan
    const distribution = await query(`
      SELECT 
        plan_id, 
        COUNT(*)::int as institution_count,
        SUM(monthly_fee)::numeric as total_monthly_revenue
      FROM institutions
      WHERE status = 'active'
      GROUP BY plan_id;
    `);

    return NextResponse.json({ success: true, plans, distribution });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch subscription plans' },
      { status: 500 }
    );
  }
}
