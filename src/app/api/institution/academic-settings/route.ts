import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { ensureCanonicalSubject, syncClassSubjectsJsonb } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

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

    const cacheKey = `api_institution_academic_settings_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
      const [instRows, subjects, designations, staffDesignationCounts, classes, timetableConfigRows, gradingScales, facultyRows, classSubjectRows] =
        await Promise.all([
          query(
            `SELECT id, name, slug, current_academic_year
             FROM institutions
             WHERE id = $1
             LIMIT 1;`,
            [instId]
          ),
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
          ),
          query(
            `SELECT d.*
             FROM institutional_designations d
             WHERE d.institution_id = $1 AND d.is_active = true
             ORDER BY d.name ASC;`,
            [instId]
          ),
          query<{ designation: string; cnt: number }>(
            `SELECT TRIM(designation) AS designation, COUNT(*)::int AS cnt
             FROM institutional_staff
             WHERE institution_id = $1
               AND COALESCE(status, 'active') = 'active'
               AND TRIM(COALESCE(designation, '')) <> ''
             GROUP BY TRIM(designation);`,
            [instId]
          ),
          query(
            `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
             FROM institutional_classes
             WHERE institution_id = $1 AND COALESCE(is_active, true) = true
             ORDER BY class_grade ASC, section ASC;`,
            [instId]
          ),
          query(
            `SELECT *
             FROM institutional_timetable_configs
             WHERE institution_id = $1
             LIMIT 1;`,
            [instId]
          ),
          query(
            `SELECT id, institution_id, scale_name, is_default, pass_percentage, grades, created_at
             FROM institutional_grading_scales
             WHERE institution_id = $1
             ORDER BY is_default DESC, created_at DESC;`,
            [instId]
          ),
          query(
            `SELECT id, staff_code, full_name, email, designation, staff_type, academic_duties
             FROM institutional_staff
             WHERE institution_id = $1
               AND COALESCE(status, 'active') = 'active'
               AND COALESCE(staff_type, 'Teacher') = 'Teacher'
             ORDER BY full_name ASC;`,
            [instId]
          ),
          query(
            `SELECT cs.class_id::text, cs.subject_id::text, cs.teacher_id::text,
                    COALESCE(s.name, '') AS subject_name,
                    COALESCE(c.class_label, CONCAT(c.class_grade, '-', c.section)) AS class_label
             FROM institutional_class_subjects cs
             JOIN institutional_classes c ON c.id = cs.class_id AND COALESCE(c.is_active, true) = true
             LEFT JOIN institutional_subjects s ON s.id = cs.subject_id
             WHERE cs.institution_id = $1 AND cs.teacher_id IS NOT NULL;`,
            [instId]
          ),
        ]);

      const staffCountMap = new Map<string, number>();
      staffDesignationCounts.forEach((r) => {
        staffCountMap.set(String(r.designation || '').trim().toLowerCase(), Number(r.cnt || 0));
      });

      const enrichedDesignations = (designations || []).map((d: any) => ({
        ...d,
        staff_count: staffCountMap.get(String(d.name || '').trim().toLowerCase()) || 0,
      }));

      const faculty = (facultyRows || []).map((f: any) => {
        const duties = f.academic_duties && typeof f.academic_duties === 'object' ? f.academic_duties : {};
        const pairs = (classSubjectRows || []).filter((r: any) => r.teacher_id === f.id);
        const homerooms = (classes || []).filter((c: any) => c.homeroom_teacher_id === f.id);
        const dutyClasses: string[] = Array.isArray(duties.classes_taught) ? duties.classes_taught : [];
        const dutySubjects: string[] = Array.isArray(duties.subjectsTaught) ? duties.subjectsTaught : [];

        return {
          id: f.id,
          staff_code: f.staff_code,
          full_name: f.full_name,
          email: f.email,
          designation: f.designation || 'Teacher',
          academic_duties: duties,
          homeroom_classes: homerooms.map((c: any) => ({
            id: c.id,
            label: c.class_label || `${c.class_grade}-${c.section}`,
          })),
          subject_class_pairs: pairs.map((p: any) => ({
            class_id: p.class_id,
            class_label: p.class_label,
            subject_id: p.subject_id,
            subject_name: p.subject_name,
          })),
          duty_classes: dutyClasses,
          duty_subjects: dutySubjects,
        };
      });

      return {
        success: true,
        institution: instRows[0] || tenant,
        subjects: subjects || [],
        designations: enrichedDesignations,
        classes: classes || [],
        faculty,
        timetableConfig: timetableConfigRows[0] || null,
        gradingScales: gradingScales || [],
      };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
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
      const maxMarks = body.default_max_marks == null || body.default_max_marks === '' ? null : Number(body.default_max_marks);
      const passingMarks =
        body.default_passing_marks !== undefined && body.default_passing_marks !== ''
          ? Math.max(0, Number(body.default_passing_marks) || 0)
          : null;
      const isElective = Boolean(body.is_elective);
      const periodsPerWeek = body.periods_per_week == null || body.periods_per_week === '' ? null : Number(body.periods_per_week);
      const applyClassIds: string[] = Array.isArray(body.apply_class_ids)
        ? body.apply_class_ids.filter((id: unknown) => typeof id === 'string' && isValidUUID(id))
        : [];

      if (!name) {
        return NextResponse.json({ success: false, error: 'Subject name is required' }, { status: 400 });
      }

      const existing = await query<{ id: string; is_active: boolean; name: string; code: string }>(
        `SELECT id, is_active, name, code FROM institutional_subjects
         WHERE institution_id = $1 AND (LOWER(TRIM(name)) = LOWER($2) OR (UPPER(TRIM(code)) = UPPER($3) AND $3 <> ''))
         ORDER BY is_active DESC;`,
        [instId, name, rawCode]
      );

      const activeDup = existing.find((r) => r.is_active);
      if (activeDup) {
        return NextResponse.json(
          { success: false, error: `Subject "${name}" or code "${rawCode}" already exists.` },
          { status: 409 }
        );
      }

      // Clean up any leftover soft-deleted rows matching name or code so uq_inst_subject_name never collides
      for (const stale of existing.filter((r) => !r.is_active)) {
        await query(
          `DELETE FROM institutional_class_subjects WHERE subject_id = $1 AND institution_id = $2;`,
          [stale.id, instId]
        );
        await query(
          `DELETE FROM institutional_staff_subjects WHERE subject_id = $1 AND institution_id = $2;`,
          [stale.id, instId]
        );
        await query(
          `DELETE FROM institutional_subjects WHERE id = $1 AND institution_id = $2;`,
          [stale.id, instId]
        );
      }

      let subjectRow: any;
      if (false) {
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

      const maxMarks = body.max_marks != null && body.max_marks !== '' ? Number(body.max_marks) : sub.default_max_marks ?? null;
      const passingMarks =
        body.passing_marks !== undefined && body.passing_marks !== ''
          ? Number(body.passing_marks)
          : sub.default_passing_marks ?? null;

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

    // 4. Update Faculty Class & Subject Assignments
    if (action === 'update_faculty_assignments') {
      const staffId = typeof body.staff_id === 'string' ? body.staff_id.trim() : '';
      if (!staffId || !isValidUUID(staffId)) {
        return NextResponse.json({ success: false, error: 'Valid staff_id is required' }, { status: 400 });
      }

      const staffRes = await query<{ id: string; full_name: string; academic_duties: any }>(
        `SELECT id, full_name, academic_duties FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [staffId, instId]
      );
      if (!staffRes.length) {
        return NextResponse.json({ success: false, error: 'Faculty member not found' }, { status: 404 });
      }

      const classIds: string[] = Array.isArray(body.class_ids)
        ? body.class_ids.filter((id: unknown) => typeof id === 'string' && isValidUUID(id))
        : [];
      const subjectIds: string[] = Array.isArray(body.subject_ids)
        ? body.subject_ids.filter((id: unknown) => typeof id === 'string' && isValidUUID(id))
        : [];
      const pairs: Array<{ class_id: string; subject_id: string }> = Array.isArray(body.class_subject_pairs)
        ? body.class_subject_pairs.filter(
            (p: any) => p && typeof p.class_id === 'string' && isValidUUID(p.class_id) && typeof p.subject_id === 'string' && isValidUUID(p.subject_id)
          )
        : [];

      const [activeClasses, activeSubjects] = await Promise.all([
        query<{ id: string; class_grade: string; section: string; class_label: string | null }>(
          `SELECT id, class_grade, section, class_label FROM institutional_classes WHERE institution_id = $1 AND COALESCE(is_active, true) = true;`,
          [instId]
        ),
        query<{ id: string; name: string; default_max_marks: number | null; default_passing_marks: number | null }>(
          `SELECT id, name, default_max_marks, default_passing_marks FROM institutional_subjects WHERE institution_id = $1 AND is_active = true;`,
          [instId]
        ),
      ]);

      const classLabelMap = new Map(
        activeClasses.map((c) => [c.id, c.class_label || `${c.class_grade}-${c.section}`])
      );
      const subjectObjMap = new Map(activeSubjects.map((s) => [s.id, s]));

      const classesTaught = classIds
        .map((cid) => classLabelMap.get(cid))
        .filter((v): v is string => Boolean(v));
      const subjectsTaught = subjectIds
        .map((sid) => subjectObjMap.get(sid)?.name)
        .filter((v): v is string => Boolean(v));

      const existingDuties =
        staffRes[0].academic_duties && typeof staffRes[0].academic_duties === 'object'
          ? { ...staffRes[0].academic_duties }
          : {};
      const nextDuties = {
        ...existingDuties,
        classes_taught: classesTaught,
        subjectsTaught,
      };

      await query(
        `UPDATE institutional_staff SET academic_duties = $1::jsonb, updated_at = NOW() WHERE id = $2 AND institution_id = $3;`,
        [JSON.stringify(nextDuties), staffId, instId]
      );

      // Sync institutional_class_subjects mappings for this teacher
      await query(
        `UPDATE institutional_class_subjects SET teacher_id = NULL, updated_at = NOW() WHERE institution_id = $1 AND teacher_id = $2;`,
        [instId, staffId]
      );

      const touchedClassIds = new Set<string>();
      for (const pair of pairs) {
        const sub = subjectObjMap.get(pair.subject_id);
        if (!sub || !classLabelMap.has(pair.class_id)) continue;
        await query(
          `INSERT INTO institutional_class_subjects (
             institution_id, class_id, subject_id, teacher_id, max_marks, passing_marks, periods_per_week
           )
           VALUES ($1, $2, $3, $4, $5, $6, 5)
           ON CONFLICT (institution_id, class_id, subject_id)
           DO UPDATE SET teacher_id = $4, updated_at = NOW();`,
          [instId, pair.class_id, pair.subject_id, staffId, sub.default_max_marks ?? 100, sub.default_passing_marks ?? 33]
        );
        touchedClassIds.add(pair.class_id);
      }
      for (const cid of Array.from(touchedClassIds)) {
        await syncClassSubjectsJsonb(instId, cid);
      }

      invalidateCache('api_institution_');
      invalidateCache('api_teacher_');
      invalidateCache('api_mobile_bundle_');

      return NextResponse.json({
        success: true,
        message: `Updated class & subject assignments for ${staffRes[0].full_name}`,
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

    // 4. Save Academic Session & Schedule Defaults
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
        );

        if (existingCfg.length > 0) {
          await query(
            `UPDATE institutional_timetable_configs
             SET working_days = $1::jsonb,
                 saturday_periods = COALESCE($2, saturday_periods),
                 updated_at = NOW()
             WHERE id = $3;`,
            [JSON.stringify(workingDays), saturdayPeriods, existingCfg[0].id]
          );
        } else {
          await query(
            `INSERT INTO institutional_timetable_configs (institution_id, working_days, saturday_periods)
             VALUES ($1, $2::jsonb, $3);`,
            [instId, JSON.stringify(workingDays), saturdayPeriods ?? 4]
          );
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
      );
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
      `DELETE FROM institutional_designations
       WHERE id = $1 AND institution_id = $2;`,
      [designationId, instId]
    );

    invalidateCache('api_institution_');
    return NextResponse.json({ success: true, deleted: true, message: 'Designation permanently deleted' });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete designation' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
