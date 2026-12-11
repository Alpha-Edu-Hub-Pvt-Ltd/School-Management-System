import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { ensureCanonicalSubject, syncClassSubjectsJsonb } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

const DEFAULT_SCHOOL_DESIGNATIONS = [
  { name: 'PGT Faculty', staff_type: 'Teacher', department: '' },
  { name: 'TGT Faculty', staff_type: 'Teacher', department: '' },
  { name: 'PRT Teacher', staff_type: 'Teacher', department: '' },
  { name: 'Senior Subject Lecturer', staff_type: 'Teacher', department: '' },
  { name: 'Head of Department (HOD)', staff_type: 'HOD', department: '' },
  { name: 'Academic Coordinator', staff_type: 'Coordinator', department: '' },
  { name: 'Lab Technical Instructor', staff_type: 'Teacher', department: '' },
  { name: 'Physical Education Instructor', staff_type: 'Teacher', department: '' },
];

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        institution: tenant,
        subjects: [],
        designations: [],
        classes: [],
        timetableConfig: null,
        gradingScales: [],
      });
    }

    const [instRows, subjects, designations, staffDesignationCounts, classes, timetableConfigRows, gradingScales] =
      await Promise.all([
        query(
          `SELECT id, name, slug, current_academic_year
           FROM institutions
           WHERE id = $1
           LIMIT 1;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT s.*,
                  COALESCE(
                    (
                      SELECT COUNT(DISTINCT cs.class_id)::int
                      FROM institutional_class_subjects cs
                      JOIN institutional_classes c ON c.id = cs.class_id
                      WHERE cs.subject_id = s.id AND COALESCE(c.is_active, true) = true
                    ),
                    0
                  ) AS assigned_classes_count,
                  COALESCE(
                    (
                      SELECT ARRAY_AGG(DISTINCT cs.class_id::text)
                      FROM institutional_class_subjects cs
                      JOIN institutional_classes c ON c.id = cs.class_id
                      WHERE cs.subject_id = s.id AND COALESCE(c.is_active, true) = true
                    ),
                    ARRAY[]::text[]
                  ) AS assigned_class_ids
           FROM institutional_subjects s
           WHERE s.institution_id = $1 AND s.is_active = true
           ORDER BY s.name ASC;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT d.*
           FROM institutional_designations d
           WHERE d.institution_id = $1 AND d.is_active = true
           ORDER BY d.name ASC;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query<{ designation: string; cnt: number }>(
          `SELECT TRIM(designation) AS designation, COUNT(*)::int AS cnt
           FROM institutional_staff
           WHERE institution_id = $1
             AND COALESCE(status, 'active') = 'active'
             AND TRIM(COALESCE(designation, '')) <> ''
           GROUP BY TRIM(designation);`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
           FROM institutional_classes
           WHERE institution_id = $1 AND COALESCE(is_active, true) = true
           ORDER BY class_grade ASC, section ASC;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT *
           FROM institutional_timetable_configs
           WHERE institution_id = $1
           LIMIT 1;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
        query(
          `SELECT id, name, min_percentage, max_percentage, grade_letter, grade_point
           FROM institutional_grading_scales
           WHERE institution_id = $1
           ORDER BY min_percentage DESC;`,
          [instId]
        ).catch(fallbackOnOptionalError([])),
      ]);

    const staffCountMap = new Map<string, number>();
    staffDesignationCounts.forEach((r) => {
      staffCountMap.set(String(r.designation || '').trim().toLowerCase(), Number(r.cnt || 0));
    });

    const enrichedDesignations = (designations || []).map((d: any) => ({
      ...d,
      staff_count: staffCountMap.get(String(d.name || '').trim().toLowerCase()) || 0,
    }));

    return NextResponse.json({
      success: true,
      institution: instRows[0] || tenant,
      subjects: subjects || [],
      designations: enrichedDesignations,
      classes: classes || [],
      timetableConfig: timetableConfigRows[0] || null,
      gradingScales: gradingScales || [],
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load academic settings' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const action = String(body.action || '').trim();

    // 1. Create Universal Subject (+ optional bulk class mapping)
    if (action === 'create_subject_universal') {
      const name = String(body.name || '').trim();
      const rawCode = String(body.code || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)).trim().toUpperCase();
      const category = String(body.category || 'Core').trim() || 'Core';
      const maxMarks = Math.max(1, Number(body.default_max_marks) || 100);
      const passingMarks =
        body.default_passing_marks !== undefined && body.default_passing_marks !== ''
          ? Math.max(0, Number(body.default_passing_marks) || 0)
          : 33;
      const isElective = Boolean(body.is_elective);
      const periodsPerWeek = Math.max(1, Number(body.periods_per_week) || 5);
      const applyClassIds: string[] = Array.isArray(body.apply_class_ids)
        ? body.apply_class_ids.filter((id: unknown) => typeof id === 'string' && isValidUUID(id))
        : [];

      if (!name) {
        return NextResponse.json({ success: false, error: 'Subject name is required' }, { status: 400 });
      }

      const existing = await query(
        `SELECT id, is_active FROM institutional_subjects
         WHERE institution_id = $1 AND (LOWER(TRIM(name)) = LOWER($2) OR (UPPER(TRIM(code)) = UPPER($3) AND $3 <> ''))
         LIMIT 1;`,
        [instId, name, rawCode]
      );

      let subjectRow: any;
      if (existing.length > 0 && existing[0].is_active) {
        return NextResponse.json(
          { success: false, error: `Subject "${name}" or code "${rawCode}" already exists.` },
          { status: 409 }
        );
      } else if (existing.length > 0 && !existing[0].is_active) {
        const reactivated = await query(
          `UPDATE institutional_subjects
           SET is_active = true, name = $2, code = $3, category = $4,
               default_max_marks = $5, default_passing_marks = $6, is_elective = $7, updated_at = NOW()
           WHERE id = $1 AND institution_id = $8
           RETURNING *;`,
          [existing[0].id, name, rawCode, category, maxMarks, passingMarks, isElective, instId]
        );
        subjectRow = reactivated[0];
      } else {
        const inserted = await query(
          `INSERT INTO institutional_subjects (
             institution_id, name, code, category, default_max_marks, default_passing_marks, is_elective
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *;`,
          [instId, name, rawCode, category, maxMarks, passingMarks, isElective]
        );
        subjectRow = inserted[0];
      }

      let mappedCount = 0;
      if (subjectRow?.id && applyClassIds.length > 0) {
        for (const classId of applyClassIds) {
          await query(
            `INSERT INTO institutional_class_subjects (
               institution_id, class_id, subject_id, max_marks, passing_marks, periods_per_week, is_elective
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (institution_id, class_id, subject_id)
             DO UPDATE SET
               max_marks = EXCLUDED.max_marks,
               passing_marks = EXCLUDED.passing_marks,
               periods_per_week = EXCLUDED.periods_per_week,
               is_elective = EXCLUDED.is_elective,
               updated_at = NOW();`,
            [instId, classId, subjectRow.id, maxMarks, passingMarks, periodsPerWeek, isElective]
          );
          await syncClassSubjectsJsonb(instId, classId);
          mappedCount++;
        }
      }

      invalidateCache('api_institution_');
      invalidateCache('api_teacher_');
      invalidateCache('api_dashboard');

      return NextResponse.json({
        success: true,
        subject: subjectRow,
        mappedCount,
        message:
          mappedCount > 0
            ? `Created ${name} and mapped to ${mappedCount} class(es)`
            : `Created universal subject ${name}`,
      });
    }

    // 2. Bulk map existing subject across multiple selected classes at once
    if (action === 'bulk_map_subject') {
      const subjectId = body.subject_id;
      const classIds: string[] = Array.isArray(body.class_ids)
        ? body.class_ids.filter((id: unknown) => typeof id === 'string' && isValidUUID(id))
        : [];
      const periodsPerWeek = Math.max(1, Number(body.periods_per_week) || 5);

      if (!subjectId || !isValidUUID(subjectId) || classIds.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Valid subject_id and at least one class_id are required' },
          { status: 400 }
        );
      }

      const sub = await ensureCanonicalSubject(instId, { subject_id: subjectId });
      if (!sub) {
        return NextResponse.json({ success: false, error: 'Subject not found' }, { status: 404 });
      }

      const maxMarks = body.max_marks ? Number(body.max_marks) : sub.default_max_marks || 100;
      const passingMarks =
        body.passing_marks !== undefined && body.passing_marks !== ''
          ? Number(body.passing_marks)
          : sub.default_passing_marks ?? 33;

      for (const cid of classIds) {
        await query(
          `INSERT INTO institutional_class_subjects (
             institution_id, class_id, subject_id, max_marks, passing_marks, periods_per_week, is_elective
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (institution_id, class_id, subject_id)
           DO UPDATE SET
             max_marks = EXCLUDED.max_marks,
             passing_marks = EXCLUDED.passing_marks,
             periods_per_week = EXCLUDED.periods_per_week,
             updated_at = NOW();`,
          [instId, cid, sub.id, maxMarks, passingMarks, periodsPerWeek, Boolean((sub as any).is_elective ?? body.is_elective)]
        );
        await syncClassSubjectsJsonb(instId, cid);
      }

      invalidateCache('api_institution_');
      invalidateCache('api_teacher_');
      return NextResponse.json({
        success: true,
        mappedCount: classIds.length,
        message: `Mapped ${sub.name} to ${classIds.length} class(es)`,
      });
    }

    // 3. Create Universal Designation
    if (action === 'create_designation') {
      const name = String(body.name || '').trim();
      const staffType = String(body.staff_type || 'Teacher').trim() || 'Teacher';
      const department = body.department ? String(body.department).trim() : null;

      if (!name) {
        return NextResponse.json({ success: false, error: 'Designation title is required' }, { status: 400 });
      }

      const dup = await query(
        `SELECT id, is_active FROM institutional_designations
         WHERE institution_id = $1 AND LOWER(TRIM(name)) = LOWER(TRIM($2))
         LIMIT 1;`,
        [instId, name]
      );

      let designationRow: any;
      if (dup.length > 0 && dup[0].is_active) {
        return NextResponse.json(
          { success: false, error: `Designation "${name}" already exists.` },
          { status: 409 }
        );
      } else if (dup.length > 0 && !dup[0].is_active) {
        const reactivated = await query(
          `UPDATE institutional_designations
           SET is_active = true, name = $2, staff_type = $3, department = $4, updated_at = NOW()
           WHERE id = $1 AND institution_id = $5
           RETURNING *;`,
          [dup[0].id, name, staffType, department, instId]
        );
        designationRow = reactivated[0];
      } else {
        const ins = await query(
          `INSERT INTO institutional_designations (institution_id, name, staff_type, department)
           VALUES ($1, $2, $3, $4)
           RETURNING *;`,
          [instId, name, staffType, department]
        );
        designationRow = ins[0];
      }

      invalidateCache('api_institution_');
      return NextResponse.json({
        success: true,
        designation: designationRow,
        message: `Added designation "${name}"`,
      });
    }

    // 4. Optional Standard Designations Seed
    if (action === 'seed_default_designations') {
      let inserted = 0;
      for (const item of DEFAULT_SCHOOL_DESIGNATIONS) {
        const rows = await query(
          `INSERT INTO institutional_designations (institution_id, name, staff_type, department)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (institution_id, name) DO UPDATE SET is_active = true, updated_at = NOW()
           RETURNING id;`,
          [instId, item.name, item.staff_type, item.department || null]
        );
        if (rows.length > 0) inserted++;
      }
      invalidateCache('api_institution_');
      return NextResponse.json({
        success: true,
        count: inserted,
        message: `Loaded ${inserted} standard designations`,
      });
    }

    // 5. Save Academic Session & Schedule Defaults
    if (action === 'save_academic_defaults') {
      const currentAcademicYear = body.current_academic_year
        ? String(body.current_academic_year).trim()
        : null;
      const workingDays = Array.isArray(body.working_days) ? body.working_days : null;
      const saturdayPeriods =
        body.saturday_periods !== undefined ? Math.max(0, Math.min(10, Number(body.saturday_periods) || 0)) : null;

      if (currentAcademicYear) {
        await query(
          `UPDATE institutions SET current_academic_year = $1, updated_at = NOW() WHERE id = $2;`,
          [currentAcademicYear, instId]
        );
      }

      if (workingDays && workingDays.length > 0) {
        const existingCfg = await query(
          `SELECT id FROM institutional_timetable_configs WHERE institution_id = $1 LIMIT 1;`,
          [instId]
        ).catch(fallbackOnOptionalError([]));

        if (existingCfg.length > 0) {
          await query(
            `UPDATE institutional_timetable_configs
             SET working_days = $1::jsonb,
                 saturday_periods = COALESCE($2, saturday_periods),
                 updated_at = NOW()
             WHERE id = $3;`,
            [JSON.stringify(workingDays), saturdayPeriods, existingCfg[0].id]
          ).catch(fallbackOnOptionalError([]));
        } else {
          await query(
            `INSERT INTO institutional_timetable_configs (institution_id, working_days, saturday_periods)
             VALUES ($1, $2::jsonb, $3);`,
            [instId, JSON.stringify(workingDays), saturdayPeriods ?? 4]
          ).catch(fallbackOnOptionalError([]));
        }
      }

      invalidateCache('api_institution_');
      invalidateCache('api_dashboard');
      return NextResponse.json({ success: true, message: 'Academic session defaults saved' });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Academic settings update failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, name, staff_type, department, propagate_to_staff = true } = body;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Designation ID required' }, { status: 400 });
    }

    const existing = await query<{ id: string; name: string }>(
      `SELECT id, name FROM institutional_designations WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [id, instId]
    );
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Designation not found' }, { status: 404 });
    }

    const prevName = existing[0].name;
    const nextName = name ? String(name).trim() : prevName;

    const updated = await query(
      `UPDATE institutional_designations
       SET name = $1,
           staff_type = COALESCE($2, staff_type),
           department = $3,
           updated_at = NOW()
       WHERE id = $4 AND institution_id = $5
       RETURNING *;`,
      [
        nextName,
        staff_type ? String(staff_type).trim() : null,
        department !== undefined ? (department ? String(department).trim() : null) : null,
        id,
        instId,
      ]
    );

    if (propagate_to_staff && prevName && nextName && prevName !== nextName) {
      await query(
        `UPDATE institutional_staff
         SET designation = $1, updated_at = NOW()
         WHERE institution_id = $2 AND LOWER(TRIM(COALESCE(designation, ''))) = LOWER(TRIM($3));`,
        [nextName, instId, prevName]
      ).catch(fallbackOnOptionalError([]));
    }

    invalidateCache('api_institution_');
    return NextResponse.json({
      success: true,
      designation: updated[0],
      message: `Updated designation "${nextName}"`,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update designation' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const designationId = searchParams.get('designation_id') || searchParams.get('id');

    if (!designationId || !isValidUUID(designationId)) {
      return NextResponse.json({ success: false, error: 'Valid designation ID is required' }, { status: 400 });
    }

    await query(
      `UPDATE institutional_designations
       SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND institution_id = $2;`,
      [designationId, instId]
    );

    invalidateCache('api_institution_');
    return NextResponse.json({ success: true, message: 'Designation removed from catalog' });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete designation' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
