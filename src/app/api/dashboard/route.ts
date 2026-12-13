import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { formatTimeAgo, formatIndianCurrency } from '@/lib/utils';
import { DashboardPayload } from '@/types';
import { getCachedAsync, setCached } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === '1';
    const cacheKey = 'api_dashboard_payload';
    const cached = forceRefresh ? null : await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // Every dashboard value is read from the database. Query failures fail the request.
    const dbStartedAt = Date.now();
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
          COALESCE((SELECT COUNT(*) FROM institutional_students WHERE deleted_at IS NULL), 0)::text as total_students,
          COALESCE((SELECT COUNT(*) FROM institutional_staff), 0)::text as total_staff,
          COALESCE(SUM(CASE WHEN status = 'active' THEN monthly_fee ELSE 0 END), 0)::text as total_revenue
        FROM institutions;
      `),

      // 2. Live rolling 12-month growth series derived directly from institutions & students tables
      query(`
        WITH months AS (
          SELECT
            ((gs + INTERVAL '1 month') AT TIME ZONE 'Asia/Kolkata') AS month_end_ts,
            TO_CHAR(gs, 'Mon') AS month_label,
            EXTRACT(MONTH FROM gs)::int AS month_index,
            EXTRACT(YEAR FROM gs)::int AS year,
            ROW_NUMBER() OVER (ORDER BY gs ASC)::int AS id
          FROM generate_series(
            date_trunc('month', (NOW() AT TIME ZONE 'Asia/Kolkata')) - INTERVAL '11 months',
            date_trunc('month', (NOW() AT TIME ZONE 'Asia/Kolkata')),
            INTERVAL '1 month'
          ) AS gs
        ),
        institution_history AS (
          SELECT
            m.id,
            COUNT(i.id) FILTER (
              WHERE COALESCE(i.status, 'active') = 'active'
                OR (COALESCE(i.status, 'active') = 'archived' AND COALESCE(i.updated_at, NOW()) >= m.month_end_ts)
            )::int AS active_institutions,
            COALESCE(
              SUM(COALESCE(i.monthly_fee, 0)) FILTER (
                WHERE COALESCE(i.status, 'active') = 'active'
                  OR (COALESCE(i.status, 'active') = 'archived' AND COALESCE(i.updated_at, NOW()) >= m.month_end_ts)
              ),
              0
            )::numeric AS monthly_revenue
          FROM months m
          LEFT JOIN institutions i ON i.created_at < m.month_end_ts
          GROUP BY m.id, m.month_end_ts
        ),
        student_history AS (
          SELECT
            m.id,
            COUNT(st.id) FILTER (
              WHERE st.deleted_at IS NULL OR st.deleted_at >= m.month_end_ts
            )::int AS total_students
          FROM months m
          LEFT JOIN institutional_students st ON st.created_at < m.month_end_ts
          GROUP BY m.id, m.month_end_ts
        )
        SELECT
          m.id,
          m.month_label,
          m.month_index,
          m.year,
          COALESCE(ih.active_institutions, 0) AS active_institutions,
          COALESCE(sh.total_students, 0) AS total_students,
          COALESCE(ih.monthly_revenue, 0) AS monthly_revenue
        FROM months m
        LEFT JOIN institution_history ih ON ih.id = m.id
        LEFT JOIN student_history sh ON sh.id = m.id
        ORDER BY m.year ASC, m.month_index ASC;
      `),

      // 3. Recent institutions directly from Supabase with live dynamic counts
      query(`
        SELECT 
          id, name, slug, domain, location, city, state, contact_email, 
          contact_phone, status, plan_id,
          COALESCE((SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = institutions.id), student_count) as student_count,
          COALESCE((SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = institutions.id), staff_count) as staff_count, 
          max_student_capacity, max_staff_capacity, logo_icon, monthly_fee, 
          notes, created_at, updated_at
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

    const dbDurationMs = Date.now() - dbStartedAt;
    const summaryRow = instRes[0];
    const totalInstitutions = parseInt(summaryRow?.total_count || '0', 10);
    const activeInstitutions = parseInt(summaryRow?.active_count || '0', 10);
    const totalStudents = parseInt(summaryRow?.total_students || '0', 10);
    const totalStaff = parseInt(summaryRow?.total_staff || '0', 10);
    const monthlyRevenue = parseFloat(summaryRow?.total_revenue || '0');
    const pendingCount = parseInt(summaryRow?.pending_count || '0', 10);

    const recentActivities = (rawActivities || []).map((act: any) => ({
      ...act,
      time_ago: formatTimeAgo(act.created_at),
    }));

    const normalizedHistory = Array.isArray(growthHistory) ? growthHistory : [];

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
      growthHistory: normalizedHistory,
      recentInstitutions: recentInstitutions || [],
      recentActivities,
      systemHealth,
      subscriptionPlans,
    };

    const responseData = { success: true, data: payload };
    setCached(cacheKey, responseData, 30);

    return NextResponse.json(responseData, {
      headers: {
        'X-Cache': 'MISS',
        'Server-Timing': `db;dur=${dbDurationMs};desc="Dashboard database queries"`,
      },
    });
  } catch (error: any) {
    console.error('Error fetching dashboard payload:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch dashboard data' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
