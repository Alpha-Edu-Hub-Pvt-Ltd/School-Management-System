import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { logInstitutionAudit } from '@/lib/audit';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowExamController: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    const body = await request.json();

    const {
      exam_id,
      action = 'publish', // 'approve' | 'publish' | 'publish_and_lock' | 'rollback'
      lock_marks = true,
      class_grade = null,
      section = null,
      actor_name = 'Institutional Admin',
      reason = '',
    } = body;

    if (!exam_id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    if (action === 'approve') {
      await query(
        `
        UPDATE institutional_examinations
        SET status = 'Evaluating', updated_at = NOW()
        WHERE id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        UPDATE institutional_exam_marks
        SET status = 'approved', updated_at = NOW()
        WHERE exam_id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        INSERT INTO institutional_result_audits (
          institution_id, exam_id, action, actor_name, actor_role, details
        )
        VALUES ($1, $2, 'RESULTS_APPROVED', $3, 'Institutional Admin', 'Academic results approved for publication queue');
        `,
        [instId, exam_id, actor_name]
      );
      invalidateCache('api_institution_exams_');
      invalidateCache('api_institution_results_');
      invalidateCache('api_institution_analytics_');
      invalidateCache('api_teacher_');
      return NextResponse.json({ success: true, message: 'Academic results approved and ready to publish.' });
    }

    if (action === 'publish' || action === 'publish_and_lock') {
      const shouldLock = lock_marks !== false;
      const updatedExam = await query(
        `
        UPDATE institutional_examinations
        SET status = 'Published',
            published_at = COALESCE(published_at, NOW()),
            is_locked = $3,
            updated_at = NOW()
        WHERE id = $1 AND institution_id = $2
        RETURNING title, status, published_at, is_locked;
        `,
        [exam_id, instId, shouldLock]
      );

      if (updatedExam.length === 0) {
        return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
      }

      const markFilters: string[] = ['exam_id = $1', 'institution_id = $2'];
      const markParams: any[] = [exam_id, instId];
      if (class_grade && class_grade !== 'All') {
        markParams.push(class_grade);
        markFilters.push(`class_grade = $${markParams.length}`);
      }
      if (section && section !== 'All') {
        markParams.push(section);
        markFilters.push(`section = $${markParams.length}`);
      }

      const updatedMarks = await query(
        `
        UPDATE institutional_exam_marks
        SET status = 'published', updated_at = NOW()
        WHERE ${markFilters.join(' AND ')}
        RETURNING id;
        `,
        markParams
      );

      await query(
        `
        UPDATE institutional_exam_papers
        SET status = 'Published', updated_at = NOW()
        WHERE exam_id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      ).catch(() => {});

      await query(
        `
        INSERT INTO institutional_result_audits (
          institution_id, exam_id, action, actor_name, actor_role, details
        )
        VALUES ($1, $2, 'RESULTS_PUBLISHED', $3, 'Institutional Admin', $4);
        `,
        [
          instId,
          exam_id,
          actor_name,
          `Published ${updatedMarks.length} marks record(s) to student & parent portals (locked=${shouldLock})`,
        ]
      );

      await logInstitutionAudit({
        institutionId: instId,
        actorName: actor_name,
        action: shouldLock ? 'EXAM_PUBLISHED_AND_LOCKED' : 'EXAM_PUBLISHED',
        entity: 'institutional_examinations',
        entityId: exam_id,
        details: `Published "${updatedExam[0].title}" (${updatedMarks.length} marks published, is_locked=${shouldLock})`,
      });

      invalidateCache('api_institution_exams_');
      invalidateCache('api_institution_results_');
      invalidateCache('api_institution_analytics_');
      invalidateCache('api_teacher_');

      void dispatchInstitutionalPush({
        institutionId: instId,
        title: 'Exam Results Published',
        body: `${updatedExam[0].title} marks and report card are now available.`,
        category: 'exam',
        targetRoles: ['STUDENT'],
        route: '/(student)/(tabs)/examination',
        data: { examId: exam_id },
      });

      return NextResponse.json({
        success: true,
        publishedMarksCount: updatedMarks.length,
        examination: updatedExam[0],
        message: shouldLock
          ? `Results published & locked for "${updatedExam[0].title}" (${updatedMarks.length} mark records live).`
          : `Results published live for "${updatedExam[0].title}".`,
      });
    }

    if (action === 'rollback') {
      await query(
        `
        UPDATE institutional_examinations
        SET status = 'Evaluating', is_locked = false, updated_at = NOW()
        WHERE id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        UPDATE institutional_exam_marks
        SET status = 'reviewed', updated_at = NOW()
        WHERE exam_id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        INSERT INTO institutional_result_audits (
          institution_id, exam_id, action, actor_name, actor_role, details
        )
        VALUES ($1, $2, 'RESULTS_ROLLED_BACK', $3, 'Institutional Admin', $4);
        `,
        [instId, exam_id, actor_name, `Rollback requested: ${reason || 'Administrative review'}`]
      );
      invalidateCache('api_institution_exams_');
      invalidateCache('api_institution_results_');
      invalidateCache('api_institution_analytics_');
      invalidateCache('api_teacher_');
      return NextResponse.json({ success: true, message: 'Results unlocked and moved back to Evaluating.' });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Error publishing results:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update publication status' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
