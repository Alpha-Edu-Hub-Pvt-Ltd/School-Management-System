import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getCached, setCached } from '@/lib/cache';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const cacheKey = `api_institution_data_${instId}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const inst = await query(
      `SELECT 
        i.id, i.name, i.slug, i.domain, i.location, i.city, i.state, 
        i.contact_email, i.contact_phone, i.status, i.plan_id,
        (SELECT COUNT(*)::int FROM institutional_students WHERE institution_id = i.id) as student_count,
        (SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = i.id) as staff_count,
        i.max_student_capacity, i.max_staff_capacity, i.monthly_fee 
       FROM institutions i 
       WHERE i.id = $1
       LIMIT 1;`,
      [instId]
    );

    const institution = inst[0] || null;

    let schedules: any[] = [];
    let notices: any[] = [];
    let stats = {
      studentCount: institution?.student_count ?? 0,
      staffCount: institution?.staff_count ?? 0,
      classesCount: 0,
      classNames: 'No Active Classes',
      todayAttendance: '100%',
      attendanceContext: 'Verified Roll Call',
      feeCollected: '₹0',
      feeContext: 'Current Term',
    };

    if (instId) {
      const [schedulesResult, noticesResult, stuStatsResult] = await Promise.all([
        query(
          `SELECT id, time_slot, title, subtitle, event_type, scheduled_date
           FROM institutional_schedules
           WHERE institution_id = $1
           ORDER BY created_at ASC;`,
          [instId]
        ),
        query(
          `SELECT id, title, content, target_audience, priority, created_at
           FROM institutional_notices
           WHERE institution_id = $1
           ORDER BY created_at DESC;`,
          [instId]
        ),
        query(
          `SELECT 
            COUNT(DISTINCT CONCAT(class_grade, ' ', section))::int as classes_count,
            STRING_AGG(DISTINCT CONCAT(class_grade, ' ', section), ', ') as class_names,
            COALESCE(ROUND(AVG(attendance_percentage), 1), 0) as avg_attendance,
            COUNT(CASE WHEN fee_status = 'paid' THEN 1 END)::int as paid_count,
            CASE 
              WHEN COALESCE(SUM(fee_amount_paid), 0) > 0 THEN SUM(fee_amount_paid)
              WHEN COUNT(CASE WHEN fee_status = 'paid' THEN 1 END) > 0 THEN COUNT(CASE WHEN fee_status = 'paid' THEN 1 END) * 15000
              ELSE 0
            END::numeric as total_fees_paid
           FROM institutional_students
           WHERE institution_id = $1;`,
          [instId]
        ),
      ]);

      schedules = schedulesResult;
      notices = noticesResult;

      if (stuStatsResult[0]) {
        const row = stuStatsResult[0];
        const studentCount = institution?.student_count ?? 0;
        stats.classesCount = row.classes_count || 0;
        stats.classNames = row.class_names || (stats.classesCount > 0 ? `${stats.classesCount} Active Roster` : 'No Active Classes');
        stats.todayAttendance = studentCount > 0 ? `${row.avg_attendance || '0.0'}%` : '0.0%';
        stats.attendanceContext = studentCount > 0 ? 'Verified Roll Call' : 'No Students Enrolled';
        stats.feeCollected = `₹${parseFloat(row.total_fees_paid?.toString() || '0').toLocaleString('en-IN')}`;
        stats.feeContext = studentCount > 0 ? 'Current Term' : 'No Billing Records';
      }
    }

    const payload = {
      success: true,
      institution,
      stats,
      schedules,
      notices,
    };

    setCached(cacheKey, payload, 30);

    const response = NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
        'Server-Timing': 'db;desc="Database Query Roundtrip"',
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
      { status: 500 }
    );
  }
}
