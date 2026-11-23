import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        examinations: [],
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status') || 'all';
    const phaseParam = url.searchParams.get('phase') || 'all';
    const yearParam = url.searchParams.get('academic_year') || 'all';

    const cacheKey = `api_institution_exams_${instId}_${statusParam}_${phaseParam}_${yearParam}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    let sql = `
      SELECT 
        e.*,
        COALESCE(
          (SELECT COUNT(DISTINCT m.student_id)::int 
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL), 
          0
        ) as evaluated_students_count,
        COALESCE(
          (SELECT COUNT(DISTINCT s.id)::int 
           FROM institutional_students s 
           WHERE s.institution_id = e.institution_id 
             AND s.class_grade = ANY(ARRAY(SELECT jsonb_array_elements_text(e.target_grades)))),
          0
        ) as eligible_students_count,
        COALESCE(
          (SELECT ROUND(AVG(m.percentage), 1) 
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL),
          0
        ) as average_score,
        COALESCE(
          (SELECT ROUND(COUNT(CASE WHEN m.is_pass THEN 1 END)::numeric / NULLIF(COUNT(m.id), 0) * 100, 1)
           FROM institutional_exam_marks m 
           WHERE m.exam_id = e.id AND m.marks_obtained IS NOT NULL),
          0
        ) as pass_percentage
      FROM institutional_examinations e
      WHERE e.institution_id = $1
    `;
    const params: any[] = [instId];

    if (statusParam && statusParam !== 'All') {
      params.push(statusParam);
      sql += ` AND e.status = $${params.length}`;
    }
    if (phaseParam && phaseParam !== 'All') {
      params.push(phaseParam);
      sql += ` AND e.phase = $${params.length}`;
    }
    if (yearParam && yearParam !== 'All') {
      params.push(yearParam);
      sql += ` AND e.academic_year = $${params.length}`;
    }

    sql += ` ORDER BY e.created_at DESC;`;

    const exams = await query(sql, params);

    const payload = {
      success: true,
      institution: tenant,
      examinations: exams,
      totalCount: exams.length,
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching examinations:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch examinations' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const body = await request.json();

    const {
      title,
      academic_year = '2026-2027',
      term = 'Term 1',
      phase = 'Mid-Term',
      target_grades = ['Class 10'],
      sections = ['A'],
      subjects = [],
      weightage = 100,
      grading_scale_name = 'CBSE 9-Point Scale',
      start_date,
      end_date,
      created_by = 'Institutional Admin',
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ success: false, error: 'Examination title is required' }, { status: 400 });
    }

    const insertResult = await query(
      `
      INSERT INTO institutional_examinations (
        institution_id, title, academic_year, term, phase,
        target_grades, sections, subjects, weightage,
        grading_scale_name, status, start_date, end_date, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, 'Draft', $11, $12, $13)
      RETURNING *;
      `,
      [
        instId,
        title.trim(),
        academic_year,
        term,
        phase,
        JSON.stringify(target_grades),
        JSON.stringify(sections),
        JSON.stringify(subjects),
        weightage,
        grading_scale_name,
        start_date || null,
        end_date || null,
        created_by,
      ]
    );

    const exam = insertResult[0];

    // Log audit trail
    await query(
      `
      INSERT INTO institutional_result_audits (
        institution_id, exam_id, action, actor_name, actor_role, details
      )
      VALUES ($1, $2, 'EXAM_CREATED', $3, 'Institutional Admin', $4);
      `,
      [
        instId,
        exam.id,
        created_by,
        `Examination "${exam.title}" created with phase ${phase} for ${JSON.stringify(target_grades)}`,
      ]
    );

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');

    return NextResponse.json({
      success: true,
      examination: exam,
      message: 'Examination configured successfully in draft state.',
    });
  } catch (error: any) {
    console.error('Error creating examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create examination' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const body = await request.json();

    const { id, status, title, subjects, actor_name = 'Institutional Admin' } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    let updateFields: string[] = ['updated_at = NOW()'];
    let params: any[] = [id, instId];

    if (status) {
      params.push(status);
      updateFields.push(`status = $${params.length}`);
      if (status === 'Published') {
        updateFields.push(`published_at = NOW()`);
      }
    }

    if (title) {
      params.push(title.trim());
      updateFields.push(`title = $${params.length}`);
    }

    if (subjects) {
      params.push(JSON.stringify(subjects));
      updateFields.push(`subjects = $${params.length}::jsonb`);
    }

    const updateQuery = `
      UPDATE institutional_examinations
      SET ${updateFields.join(', ')}
      WHERE id = $1 AND institution_id = $2
      RETURNING *;
    `;

    const result = await query(updateQuery, params);

    if (result.length === 0) {
      return NextResponse.json({ success: false, error: 'Examination not found' }, { status: 404 });
    }

    const updatedExam = result[0];

    // If status changed to Published, update all marks to published status
    if (status === 'Published') {
      await query(
        `
        UPDATE institutional_exam_marks
        SET status = 'published', updated_at = NOW()
        WHERE exam_id = $1 AND institution_id = $2;
        `,
        [id, instId]
      );
    }

    // Log audit
    await query(
      `
      INSERT INTO institutional_result_audits (
        institution_id, exam_id, action, actor_name, actor_role, details
      )
      VALUES ($1, $2, $3, $4, 'Institutional Admin', $5);
      `,
      [
        instId,
        id,
        status ? `EXAM_STATUS_${status.toUpperCase()}` : 'EXAM_UPDATED',
        actor_name,
        `Examination "${updatedExam.title}" updated: status=${updatedExam.status}`,
      ]
    );

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');

    return NextResponse.json({
      success: true,
      examination: updatedExam,
      message: `Examination updated to status: ${updatedExam.status}`,
    });
  } catch (error: any) {
    console.error('Error updating examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update examination' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Exam ID is required' }, { status: 400 });
    }

    await query(
      `DELETE FROM institutional_examinations WHERE id = $1 AND institution_id = $2;`,
      [id, instId]
    );

    invalidateCache('api_institution_exams_');
    invalidateCache('api_institution_results_');

    return NextResponse.json({
      success: true,
      message: 'Examination deleted successfully.',
    });
  } catch (error: any) {
    console.error('Error deleting examination:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete examination' },
      { status: 500 }
    );
  }
}
