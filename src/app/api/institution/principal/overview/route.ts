import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'principal_dashboard',
    permission: 'principal_dashboard:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  const instId = auth.tenantId;
  try {
    const { data, hit } = await withCachedQuery(`api_principal_overview_${instId}`, 60, async () => {
      const [studentStats, staffStats, pendingApprovals, admissionStats, feeSummary] = await Promise.all([
        query<{ total: number; avg_attendance: number | null; paid: number; pending: number }>(
          `SELECT COUNT(*)::int AS total,
                  ROUND(AVG(attendance_percentage)::numeric, 1) AS avg_attendance,
                  COUNT(*) FILTER (WHERE fee_status = 'paid')::int AS paid,
                  COUNT(*) FILTER (WHERE fee_status <> 'paid')::int AS pending
           FROM institutional_students
           WHERE institution_id = $1::uuid AND deleted_at IS NULL;`,
          [instId]
        ),
        query<{ total: number; active: number }>(
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE LOWER(COALESCE(status, 'active')) = 'active')::int AS active
           FROM institutional_staff
           WHERE institution_id = $1::uuid;`,
          [instId]
        ),
        query<{ pending_count: number }>(
          `SELECT COUNT(*)::int AS pending_count
           FROM approval_requests
           WHERE institution_id = $1::uuid AND status = 'pending';`,
          [instId]
        ).catch(fallbackOnOptionalError([{ pending_count: 0 }])),
        query<{ total_apps: number; enrolled: number }>(
          `SELECT COUNT(*)::int AS total_apps,
                  COUNT(*) FILTER (WHERE stage = 'enrolled')::int AS enrolled
           FROM admission_applications
           WHERE institution_id = $1::uuid AND deleted_at IS NULL;`,
          [instId]
        ).catch(fallbackOnOptionalError([{ total_apps: 0, enrolled: 0 }])),
        query<{ total_due: number; total_paid: number }>(
          `SELECT COALESCE(SUM(fee_amount_due), 0)::numeric AS total_due,
                  COALESCE(SUM(fee_amount_paid), 0)::numeric AS total_paid
           FROM institutional_students
           WHERE institution_id = $1::uuid AND deleted_at IS NULL;`,
          [instId]
        ),
      ]);

      const st = studentStats[0] || { total: 0, avg_attendance: 0, paid: 0, pending: 0 };
      const sf = staffStats[0] || { total: 0, active: 0 };
      const fs = feeSummary[0] || { total_due: 0, total_paid: 0 };
      const adm = admissionStats[0] || { total_apps: 0, enrolled: 0 };
      const pending = pendingApprovals[0]?.pending_count || 0;

      const totalDue = Number(fs.total_due || 0);
      const totalPaid = Number(fs.total_paid || 0);
      const collectionPct = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

      // Grounded deterministic summary insights (zero hallucinated numbers)
      const insights: string[] = [];
      if (Number(st.avg_attendance || 0) < 85 && st.total > 0) {
        insights.push(`Average attendance is ${st.avg_attendance}%, below the 85% target — review class-level absence trends.`);
      } else if (st.total > 0) {
        insights.push(`Attendance health is strong at ${st.avg_attendance}% across ${st.total} active students.`);
      }
      if (pending > 0) {
        insights.push(`${pending} pending maker-checker approval request(s) require executive review.`);
      }
      if (totalDue > 0 && collectionPct < 75) {
        insights.push(`Fee collection rate is ${collectionPct}% (₹${totalPaid.toLocaleString('en-IN')} / ₹${totalDue.toLocaleString('en-IN')}).`);
      }

      return {
        students: { total: st.total, avgAttendance: Number(st.avg_attendance || 0), paid: st.paid, pending: st.pending },
        staff: { total: sf.total, active: sf.active },
        finance: { totalDue, totalPaid, collectionPct },
        admissions: { totalApplications: adm.total_apps, enrolled: adm.enrolled },
        approvals: { pendingCount: pending },
        insights,
        generatedAt: new Date().toISOString(),
      };
    });

    return NextResponse.json(
      { success: true, overview: data },
      { headers: { 'Cache-Control': 'private, no-store', 'X-Cache': hit ? 'HIT' : 'MISS' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load principal overview' }, { status: getHttpErrorStatus(error) });
  }
}
