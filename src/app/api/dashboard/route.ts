import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { formatTimeAgo, formatIndianCurrency } from '@/lib/utils';
import { DashboardPayload } from '@/types';
import { getCachedAsync, setCached } from '@/lib/cache';
import { hasPlatformPermission, requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'any_assigned');
  if (!auth.ok) return auth.response;

  try {
    const canInstitutions = hasPlatformPermission(auth.actor, 'institutions:manage');
    const canOnboarding = hasPlatformPermission(auth.actor, 'onboarding:manage');
    const canPayments = hasPlatformPermission(auth.actor, 'payments:manage');
    const canAudit = hasPlatformPermission(auth.actor, 'audit:read');

    const scopeParts: string[] = [];
    if (canInstitutions) scopeParts.push('institutions:manage');
    if (canOnboarding) scopeParts.push('onboarding:manage');
    if (canPayments) scopeParts.push('payments:manage');
    if (canAudit) scopeParts.push('audit:read');
    const scopeKey = auth.actor.isRootOwner ? 'root' : (scopeParts.join(',') || 'none');

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === '1';
    const cacheKey = `api_dashboard_payload:${scopeKey}`;
    const cached = forceRefresh ? null : await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
          'Cache-Control': 'private, no-store',
        },
      });
    }

    // Only execute queries for sections the caller is authorized to inspect.
    const dbStartedAt = Date.now();
    const shouldQuerySummary = canInstitutions || canOnboarding || canPayments;
    const shouldQueryGrowth = canInstitutions || canPayments;

    const [
      instRes,
      growthHistory,
      recentInstitutions,
      rawActivities,
      systemHealth,
      subscriptionPlans,
    ] = await Promise.all([
      shouldQuerySummary
        ? query<{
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
          `)
        : Promise.resolve([]),

      shouldQueryGrowth
        ? query(`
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
          `)
        : Promise.resolve([]),

      canInstitutions
        ? query(`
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
          `)
        : Promise.resolve([]),

      canAudit
        ? query(`
            SELECT id, type, title, description, color, created_at, institution_id
            FROM platform_activities
            ORDER BY created_at DESC
            LIMIT 10;
          `)
        : Promise.resolve([]),

      canAudit
        ? query(`
            SELECT id, service_name, status, latency_ms, uptime_percentage, last_checked
            FROM platform_system_health
            ORDER BY id ASC;
          `)
        : Promise.resolve([]),

      canPayments
        ? query(`
            SELECT id, name, monthly_price, student_limit, staff_limit, description, features, is_active
            FROM subscription_plans
            ORDER BY monthly_price ASC;
          `)
        : Promise.resolve([]),
    ]);

    const dbDurationMs = Date.now() - dbStartedAt;
    const summaryRow = instRes[0];
    const totalInstitutions = canInstitutions ? parseInt(summaryRow?.total_count || '0', 10) : 0;
    const activeInstitutions = canInstitutions ? parseInt(summaryRow?.active_count || '0', 10) : 0;
    const totalStudents = canInstitutions ? parseInt(summaryRow?.total_students || '0', 10) : 0;
    const totalStaff = canInstitutions ? parseInt(summaryRow?.total_staff || '0', 10) : 0;
    const monthlyRevenue = canPayments ? parseFloat(summaryRow?.total_revenue || '0') : 0;
    const pendingCount = canOnboarding ? parseInt(summaryRow?.pending_count || '0', 10) : 0;

    const recentActivities = canAudit
      ? (rawActivities || []).map((act: any) => ({
          ...act,
          time_ago: formatTimeAgo(act.created_at),
        }))
      : [];

    const normalizedHistory = shouldQueryGrowth && Array.isArray(growthHistory)
      ? growthHistory.map((row: any) => ({
          id: row.id,
          month_label: row.month_label,
          month_index: row.month_index,
          year: row.year,
          active_institutions: canInstitutions ? Number(row.active_institutions || 0) : 0,
          total_students: canInstitutions ? Number(row.total_students || 0) : 0,
          monthly_revenue: canPayments ? Number(row.monthly_revenue || 0) : 0,
        }))
      : [];

    const filteredInstitutions = canInstitutions
      ? (recentInstitutions || []).map((inst: any) =>
          canPayments ? inst : { ...inst, monthly_fee: null }
        )
      : [];

    const payload: DashboardPayload = {
      summary: {
        totalInstitutions,
        institutionsTrend: canInstitutions
          ? `${activeInstitutions} active tenant${activeInstitutions === 1 ? '' : 's'}`
          : 'Restricted',
        totalStudents,
        studentsTrend: canInstitutions
          ? `${totalStudents} enrolled student${totalStudents === 1 ? '' : 's'}`
          : 'Restricted',
        totalStaff,
        staffTrend: canInstitutions
          ? `${totalStaff} active faculty`
          : 'Restricted',
        monthlyRevenue,
        monthlyRevenueFormatted: canPayments
          ? formatIndianCurrency(monthlyRevenue)
          : 'Restricted',
        revenueTrend: canPayments ? 'Active MRR' : 'Restricted',
        pendingApprovalsCount: pendingCount,
      },
      growthHistory: normalizedHistory,
      recentInstitutions: filteredInstitutions,
      recentActivities,
      systemHealth: canAudit ? systemHealth : [],
      subscriptionPlans: canPayments ? subscriptionPlans : [],
    };

    const responseData = {
      success: true,
      data: payload,
      permissionsScope: scopeParts,
    };
    setCached(cacheKey, responseData, 30);

    return NextResponse.json(responseData, {
      headers: {
        'X-Cache': 'MISS',
        'Server-Timing': `db;dur=${dbDurationMs};desc="Dashboard database queries"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error: any) {
    console.error('Error fetching dashboard payload:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch dashboard data' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
