import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import {
  dispatchInstitutionalPush,
  formatNotificationDate,
} from '@/lib/pushNotifications';
import { isTenantFolderKey } from '@/lib/storage/keys';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const teacherId = searchParams.get('teacher_id') || '';
    const classTarget = searchParams.get('class_target') || 'all';
    const status = searchParams.get('status') || 'all';
    const search = searchParams.get('search')?.trim() || '';

    const auth = await resolveAuthorizedTeacher(request, teacherId);
    if (!auth.ok) return auth.response;
    const teacherRow: any = auth.teacher;

    if (!teacherRow) {
      return NextResponse.json({
        success: true,
        assignments: [],
        summary: {
          activeCount: 0,
          totalAssignments: 0,
          totalSubmissions: 0,
          totalStudents: 0,
          submissionRate: null,
          pendingEvaluationCount: 0,
        },
        classes: [],
      });
    }

    const institutionId = teacherRow.institution_id;
    const duties = teacherRow.academic_duties || {};
    const classesTaught: string[] = Array.isArray(duties.classes_taught) ? duties.classes_taught : [];
    const cacheKey = `api_teacher_assignments_${institutionId}_${teacherRow.id}_${classTarget}_${status}_${search.toLowerCase()}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
    // Fetch student counts per class + institution academic year concurrently
    const [studentsRes, instYearRows] = await Promise.all([
      query<{ class_grade: string; section: string; count: string }>(
        `SELECT class_grade, section, COUNT(*)::text as count
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1
         GROUP BY class_grade, section;`,
        [institutionId]
      ),
      query(
        `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
        [institutionId]
      ),
    ]);

    const studentCountMap: Record<string, number> = {};
    studentsRes.forEach((s) => {
      const rawGrade = String(s.class_grade || '').trim();
      const rawSection = String(s.section || '').trim();
      if (!rawGrade) return;
      const gradeClean = rawGrade.replace(/^Class\s*/i, '').trim();
      studentCountMap[`${rawGrade} ${rawSection}`] = parseInt(s.count, 10);
      studentCountMap[`Class ${gradeClean} ${rawSection}`] = parseInt(s.count, 10);
      studentCountMap[`${gradeClean} ${rawSection}`] = parseInt(s.count, 10);
      studentCountMap[`Class ${gradeClean} - ${rawSection}`] = parseInt(s.count, 10);
      studentCountMap[`${gradeClean}-${rawSection}`] = parseInt(s.count, 10);
    });

    const teacherClasses = classesTaught.map((clsStr, idx) => {
      const match = clsStr.match(/(?:Class\s*)?(\d+)\s*[-—–\s]?\s*([A-Za-z])?/i);
      const grade = match ? match[1] : '';
      const section = match && match[2] ? match[2].toUpperCase() : '';
      const studentCount =
        (studentCountMap[clsStr] ??
        studentCountMap[`Class ${grade} ${section}`] ??
        studentCountMap[`Class ${grade} - ${section}`]) ||
        (grade ? 0 : null);

      return {
        id: `tc-${idx}`,
        name: clsStr,
        grade,
        section,
        studentCount,
      };
    });

    const activeAcademicYear = instYearRows[0]?.current_academic_year;
    if (!activeAcademicYear) {
      return { missingAcademicYear: true as const };
    }

    let sql = `
      SELECT id, institution_id, class_id, academic_year, teacher_id, teacher_name, title, description,
             class_target, class_grade, section, subject, assignment_type,
             assigned_date, due_date, max_marks, total_students, total_submissions,
             evaluated_count, status, instructions, attachments, submissions,
             created_at, updated_at
      FROM institutional_assignments
      WHERE institution_id = $1
        AND COALESCE(NULLIF(TRIM(academic_year), ''), $2) = $2
    `;
    const params: any[] = [institutionId, activeAcademicYear];

    params.push(teacherRow.id);
    sql += ` AND teacher_id = $${params.length}`;

    if (classTarget && classTarget !== 'all') {
      params.push(`%${classTarget}%`);
      sql += ` AND class_target ILIKE $${params.length}`;
    }

    if (status && status !== 'all') {
      if (status === 'active') {
        sql += ` AND status = 'active'`;
      } else if (status === 'archived') {
        sql += ` AND status = 'archived'`;
      } else if (status === 'due_this_week') {
        sql += ` AND COALESCE(status, 'active') <> 'archived' AND due_date >= CURRENT_DATE AND due_date <= CURRENT_DATE + INTERVAL '7 days'`;
      } else if (status === 'graded') {
        sql += ` AND COALESCE(status, 'active') <> 'archived' AND (status = 'graded' OR evaluated_count >= total_submissions)`;
      }
    } else {
      sql += ` AND COALESCE(status, 'active') <> 'archived'`;
    }

    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (title ILIKE $${params.length} OR description ILIKE $${params.length} OR subject ILIKE $${params.length} OR class_target ILIKE $${params.length})`;
    }

    sql += ` ORDER BY due_date ASC, created_at DESC;`;

    const isUnfiltered = (!classTarget || classTarget === 'all') && (!status || status === 'all') && !search;
    const [assignments, allAssignmentsForStats] = isUnfiltered
      ? await query(sql, params).then((rows) => [rows, rows] as const)
      : await Promise.all([
          query(sql, params),
          query(
            `SELECT status, total_students, total_submissions, evaluated_count, due_date
             FROM institutional_assignments
             WHERE institution_id = $1
               AND COALESCE(NULLIF(TRIM(academic_year), ''), $3) = $3
               AND teacher_id = $2;`,
            [institutionId, teacherRow.id, activeAcademicYear]
          ),
        ]);

    let activeCount = 0;
    let totalSubmissions = 0;
    let totalStudents = 0;
    let pendingEvaluationCount = 0;

    allAssignmentsForStats.forEach((a: any) => {
      if (a.status === 'active') activeCount++;
      const subs = Number(a.total_submissions || 0);
      const stus = Number(a.total_students || 0);
      const evals = Number(a.evaluated_count || 0);
      totalSubmissions += subs;
      totalStudents += stus;
      pendingEvaluationCount += Math.max(0, subs - evals);
    });

    const submissionRate = totalStudents > 0 ? Math.round((totalSubmissions / totalStudents) * 100) : null;

    return {
      missingAcademicYear: false as const,
      body: {
        success: true,
        teacher: {
          id: teacherRow.id,
          name: teacherRow.full_name,
          department: teacherRow.department,
          designation: teacherRow.designation,
          subjects: duties.subjects ?? [],
        },
        assignments,
        summary: {
          activeCount,
          totalAssignments: allAssignmentsForStats.length,
          totalSubmissions,
          totalStudents,
          submissionRate,
          pendingEvaluationCount,
        },
        classes: teacherClasses,
      },
    };
    });

    if (payload.missingAcademicYear) {
      return NextResponse.json({ success: false, error: 'Institution academic year is not configured.' }, { status: 409 });
    }

    return NextResponse.json(payload.body, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    console.error('Error fetching teacher assignments:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch assignments' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      teacher_id,
      title,
      description,
      class_target,
      subject,
      assignment_type,
      due_date,
      max_marks,
      instructions = '',
      attachments: rawAttachments = [],
    } = body;

    if (!title?.trim() || !class_target?.trim() || !due_date || !assignment_type || max_marks == null || max_marks === '' || !Number.isFinite(Number(max_marks)) || Number(max_marks) <= 0) {
      return NextResponse.json(
        { success: false, error: 'Title, target class, due date, assignment type and valid maximum marks are required.' },
        { status: 400 }
      );
    }

    // Resolve teacher & institution from verified session
    const auth = await resolveAuthorizedTeacher(request, teacher_id);
    if (!auth.ok) return auth.response;
    const teacherRow: any = auth.teacher;
    if (!teacherRow) {
      return NextResponse.json(
        { success: false, error: 'Authorizing teacher profile not found.' },
        { status: 404 }
      );
    }

    const institutionId = teacherRow.institution_id;
    const teacherName = teacherRow.full_name;

    // Attachments are R2 keys that must stay inside this school's assignments folder
    const attachments: { key: string; name: string; size: number; type: string }[] = [];
    if (Array.isArray(rawAttachments)) {
      if (rawAttachments.length > 5) {
        return NextResponse.json(
          { success: false, error: 'You can attach up to 5 files.' },
          { status: 400 }
        );
      }
      for (const item of rawAttachments) {
        const key = typeof item?.key === 'string' ? item.key : '';
        if (!isTenantFolderKey(key, institutionId, 'assignments')) {
          return NextResponse.json(
            { success: false, error: 'Invalid attachment storage key.' },
            { status: 400 }
          );
        }
        attachments.push({
          key,
          name: String(item?.name || 'attachment').slice(0, 200),
          size: Number(item?.size) || 0,
          type: String(item?.type || '').slice(0, 100),
        });
      }
    }
    // Parse class grade & section
    const match = class_target.match(/(?:Class\s*)?(\d+)\s*[-—–\s]?\s*([A-Za-z])?/i);
    const grade = match ? match[1] : '';
    const section = match && match[2] ? match[2].toUpperCase() : '';

    // Calculate total students in that class
    let totalStudents = 0;
    if (grade) {
      const stuCountRes = await query(
        `SELECT COUNT(*)::text as count FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1 AND status = 'active' AND (class_grade ILIKE $2 OR class_grade ILIKE $3) ${section ? 'AND section ILIKE $4' : ''};`,
        section ? [institutionId, `%${grade}%`, `Class ${grade}`, section] : [institutionId, `%${grade}%`, `Class ${grade}`]
      );
      if (stuCountRes.length && Number(stuCountRes[0].count) > 0) {
        totalStudents = parseInt(stuCountRes[0].count, 10);
      }
    }

    const instYearRows = await query(
      `SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
      [institutionId]
    );
    const activeAcademicYear = instYearRows[0]?.current_academic_year;
    if (!activeAcademicYear) return NextResponse.json({ success: false, error: 'Institution academic year is not configured.' }, { status: 409 });

    const insertRes = await query(
      `INSERT INTO institutional_assignments (
        institution_id, academic_year, teacher_id, teacher_name, title, description,
        class_target, class_grade, section, subject, assignment_type,
        assigned_date, due_date, max_marks, total_students, total_submissions,
        evaluated_count, status, instructions, attachments
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, CURRENT_DATE, $12, $13, $14, 0, 0, 'active', $15, $16::jsonb)
      RETURNING *;`,
      [
        institutionId,
        activeAcademicYear,
        teacherRow.id,
        teacherName,
        title.trim(),
        description || '',
        class_target.trim(),
        grade ? `Class ${grade}` : class_target,
        section,
        subject || teacherRow.department || 'General',
        assignment_type,
        due_date,
        parseInt(String(max_marks), 10) || 20,
        totalStudents,
        instructions || '',
        JSON.stringify(attachments),
      ]
    );

    const dueLabel = formatNotificationDate(due_date);
    void dispatchInstitutionalPush({
      institutionId,
      title: title.trim(),
      body: `${subject || 'Assignment'} • ${class_target.trim()}${dueLabel ? ` • Due ${dueLabel}` : ''}`,
      category: 'homework',
      targetRoles: ['STUDENT'],
      route: '/(student)/(tabs)/academic?tab=assignments',
      data: { assignmentId: insertRes[0]?.id },
    });

    invalidateCache(`api_teacher_assignments_${institutionId}_${teacherRow.id}`);
    invalidateCache(`api_teacher_dashboard_${institutionId}_${teacherRow.id}`);

    return NextResponse.json({
      success: true,
      assignment: insertRes[0],
    });
  } catch (error: any) {
    console.error('Error creating assignment:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create assignment' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
