import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { fallbackOnOptionalError, getHttpErrorStatus, query } from '@/lib/db';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

/**
 * GET /api/mobile/exam-reports
 * Consolidated, Redis-cached exam report & schedule payload for mobile clients.
 * Replaces 6+N direct PostgREST queries with 1 cached API call.
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId || !['student', 'faculty'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const requestedStudentId = searchParams.get('student_id')?.trim();
    const studentId =
      actor.role === 'student' ? actor.userId : requestedStudentId || actor.userId;
    const classGradeParam = (searchParams.get('class_grade') || '').trim();
    const sectionParam = (searchParams.get('section') || '').trim();
    const forceRefresh = searchParams.get('refresh') === '1';

    const instId = actor.tenantId;
    const instCacheKey = `api_mobile_exam_inst_${instId}`;
    const studentCacheKey = `api_mobile_exam_reports_${instId}_${studentId}_${classGradeParam}_${sectionParam}`;

    if (forceRefresh) {
      await Promise.all([
        invalidateCacheAsync(instCacheKey),
        invalidateCacheAsync(studentCacheKey),
      ]);
    }

    // Run Layer 1 (shared institution metadata) & Layer 2 (student-scoped data) in parallel
    const [
      { data: instData, hit: instHit },
      { data: studentData, hit: studentHit },
    ] = await Promise.all([
      withCachedQuery(instCacheKey, 60, async () => {
        const [exams, gradingScales] = await Promise.all([
          query<Record<string, unknown>>(
            `SELECT *
             FROM public.institutional_examinations
             WHERE institution_id = $1::uuid
             ORDER BY start_date DESC NULLS LAST, created_at DESC
             LIMIT 50;`,
            [instId]
          ),
          query<Record<string, unknown>>(
            `SELECT id, institution_id, scale_name, bands, is_default
             FROM public.institutional_grading_scales
             WHERE institution_id = $1::uuid
             ORDER BY is_default DESC, created_at ASC;`,
            [instId]
          ).catch(fallbackOnOptionalError([])),
        ]);
        return { exams, gradingScales };
      }),
      withCachedQuery(studentCacheKey, 30, async () => {
        const [studentRows, studentMarks, draftMarkRows] = await Promise.all([
          query<{
            student_code: string | null;
            class_grade: string | null;
            section: string | null;
          }>(
            `SELECT student_code, class_grade, section
             FROM public.institutional_students
             WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL
             LIMIT 1;`,
            [studentId, instId]
          ),
          query<Record<string, unknown>>(
            `SELECT *
             FROM public.institutional_exam_marks
             WHERE institution_id = $1::uuid
               AND student_id = $2::uuid
               AND status = 'published'
             ORDER BY updated_at DESC;`,
            [instId, studentId]
          ),
          query<{ exam_id: string }>(
            `SELECT DISTINCT exam_id
             FROM public.institutional_exam_marks
             WHERE institution_id = $1::uuid
               AND student_id = $2::uuid
               AND status = 'draft';`,
            [instId, studentId]
          ).catch(fallbackOnOptionalError([])),
        ]);

        const effectiveGrade = classGradeParam || studentRows[0]?.class_grade || '';
        const effectiveSection = sectionParam || studentRows[0]?.section || '';
        const studentCode = studentRows[0]?.student_code || '';

        const examIdsWithMarks = Array.from(
          new Set(
            studentMarks
              .map((m) => String(m.exam_id || ''))
              .filter(Boolean)
          )
        );

        const [classPapers, attendanceRows, classRankRows] = await Promise.all([
          effectiveGrade
            ? query<Record<string, unknown>>(
                `SELECT *
                 FROM public.institutional_exam_papers
                 WHERE institution_id = $1::uuid
                   AND LOWER(TRIM(class_grade)) = LOWER(TRIM($2))
                   AND (
                     $3 = ''
                     OR LOWER(TRIM(COALESCE(section, ''))) IN (LOWER(TRIM($3)), 'all', '')
                   )
                 ORDER BY exam_date ASC NULLS LAST, start_time ASC NULLS LAST;`,
                [instId, effectiveGrade, effectiveSection]
              )
            : Promise.resolve([]),
          studentCode
            ? query<{ status: string | null }>(
                `SELECT status
                 FROM public.institutional_attendance_records
                 WHERE institution_id = $1::uuid AND student_code = $2;`,
                [instId, studentCode]
              ).catch(fallbackOnOptionalError([]))
            : Promise.resolve([]),
          examIdsWithMarks.length > 0 && effectiveGrade
            ? query<{
                exam_id: string;
                student_id: string;
                obtained: string | number;
                max_marks: string | number;
              }>(
                `SELECT
                   exam_id,
                   student_id,
                   SUM(CASE WHEN COALESCE(is_absent, false) THEN 0 ELSE COALESCE(marks_obtained, 0) END) AS obtained,
                   SUM(COALESCE(max_marks, 0)) AS max_marks
                 FROM public.institutional_exam_marks
                 WHERE institution_id = $1::uuid
                   AND exam_id = ANY($2::uuid[])
                   AND LOWER(TRIM(class_grade)) = LOWER(TRIM($3))
                   AND ($4 = '' OR LOWER(TRIM(COALESCE(section, ''))) = LOWER(TRIM($4)))
                   AND status = 'published'
                 GROUP BY exam_id, student_id;`,
                [instId, examIdsWithMarks, effectiveGrade, effectiveSection]
              ).catch(fallbackOnOptionalError([]))
            : Promise.resolve([]),
        ]);

        const workingRows = attendanceRows.filter((a) => {
          const s = (a.status || '').toUpperCase();
          return s === 'PRESENT' || s === 'ABSENT' || s === 'LEAVE';
        });
        const presentDays = workingRows.filter(
          (a) => (a.status || '').toUpperCase() === 'PRESENT'
        ).length;
        const attendancePercent =
          workingRows.length > 0
            ? Math.round((presentDays / workingRows.length) * 1000) / 10
            : null;

        // Compute per-exam class rank cleanly in memory from aggregated SQL totals
        const totalsByExam = new Map<string, Array<{ sid: string; pct: number }>>();
        for (const row of classRankRows) {
          const max = Number(row.max_marks ?? 0);
          const obtained = Number(row.obtained ?? 0);
          const pct = max > 0 ? (obtained / max) * 100 : 0;
          const list = totalsByExam.get(row.exam_id) ?? [];
          list.push({ sid: String(row.student_id), pct });
          totalsByExam.set(row.exam_id, list);
        }

        const classRanks: Record<string, { rank: number | null; totalStudents: number }> = {};
        for (const [examId, list] of Array.from(totalsByExam.entries())) {
          list.sort((a, b) => b.pct - a.pct);
          const idx = list.findIndex((entry) => entry.sid === studentId);
          classRanks[examId] = {
            rank: idx >= 0 ? idx + 1 : null,
            totalStudents: list.length,
          };
        }

        return {
          studentMarks,
          draftExamIds: draftMarkRows.map((d) => d.exam_id),
          classPapers,
          attendancePercent,
          classRanks,
        };
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          exams: instData.exams,
          grading_scales: instData.gradingScales,
          student_marks: studentData.studentMarks,
          draft_exam_ids: studentData.draftExamIds,
          class_papers: studentData.classPapers,
          attendance_percent: studentData.attendancePercent,
          class_ranks: studentData.classRanks,
        },
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': instHit && studentHit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load exam reports' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
