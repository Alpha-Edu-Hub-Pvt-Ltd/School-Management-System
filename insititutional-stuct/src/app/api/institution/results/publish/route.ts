import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const body = await request.json();

    const {
      exam_id,
      action = 'publish', // 'approve' | 'publish' | 'rollback'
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
        SET status = 'Approved', updated_at = NOW()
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
      return NextResponse.json({ success: true, message: 'Academic results approved successfully.' });
    }

    if (action === 'publish') {
      await query(
        `
        UPDATE institutional_examinations
        SET status = 'Published', published_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        UPDATE institutional_exam_marks
        SET status = 'published', updated_at = NOW()
        WHERE exam_id = $1 AND institution_id = $2;
        `,
        [exam_id, instId]
      );
      await query(
        `
        INSERT INTO institutional_result_audits (
          institution_id, exam_id, action, actor_name, actor_role, details
        )
        VALUES ($1, $2, 'RESULTS_PUBLISHED', $3, 'Institutional Admin', 'Results published live to student & parent portals');
        `,
        [instId, exam_id, actor_name]
      );
      return NextResponse.json({ success: true, message: 'Academic results published live to students & parents.' });
    }

    if (action === 'rollback') {
      await query(
        `
        UPDATE institutional_examinations
        SET status = 'Under Evaluation', updated_at = NOW()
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
      return NextResponse.json({ success: true, message: 'Results publication rolled back for correction.' });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Error publishing results:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update publication status' },
      { status: 500 }
    );
  }
}
