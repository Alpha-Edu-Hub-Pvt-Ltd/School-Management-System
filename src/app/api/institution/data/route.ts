import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { publicInstitutionMetadata } from '@/lib/security/institution-response';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
      allowAdmissions: true,
      allowExamController: true,
      allowOperations: true,
    });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const cacheKey = `api_institution_data_${instId}`;
    const dbStartedAt = Date.now();
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
      const [inst, schedulesResult, calendarEventsResult, noticesResult, stuStatsResult, classStatsResult] = await Promise.all([
      query(
        `SELECT 
          i.id, i.name, i.slug, i.domain, i.location, i.city, i.state, 
          i.contact_email, i.contact_phone, i.status, i.plan_id, i.app_display_name,
          i.primary_color, i.teacher_primary_color, i.logo_url, i.tagline, i.features, i.current_academic_year,
          i.notes,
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
      ),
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
          ROUND(AVG(attendance_percentage), 1) as avg_attendance,
          COUNT(CASE WHEN fee_status = 'paid' THEN 1 END)::int as paid_count,
          SUM(fee_amount_paid)::numeric as total_fees_paid
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1;`,
        [instId]
      ),
      query(
        `SELECT
          COUNT(*)::int as classes_count,
          STRING_AGG(
            NULLIF(
              TRIM(COALESCE(NULLIF(TRIM(class_label), ''), CONCAT_WS(' ', NULLIF(TRIM(class_grade), ''), NULLIF(TRIM(section), '')))),
              ''
            ),
            ', '
            ORDER BY class_grade ASC, section ASC
          ) as class_names
         FROM institutional_classes
         WHERE institution_id = $1 AND COALESCE(is_active, true) = true;`,
        [instId]
      ),
    ]);

    const institutionRow = inst[0] ?? null;
    if (!institutionRow) {
      return null;
    }
    const { notes: institutionNotes, ...institutionBase } = institutionRow;
    const institution = { ...institutionBase, metadata: publicInstitutionMetadata(institutionNotes) };
    const schedules: any[] = schedulesResult;
    const calendarEvents: any[] = calendarEventsResult;
    const notices: any[] = noticesResult;
    const stats: {
      studentCount: number;
      staffCount: number;
      classesCount: number | null;
      classNames: string | null;
      todayAttendance: string | null;
      attendanceContext: string | null;
      feeCollected: string | null;
      feeContext: string | null;
    } = {
      studentCount: institution.student_count,
      staffCount: institution.staff_count,
      classesCount: null,
      classNames: null,
      todayAttendance: null,
      attendanceContext: null,
      feeCollected: null,
      feeContext: null,
    };

    stats.classesCount = classStatsResult[0]?.classes_count ?? 0;
    stats.classNames = classStatsResult[0]?.class_names ?? null;

    if (stuStatsResult[0]) {
      const row = stuStatsResult[0];
      stats.todayAttendance = row.avg_attendance == null ? null : `${row.avg_attendance}%`;
      stats.attendanceContext = row.avg_attendance == null ? null : 'Recorded attendance';
      stats.feeCollected = row.total_fees_paid == null ? null : `₹${Number(row.total_fees_paid).toLocaleString('en-IN')}`;
      stats.feeContext = row.total_fees_paid == null ? null : 'Recorded payments';
    }

      return {
        success: true,
        institution,
        stats,
        schedules,
        calendarEvents,
        notices,
      };
    });

    const dbDurationMs = Date.now() - dbStartedAt;
    if (!payload) {
      return NextResponse.json({ success: false, error: 'Institution record not found.' }, { status: 404 });
    }

    const isRestrictedNonFinance =
      auth.actor.role === 'admissions' || auth.actor.role === 'exam_controller';
    const scopedPayload = isRestrictedNonFinance
      ? {
          ...payload,
          institution: {
            ...payload.institution,
            monthly_fee: null,
            per_student_fee: null,
            base_fee: null,
            payment_status: null,
            next_due_date: null,
            last_paid_at: null,
            last_paid_amount: null,
          },
          stats: {
            ...payload.stats,
            feeCollected: null,
            feeContext: null,
          },
        }
      : payload;

    const response = NextResponse.json(scopedPayload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
        'Server-Timing': hit
          ? 'cache;desc="Distributed Redis / L1 Cache Hit"'
          : `db;dur=${dbDurationMs};desc="Institution dashboard database queries"`,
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
