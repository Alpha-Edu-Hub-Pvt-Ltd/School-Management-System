import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    if (actor.role !== 'student' || !actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_student_attendance_${actor.tenantId}_${actor.userId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
      const records = await query<{ status: string }>(`
        SELECT a.id, a.institution_id, a.student_id, a.student_code, a.date::text,
               a.status, to_jsonb(a)->>'session' AS session, a.remarks
        FROM institutional_attendance_records a
        JOIN institutional_students s ON s.id = $1 AND s.institution_id = $2 AND s.deleted_at IS NULL
        WHERE a.institution_id = s.institution_id
          AND (a.student_id = s.id OR (a.student_id IS NULL AND a.student_code = s.student_code))
        ORDER BY a.date DESC, a.id
        LIMIT 365;
      `, [actor.userId, actor.tenantId]);
      const attendedDays = records.filter(({ status }) => status === 'PRESENT').length;
      const absentDays = records.filter(({ status }) => status === 'ABSENT').length;
      const leaveDays = records.filter(({ status }) => status === 'LEAVE').length;
      const totalWorkingDays = attendedDays + absentDays + leaveDays;
      return {
        totalWorkingDays,
        attendedDays,
        absentDays,
        leaveDays,
        attendancePercentage: totalWorkingDays ? Math.round(attendedDays / totalWorkingDays * 1000) / 10 : 0,
        records,
      };
    });
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'private, no-store', 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Unable to load your attendance' }, { status: getHttpErrorStatus(error) });
  }
}
