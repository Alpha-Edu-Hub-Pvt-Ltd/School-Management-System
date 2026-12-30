import { NextResponse } from 'next/server';
import { requireRootOwner } from '@/lib/auth/guards';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

type RangeParam = '30d' | '90d' | '6m';

function normalizeRange(raw: string | null): RangeParam {
  if (raw === '90d' || raw === '6m') return raw;
  return '30d';
}

export async function GET(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const range = normalizeRange(searchParams.get('range'));
    const cacheKey = `api_superadmin_analysis_${range}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 60, async () => {
      const intervalSql =
        range === '6m' ? "180 days" : range === '90d' ? "90 days" : "30 days";
      const bucketExpr =
        range === '6m'
          ? "TO_CHAR(date_trunc('month', dt), 'Mon YY')"
          : range === '90d'
            ? "TO_CHAR(date_trunc('week', dt), 'DD Mon')"
            : "TO_CHAR(date_trunc('day', dt), 'DD Mon')";
      const bucketOrderExpr =
        range === '6m'
          ? "date_trunc('month', dt)"
          : range === '90d'
            ? "date_trunc('week', dt)"
            : "date_trunc('day', dt)";

      const [
        institutions,
        roleBreakdownRows,
        feeSummaryRows,
        feeSeriesRows,
        activitySeriesRows,
        moduleCountsRows,
        ticketHealthRows,
        tenantAdoptionRows,
      ] = await Promise.all([
        query<{
          id: string;
          name: string;
          slug: string;
          status: string;
          student_count: number;
          staff_count: number;
          max_student_capacity: number;
          monthly_fee: string | number;
        }>(
          `SELECT id, name, slug, status, student_count, staff_count, max_student_capacity, monthly_fee
           FROM institutions
           ORDER BY created_at DESC;`
        ),

        query<{ bucket: string; count: string }>(
          `SELECT 'STUDENT' AS bucket, COUNT(*)::text AS count
           FROM institutional_students
           WHERE deleted_at IS NULL AND COALESCE(status, 'active') = 'active'
           UNION ALL
           SELECT UPPER(COALESCE(NULLIF(TRIM(portal_role), ''), 'TEACHER')) AS bucket, COUNT(*)::text AS count
           FROM institutional_staff
           WHERE COALESCE(status, 'active') = 'active'
           GROUP BY 1;`
        ).catch(fallbackOnOptionalError([])),

        query<{
          total_collected: string;
          receipts_count: string;
          online_collected: string;
          range_collected: string;
        }>(
          `SELECT
             COALESCE(SUM(amount_paid) FILTER (WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'), 0)::text AS total_collected,
             COUNT(*) FILTER (WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID')::text AS receipts_count,
             COALESCE(SUM(amount_paid) FILTER (WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID' AND UPPER(COALESCE(payment_mode, '')) IN ('RAZORPAY', 'UPI', 'ONLINE')), 0)::text AS online_collected,
             COALESCE(SUM(amount_paid) FILTER (WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID' AND created_at >= NOW() - INTERVAL '${intervalSql}'), 0)::text AS range_collected
           FROM institutional_fee_receipts;`
        ).catch(fallbackOnOptionalError([])),

        query<{ label: string; sort_key: string; fee_amount: string; receipts: string }>(
          `SELECT
             ${bucketExpr} AS label,
             ${bucketOrderExpr}::text AS sort_key,
             COALESCE(SUM(amount_paid), 0)::text AS fee_amount,
             COUNT(*)::text AS receipts
           FROM (
             SELECT created_at AS dt, amount_paid
             FROM institutional_fee_receipts
             WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'
               AND created_at >= NOW() - INTERVAL '${intervalSql}'
           ) src
           GROUP BY 1, 2
           ORDER BY 2 ASC;`
        ).catch(fallbackOnOptionalError([])),

        query<{ label: string; sort_key: string; actions: string }>(
          `SELECT
             ${bucketExpr} AS label,
             ${bucketOrderExpr}::text AS sort_key,
             COUNT(*)::text AS actions
           FROM (
             SELECT created_at AS dt FROM institutional_attendance_records WHERE created_at >= NOW() - INTERVAL '${intervalSql}'
             UNION ALL
             SELECT submitted_at AS dt FROM institutional_assignment_submissions WHERE submitted_at >= NOW() - INTERVAL '${intervalSql}'
             UNION ALL
             SELECT punched_at AS dt FROM institutional_punch_logs WHERE punched_at >= NOW() - INTERVAL '${intervalSql}'
             UNION ALL
             SELECT logged_at AS dt FROM institutional_bus_activity_logs WHERE logged_at >= NOW() - INTERVAL '${intervalSql}'
             UNION ALL
             SELECT created_at AS dt FROM institutional_lesson_logs WHERE created_at >= NOW() - INTERVAL '${intervalSql}'
           ) ev
           GROUP BY 1, 2
           ORDER BY 2 ASC;`
        ).catch(fallbackOnOptionalError([])),

        query<{ module_key: string; total_records: string; active_tenants: string }>(
          `SELECT 'Attendance' AS module_key, COUNT(*)::text AS total_records, COUNT(DISTINCT institution_id)::text AS active_tenants FROM institutional_attendance_records
           UNION ALL
           SELECT 'Fees', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_fee_receipts
           UNION ALL
           SELECT 'Exams', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_examinations
           UNION ALL
           SELECT 'Timetable', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_timetable_master
           UNION ALL
           SELECT 'Assignments', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_assignments
           UNION ALL
           SELECT 'RMS Tickets', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_tickets
           UNION ALL
           SELECT 'Transport', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_buses
           UNION ALL
           SELECT 'RFID / NFC', COUNT(*)::text, COUNT(DISTINCT institution_id)::text FROM institutional_punch_logs;`
        ).catch(fallbackOnOptionalError([])),

        query<{ total_tickets: string; resolved_tickets: string; open_tickets: string }>(
          `SELECT
             COUNT(*)::text AS total_tickets,
             COUNT(*) FILTER (WHERE UPPER(COALESCE(status, '')) IN ('RESOLVED', 'CLOSED'))::text AS resolved_tickets,
             COUNT(*) FILTER (WHERE UPPER(COALESCE(status, 'OPEN')) NOT IN ('RESOLVED', 'CLOSED'))::text AS open_tickets
           FROM institutional_tickets;`
        ).catch(fallbackOnOptionalError([])),

        query<{
          id: string;
          fee_collected: string;
          attendance_count: string;
          assignments_count: string;
          exams_count: string;
          open_tickets: string;
          bus_count: string;
        }>(
          `WITH fee_agg AS (
             SELECT institution_id, COALESCE(SUM(amount_paid), 0) AS fee_collected
             FROM institutional_fee_receipts
             WHERE UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'
             GROUP BY institution_id
           ),
           att_agg AS (
             SELECT institution_id, COUNT(*) AS attendance_count
             FROM institutional_attendance_records
             GROUP BY institution_id
           ),
           asg_agg AS (
             SELECT institution_id, COUNT(*) AS assignments_count
             FROM institutional_assignments
             GROUP BY institution_id
           ),
           exam_agg AS (
             SELECT institution_id, COUNT(*) AS exams_count
             FROM institutional_examinations
             GROUP BY institution_id
           ),
           tkt_agg AS (
             SELECT institution_id, COUNT(*) AS open_tickets
             FROM institutional_tickets
             WHERE UPPER(COALESCE(status, 'OPEN')) NOT IN ('RESOLVED', 'CLOSED')
             GROUP BY institution_id
           ),
           bus_agg AS (
             SELECT institution_id, COUNT(*) AS bus_count
             FROM institutional_buses
             WHERE is_active = true
             GROUP BY institution_id
           )
           SELECT
             i.id,
             COALESCE(fa.fee_collected, 0)::text AS fee_collected,
             COALESCE(aa.attendance_count, 0)::text AS attendance_count,
             COALESCE(ga.assignments_count, 0)::text AS assignments_count,
             COALESCE(ea.exams_count, 0)::text AS exams_count,
             COALESCE(ta.open_tickets, 0)::text AS open_tickets,
             COALESCE(ba.bus_count, 0)::text AS bus_count
           FROM institutions i
           LEFT JOIN fee_agg fa ON fa.institution_id = i.id
           LEFT JOIN att_agg aa ON aa.institution_id = i.id
           LEFT JOIN asg_agg ga ON ga.institution_id = i.id
           LEFT JOIN exam_agg ea ON ea.institution_id = i.id
           LEFT JOIN tkt_agg ta ON ta.institution_id = i.id
           LEFT JOIN bus_agg ba ON ba.institution_id = i.id;`
        ).catch(fallbackOnOptionalError([])),
      ]);

      // Aggregate role distribution
      let students = 0;
      let teachers = 0;
      let deptStaff = 0;
      let drivers = 0;
      for (const row of roleBreakdownRows) {
        const count = Number(row.count || 0);
        if (row.bucket === 'STUDENT') students += count;
        else if (row.bucket === 'TEACHER' || row.bucket === 'FACULTY') teachers += count;
        else if (row.bucket === 'DRIVER' || row.bucket === 'CONDUCTOR') drivers += count;
        else deptStaff += count;
      }
      const totalUsers = students + teachers + deptStaff + drivers;

      // Merge time-series into unified chart points
      const seriesMap = new Map<
        string,
        { label: string; sortKey: string; feeAmount: number; operationalActions: number }
      >();
      for (const r of feeSeriesRows) {
        seriesMap.set(r.sort_key, {
          label: r.label,
          sortKey: r.sort_key,
          feeAmount: Number(r.fee_amount || 0),
          operationalActions: 0,
        });
      }
      for (const r of activitySeriesRows) {
        const existing = seriesMap.get(r.sort_key);
        if (existing) {
          existing.operationalActions = Number(r.actions || 0);
        } else {
          seriesMap.set(r.sort_key, {
            label: r.label,
            sortKey: r.sort_key,
            feeAmount: 0,
            operationalActions: Number(r.actions || 0),
          });
        }
      }
      const trendSeries = Array.from(seriesMap.values()).sort((a, b) =>
        a.sortKey.localeCompare(b.sortKey)
      );

      // Build tenant adoption scorecards
      const adoptionById = new Map<string, any>();
      for (const r of tenantAdoptionRows) adoptionById.set(r.id, r);

      const tenantScorecards = institutions.map((inst) => {
        const ad = adoptionById.get(inst.id) || {};
        const feeCollected = Number(ad.fee_collected || 0);
        const attendanceCount = Number(ad.attendance_count || 0);
        const assignmentsCount = Number(ad.assignments_count || 0);
        const examsCount = Number(ad.exams_count || 0);
        const openTickets = Number(ad.open_tickets || 0);
        const busCount = Number(ad.bus_count || 0);
        const studentCount = Number(inst.student_count || 0);
        const capacity = Number(inst.max_student_capacity || 0);
        const seatPct = capacity > 0 ? Math.min(100, Math.round((studentCount / capacity) * 100)) : 0;

        // Weighted operational health score (0-100)
        let score = 0;
        if (inst.status === 'active') score += 20;
        if (studentCount > 0) score += 15;
        if (attendanceCount > 0) score += 20;
        if (feeCollected > 0) score += 20;
        if (assignmentsCount > 0 || examsCount > 0) score += 15;
        if (busCount > 0) score += 10;

        return {
          id: inst.id,
          name: inst.name,
          slug: inst.slug,
          status: inst.status,
          studentCount,
          staffCount: Number(inst.staff_count || 0),
          seatPct,
          feeCollected,
          attendanceCount,
          assignmentsCount,
          examsCount,
          openTickets,
          busCount,
          healthScore: Math.min(100, score),
        };
      });

      const feeSummary = feeSummaryRows[0] || {
        total_collected: '0',
        receipts_count: '0',
        online_collected: '0',
        range_collected: '0',
      };
      const totalCollected = Number(feeSummary.total_collected || 0);
      const onlineCollected = Number(feeSummary.online_collected || 0);
      const onlineSharePct =
        totalCollected > 0 ? Math.round((onlineCollected / totalCollected) * 100) : 0;

      const ticketRow = ticketHealthRows[0] || {
        total_tickets: '0',
        resolved_tickets: '0',
        open_tickets: '0',
      };
      const totalTickets = Number(ticketRow.total_tickets || 0);
      const resolvedTickets = Number(ticketRow.resolved_tickets || 0);
      const openTickets = Number(ticketRow.open_tickets || 0);
      const slaResolutionPct =
        totalTickets > 0 ? Math.round((resolvedTickets / totalTickets) * 100) : 100;

      const totalOperationalActions = activitySeriesRows.reduce(
        (sum, r) => sum + Number(r.actions || 0),
        0
      );

      const avgTenantHealth =
        tenantScorecards.length > 0
          ? Math.round(
              tenantScorecards.reduce((s, t) => s + t.healthScore, 0) /
                tenantScorecards.length
            )
          : 0;

      return {
        range,
        kpis: {
          feeVolumeTotal: totalCollected,
          feeVolumeRange: Number(feeSummary.range_collected || 0),
          receiptsCount: Number(feeSummary.receipts_count || 0),
          onlineSharePct,
          operationalActionsRange: totalOperationalActions,
          totalTickets,
          openTickets,
          slaResolutionPct,
          platformHealthScore: avgTenantHealth,
        },
        roleDistribution: [
          { key: 'students', label: 'Students', count: students, color: '#185adb' },
          { key: 'teachers', label: 'Teachers', count: teachers, color: '#059669' },
          { key: 'department', label: 'Dept Staff', count: deptStaff, color: '#7c3aed' },
          { key: 'drivers', label: 'Drivers', count: drivers, color: '#d97706' },
        ],
        totalUsers,
        moduleAdoption: moduleCountsRows.map((m) => ({
          module: m.module_key,
          records: Number(m.total_records || 0),
          tenants: Number(m.active_tenants || 0),
        })),
        trendSeries,
        tenantScorecards,
      };
    });

    return NextResponse.json(
      { success: true, ...payload },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to compute platform analysis.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
