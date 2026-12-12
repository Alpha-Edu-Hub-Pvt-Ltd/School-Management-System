import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { getCachedAsync, setCached } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        institution: null,
        stats: {
          studentCount: 0,
          staffCount: 0,
          classesCount: 0,
          classNames: 'No Active Classes',
          todayAttendance: '0.0%',
          attendanceContext: 'No Active Records',
          feeCollected: '₹0',
          feeContext: 'No Billing Records',
        },
        schedules: [],
        calendarEvents: [],
        notices: [],
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
          'Server-Timing': 'tenant;desc="No Active Institution"',
        },
      });
    }

    const cacheKey = `api_institution_data_${instId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // Fetch institution profile, schedules, calendar events, notices, and aggregated student telemetry concurrently.
    const dbStartedAt = Date.now();
    const [inst, schedulesResult, calendarEventsResult, noticesResult, stuStatsResult] = await Promise.all([
      query(
        `SELECT 
          i.id, i.name, i.slug, i.domain, i.location, i.city, i.state, 
          i.contact_email, i.contact_phone, i.status, i.plan_id, i.app_display_name,
          (SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = i.id) as student_count,
          (SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = i.id) as staff_count,
          i.max_student_capacity, i.max_staff_capacity, i.monthly_fee,
          i.per_student_fee, i.base_fee, i.payment_status, i.next_due_date, i.last_paid_at, i.last_paid_amount, i.billing_cycle
         FROM institutions i 
         WHERE i.id = $1
         LIMIT 1;`,
        [instId]
      ),
      query(
        `SELECT id, time_slot, title, subtitle, event_type,
                TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date
         FROM institutional_schedules
         WHERE institution_id = $1
         ORDER BY scheduled_date ASC NULLS LAST, created_at ASC\n         LIMIT 100;`,
        [instId]
      ),
      query(
        `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, created_at
         FROM public.institutional_calendar_events
         WHERE institution_id = $1
         ORDER BY event_date ASC, created_at ASC\n         LIMIT 100;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, title, content, target_audience, priority, category, author,
                is_pinned, COALESCE(is_banner, false) AS is_banner,
                banner_title, banner_subtitle, banner_tag_1, banner_tag_2, banner_tag_3,
                created_at
         FROM institutional_notices
         WHERE institution_id = $1
           AND COALESCE(status, 'active') <> 'archived'
         ORDER BY COALESCE(is_banner, false) DESC, COALESCE(is_pinned, false) DESC, created_at DESC\n         LIMIT 30;`,
        [instId]
      ),
      query(
        `SELECT 
          COUNT(DISTINCT CONCAT(class_grade, ' ', section))::int as classes_count,
          STRING_AGG(DISTINCT CONCAT(class_grade, ' ', section), ', ') as class_names,
          COALESCE(ROUND(AVG(attendance_percentage), 1), 0) as avg_attendance,
          COUNT(CASE WHEN fee_status = 'paid' THEN 1 END)::int as paid_count,
          COALESCE(SUM(fee_amount_paid), 0)::numeric as total_fees_paid
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1;`,
        [instId]
      ),
    ]);

    const dbDurationMs = Date.now() - dbStartedAt;
    const institution = inst[0] || null;
    const schedules: any[] = schedulesResult;
    const calendarEvents: any[] = calendarEventsResult;
    const notices: any[] = noticesResult;
    const stats = {
      studentCount: institution?.student_count ?? 0,
      staffCount: institution?.staff_count ?? 0,
      classesCount: 0,
      classNames: 'No Active Classes',
      todayAttendance: '0.0%',
      attendanceContext: 'No Active Records',
      feeCollected: '₹0',
      feeContext: 'No Billing Records',
    };

    if (stuStatsResult[0]) {
      const row = stuStatsResult[0];
      const studentCount = institution?.student_count ?? 0;
      stats.classesCount = row.classes_count || 0;
      stats.classNames = stats.classesCount > 0 ? `${stats.classesCount} Active` : 'No Active Classes';
      stats.todayAttendance = studentCount > 0 ? `${row.avg_attendance || '0.0'}%` : '0.0%';
      stats.attendanceContext = studentCount > 0 ? 'Active Roll Call' : 'No Students';
      stats.feeCollected = `₹${parseFloat(row.total_fees_paid?.toString() || '0').toLocaleString('en-IN')}`;
      stats.feeContext = studentCount > 0 ? 'Current Term' : 'No Collections';
    }

    const payload = {
      success: true,
      institution,
      stats,
      schedules,
      calendarEvents,
      notices,
    };

    setCached(cacheKey, payload, 30);

    const response = NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
        'Server-Timing': `db;dur=${dbDurationMs};desc="Institution dashboard database queries"`,
      },
    });

    if (instId) {
      response.cookies.set('alpha_active_institution_id', instId, {
        path: '/',
        maxAge: 30 * 24 * 60 * 60,
        sameSite: 'lax',
        httpOnly: false,
      });
    }

    return response;
  } catch (error: any) {
    console.error('[INSTITUTION DATA API ERROR]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || String(error) },
      { status: getHttpErrorStatus(error) }
    );
  }
}
