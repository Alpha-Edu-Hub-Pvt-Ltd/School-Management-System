import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { formatTimeAgo, formatIndianCurrency } from '@/lib/utils';
import { DashboardPayload } from '@/types';
import { getCached, setCached } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const cacheKey = 'api_dashboard_payload';
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // Concurrently fetch all dashboard datasets from Supabase to maximize throughput
    const [
      instRes,
      growthHistory,
      recentInstitutions,
      rawActivities,
      systemHealth,
      subscriptionPlans,
    ] = await Promise.all([
      // 1. Institutions summary directly from Supabase
      query<{
        total_count: string;
        active_count: string;
        pending_count: string;
        total_students: string;
        total_staff: string;
        total_revenue: string;
      }>(`
        SELECT 
          COUNT(*)::text as total_count,
          COUNT(CASE WHEN status = 'active' THEN 1 END)::text as active_count,
          COUNT(CASE WHEN status = 'pending' THEN 1 END)::text as pending_count,
          COALESCE((SELECT COUNT(*) FROM institutional_students), 0)::text as total_students,
          COALESCE((SELECT COUNT(*) FROM institutional_staff), 0)::text as total_staff,
          COALESCE(SUM(CASE WHEN status = 'active' THEN monthly_fee ELSE 0 END), 0)::text as total_revenue
        FROM institutions;
      `),

      // 2. Growth history for the interactive chart directly from Supabase
      query(`
        SELECT id, month_label, month_index, year, active_institutions, total_students, monthly_revenue
        FROM platform_metrics_history
        ORDER BY year ASC, month_index ASC;
      `),

      // 3. Recent institutions directly from Supabase with live dynamic counts
      query(`
        SELECT 
          id, name, slug, domain, location, city, state, contact_email, 
          contact_phone, status, plan_id,
          COALESCE((SELECT COUNT(*)::int FROM institutional_students WHERE institution_id = institutions.id), student_count) as student_count,
          COALESCE((SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = institutions.id), staff_count) as staff_count, 
          max_student_capacity, max_staff_capacity, logo_icon, monthly_fee, 
          created_at, updated_at
        FROM institutions
        ORDER BY created_at DESC
        LIMIT 10;
      `),

      // 4. Recent activities directly from Supabase
      query(`
        SELECT id, type, title, description, color, created_at, institution_id
        FROM platform_activities
        ORDER BY created_at DESC
        LIMIT 10;
      `),

      // 5. System health status directly from Supabase
      query(`
        SELECT id, service_name, status, latency_ms, uptime_percentage, last_checked
        FROM platform_system_health
        ORDER BY id ASC;
      `),

      // 6. Subscription plans directly from Supabase
      query(`
        SELECT id, name, monthly_price, student_limit, staff_limit, description, features, is_active
        FROM subscription_plans
        ORDER BY monthly_price ASC;
      `),
    ]);

    const summaryRow = instRes[0];
    const totalInstitutions = parseInt(summaryRow?.total_count || '0', 10);
    const activeInstitutions = parseInt(summaryRow?.active_count || '0', 10);
    const totalStudents = parseInt(summaryRow?.total_students || '0', 10);
    const totalStaff = parseInt(summaryRow?.total_staff || '0', 10);
    const monthlyRevenue = parseFloat(summaryRow?.total_revenue || '0');
    const pendingCount = parseInt(summaryRow?.pending_count || '0', 10);

    const recentActivities = rawActivities.map((act) => ({
      ...act,
      time_ago: formatTimeAgo(act.created_at),
    }));

    const payload: DashboardPayload = {
      summary: {
        totalInstitutions,
        institutionsTrend: `${activeInstitutions} active tenant${activeInstitutions === 1 ? '' : 's'}`,
        totalStudents,
        studentsTrend: `${totalStudents} enrolled student${totalStudents === 1 ? '' : 's'}`,
        totalStaff,
        staffTrend: `${totalStaff} active faculty`,
        monthlyRevenue,
        monthlyRevenueFormatted: formatIndianCurrency(monthlyRevenue),
        revenueTrend: `Active MRR`,
        pendingApprovalsCount: pendingCount,
      },
      growthHistory,
      recentInstitutions,
      recentActivities,
      systemHealth,
      subscriptionPlans,
    };

    const responseData = { success: true, data: payload };
    setCached(cacheKey, responseData, 30);

    return NextResponse.json(responseData, {
      headers: {
        'X-Cache': 'MISS',
        'Server-Timing': 'db;desc="Database Query Roundtrip"',
      },
    });
  } catch (error: any) {
    console.error('Error fetching dashboard payload:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch dashboard data' },
      { status: 500 }
    );
  }
}
