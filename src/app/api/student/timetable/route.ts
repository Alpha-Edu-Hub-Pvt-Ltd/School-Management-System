import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

type Slot = {
  period: number;
  time: string;
  subject: string;
  teacher: string;
  room: string;
  isBreak: boolean;
};

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    if (actor.role !== 'student' || !actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_student_timetable_${actor.tenantId}_${actor.userId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 60, async () => {
      const [placement] = await query<{
        class_id: string | null;
        grade: string;
        section: string;
        academic_year: string | null;
      }>(`
        SELECT COALESCE(e.class_id, s.class_id) AS class_id,
               COALESCE(c.class_grade, s.class_grade) AS grade,
               COALESCE(c.section, s.section) AS section,
               COALESCE(e.academic_year, i.current_academic_year, s.academic_year) AS academic_year
        FROM institutional_students s
        JOIN institutions i ON i.id = s.institution_id
        LEFT JOIN LATERAL (
          SELECT class_id, academic_year
          FROM institutional_class_enrollments
          WHERE student_id = s.id AND institution_id = s.institution_id AND status = 'ACTIVE'
          ORDER BY (academic_year = i.current_academic_year) DESC NULLS LAST,
                   updated_at DESC NULLS LAST, id
          LIMIT 1
        ) e ON true
        LEFT JOIN institutional_classes c
          ON c.id = COALESCE(e.class_id, s.class_id) AND c.institution_id = s.institution_id
        WHERE s.id = $1 AND s.institution_id = $2 AND s.deleted_at IS NULL;
      `, [actor.userId, actor.tenantId]);

      if (!placement) {
        return { notFound: true as const };
      }

      const schedule: Record<string, Record<string, Slot[]>> = Object.create(null);
      let periodsCount = 0;
      if (placement.class_id || (placement.grade && placement.section)) {
        const rows = await query<{
          class_name: string | null;
          day_of_week: string;
          period_number: number;
          time_slot: string | null;
          start_time: string | null;
          end_time: string | null;
          subject: string | null;
          teacher_name: string | null;
          room_number: string | null;
          is_break: boolean | null;
        }>(`
          SELECT class_name, day_of_week, period_number, time_slot, start_time, end_time,
                 subject, teacher_name, room_number, is_break
          FROM institutional_timetable_master
          WHERE institution_id = $1 AND status = 'published'
            AND ($5::text IS NULL OR academic_year = $5)
            AND (class_id = $2::uuid OR (
              ($2::uuid IS NULL OR class_id IS NULL)
              AND LOWER(TRIM(grade)) = LOWER(TRIM($3))
              AND UPPER(TRIM(section)) = UPPER(TRIM($4))
            ))
          ORDER BY day_of_week, period_number;
        `, [actor.tenantId, placement.class_id, placement.grade, placement.section, placement.academic_year]);

        for (const row of rows) {
          const className = row.class_name || `${placement.grade} - Section ${placement.section}`;
          const days = schedule[className] ??= Object.create(null);
          const slots = days[row.day_of_week] ??= [];
          slots.push({
            period: row.period_number,
            time: row.time_slot || [row.start_time, row.end_time].filter(Boolean).join(' - '),
            subject: row.subject || (row.is_break ? 'Break' : ''),
            teacher: row.teacher_name || '',
            room: row.room_number || '',
            isBreak: Boolean(row.is_break),
          });
          periodsCount = Math.max(periodsCount, row.period_number);
        }
      }

      return {
        notFound: false as const,
        body: {
          success: true,
          academicYear: placement.academic_year || '',
          status: 'published',
          periodsCount,
          schedule,
        },
      };
    });

    if (payload.notFound) {
      return NextResponse.json({ success: false, error: 'Student record not found' }, { status: 404 });
    }

    return NextResponse.json(payload.body, { headers: { 'Cache-Control': 'private, no-store', 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Unable to load your timetable' }, { status: getHttpErrorStatus(error) });
  }
}
