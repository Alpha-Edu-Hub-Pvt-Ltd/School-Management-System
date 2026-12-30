import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireTeacherAccess } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTeacherAccess(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const assignmentRes = await query(
      `SELECT * FROM institutional_assignments WHERE id = $1 LIMIT 1;`,
      [id]
    );

    if (!assignmentRes.length) {
      return NextResponse.json(
        { success: false, error: 'Assignment not found' },
        { status: 404 }
      );
    }

    const assignment = assignmentRes[0];
    if (
      (!auth.actor.isSuperAdmin && assignment.institution_id !== auth.actor.tenantId) ||
      (auth.actor.role === 'faculty' && assignment.teacher_id !== auth.actor.userId)
    ) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    // Fetch students enrolled in this assignment's class
    const grade = assignment.class_grade || '';
    const section = assignment.section || '';
    const cleanGrade = grade.replace(/^Class\s*/i, '').trim();

    const students = await query(
      `SELECT id, student_code, full_name, roll_number, attendance_percentage, status
       FROM institutional_students
       WHERE deleted_at IS NULL AND institution_id = $1 AND (class_grade ILIKE $2 OR class_grade ILIKE $3)
       ${section ? 'AND section ILIKE $4' : ''}
       ORDER BY roll_number ASC;`,
      section
        ? [assignment.institution_id, `%${cleanGrade}%`, `Class ${cleanGrade}`, section]
        : [assignment.institution_id, `%${cleanGrade}%`, `Class ${cleanGrade}`]
    );

    return NextResponse.json({
      success: true,
      assignment,
      students,
    });
  } catch (error: any) {
    console.error('Error fetching assignment details:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch assignment details' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTeacherAccess(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await request.json();

    const currentRes = await query(
      `SELECT * FROM institutional_assignments WHERE id = $1 LIMIT 1;`,
      [id]
    );

    if (!currentRes.length) {
      return NextResponse.json(
        { success: false, error: 'Assignment not found' },
        { status: 404 }
      );
    }

    const current = currentRes[0];
    if (
      (!auth.actor.isSuperAdmin && current.institution_id !== auth.actor.tenantId) ||
      (auth.actor.role === 'faculty' && current.teacher_id !== auth.actor.userId)
    ) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    // Allow updating metadata or evaluation scores
    const title = body.title !== undefined ? body.title : current.title;
    const description = body.description !== undefined ? body.description : current.description;
    const due_date = body.due_date !== undefined ? body.due_date : current.due_date;
    const max_marks = body.max_marks !== undefined ? body.max_marks : current.max_marks;
    const instructions = body.instructions !== undefined ? body.instructions : current.instructions;
    const evaluated_count = body.evaluated_count !== undefined ? body.evaluated_count : current.evaluated_count;
    const total_submissions = body.total_submissions !== undefined ? body.total_submissions : current.total_submissions;
    const submissions = body.submissions !== undefined ? JSON.stringify(body.submissions) : JSON.stringify(current.submissions || []);

    let status = body.status !== undefined ? body.status : current.status;
    if (evaluated_count >= total_submissions && total_submissions > 0) {
      status = 'graded';
    }

    const updatedRes = await query(
      `UPDATE institutional_assignments
       SET title = $1,
           description = $2,
           due_date = $3,
           max_marks = $4,
           instructions = $5,
           evaluated_count = $6,
           total_submissions = $7,
           submissions = $8::jsonb,
           status = $9,
           updated_at = NOW()
       WHERE id = $10
       RETURNING *;`,
      [
        title,
        description,
        due_date,
        parseInt(String(max_marks), 10) || 20,
        instructions,
        parseInt(String(evaluated_count), 10) || 0,
        parseInt(String(total_submissions), 10) || 0,
        submissions,
        status,
        id,
      ]
    );

    invalidateCache(`api_teacher_assignments_${current.institution_id}_${current.teacher_id}`);
    invalidateCache(`api_teacher_dashboard_${current.institution_id}_${current.teacher_id}`);

    return NextResponse.json({
      success: true,
      assignment: updatedRes[0],
    });
  } catch (error: any) {
    console.error('Error updating assignment:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update assignment' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTeacherAccess(request);
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const currentRes = await query(
      `SELECT id, institution_id, teacher_id FROM institutional_assignments WHERE id = $1 LIMIT 1;`,
      [id]
    );
    if (!currentRes.length) {
      return NextResponse.json({ success: false, error: 'Assignment not found' }, { status: 404 });
    }
    const current = currentRes[0];
    if (
      (!auth.actor.isSuperAdmin && current.institution_id !== auth.actor.tenantId) ||
      (auth.actor.role === 'faculty' && current.teacher_id !== auth.actor.userId)
    ) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    await query(`UPDATE institutional_assignments SET status = 'archived' WHERE id = $1;`, [id]);
    invalidateCache(`api_teacher_assignments_${current.institution_id}_${current.teacher_id}`);
    invalidateCache(`api_teacher_dashboard_${current.institution_id}_${current.teacher_id}`);
    return NextResponse.json({ success: true, archived: true, message: 'Assignment archived successfully' });
  } catch (error: any) {
    console.error('Error deleting assignment:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete assignment' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
