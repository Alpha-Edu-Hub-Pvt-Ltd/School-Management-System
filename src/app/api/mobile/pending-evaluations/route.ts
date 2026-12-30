import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

/**
 * GET /api/mobile/pending-evaluations
 * Returns ungraded SUBMITTED assignment submissions for the authenticated faculty member
 * in a single JOIN query (replaces 2 sequential PostgREST calls + large `in.(...)` URLs).
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId || actor.role !== 'faculty') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const cacheKey = `api_mobile_pending_eval_${actor.tenantId}_${actor.userId}`;
    const { data: items, hit } = await withCachedQuery(cacheKey, 20, async () =>
      query<{
        submission_id: string;
        assignment_id: string;
        assignment_title: string;
        subject: string;
        class_target: string;
        student_name: string;
        student_code: string;
        submitted_at: string;
        max_marks: number;
      }>(
        `SELECT
           s.id AS submission_id,
           s.assignment_id,
           COALESCE(a.title, 'Assignment') AS assignment_title,
           COALESCE(a.subject, 'General') AS subject,
           COALESCE(a.class_target, '') AS class_target,
           COALESCE(s.student_name, '') AS student_name,
           COALESCE(s.student_code, '') AS student_code,
           COALESCE(s.submitted_at::text, '') AS submitted_at,
           COALESCE(s.max_marks, a.max_marks, 100)::int AS max_marks
         FROM public.institutional_assignment_submissions s
         INNER JOIN public.institutional_assignments a
           ON a.id = s.assignment_id
          AND a.institution_id = s.institution_id
         WHERE s.institution_id = $1::uuid
           AND a.teacher_id = $2::uuid
           AND s.status = 'SUBMITTED'
         ORDER BY s.submitted_at ASC NULLS LAST
         LIMIT 200;`,
        [actor.tenantId, actor.userId]
      )
    );

    return NextResponse.json(
      { success: true, items },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': hit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load pending evaluations' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
