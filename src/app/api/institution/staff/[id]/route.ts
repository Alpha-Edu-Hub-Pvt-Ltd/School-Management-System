import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache, invalidateCacheAsync } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';
import { normalizeStaffPortalRole } from '@/lib/auth/portal-roles';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import { isTenantFolderKey } from '@/lib/storage/keys';
import {
  getTeacherSubjectQualifications,
  syncTeacherSubjectQualifications,
} from '@/lib/teacherSubjects';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request, undefined, {
      platformPermission: 'institutions:manage',
    });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Staff ID is required' }, { status: 400 });
    }

    // Check by staff_code or UUID, prioritizing the caller's institution
    const staffMembers = await query(
      `
      SELECT 
        id, institution_id, staff_code, full_name, email, phone,
        designation, staff_type, department, employment_type,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'YYYY-MM-DD') as date_joined_iso,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'FMDD Mon YYYY') as date_joined_formatted,
        reporting_to, status, avatar_url, monthly_salary,
        personal_details, employment_details, academic_duties,
        attendance_stats, leave_details, salary_payroll,
        documents, performance, account_access, career_history,
        created_at, updated_at
      FROM institutional_staff
      WHERE (staff_code = $1 OR id::text = $1)
        AND ($2::text IS NULL OR institution_id::text = $2::text)
      ORDER BY CASE WHEN $2::text IS NOT NULL AND institution_id::text = $2::text THEN 0 ELSE 1 END ASC
      LIMIT 1;
      `,
      [id, auth.actor.tenantId || null]
    );

    if (!staffMembers || staffMembers.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Staff member not found' },
        { status: 404 }
      );
    }

    const staffMember = staffMembers[0];
    if (!auth.actor.isSuperAdmin && staffMember.institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const [instRows, availableClasses, subjectsCatalog, designationsCatalog, qual] = await Promise.all([
      query(
        `SELECT id, name, slug, current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`,
        [staffMember.institution_id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY class_grade ASC, section ASC;`,
        [staffMember.institution_id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, name, code, category FROM institutional_subjects WHERE institution_id = $1 AND is_active = true ORDER BY name ASC;`,
        [staffMember.institution_id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, name, staff_type, department FROM institutional_designations WHERE institution_id = $1 AND is_active = true ORDER BY name ASC;`,
        [staffMember.institution_id]
      ).catch(fallbackOnOptionalError([])),
      getTeacherSubjectQualifications(staffMember.institution_id, staffMember.id, staffMember.academic_duties),
    ]);

    const assignedHomeroom = availableClasses.find((c: any) => c.homeroom_teacher_id === staffMember.id) || null;
    const rawDuties =
      typeof staffMember.academic_duties === 'string'
        ? (() => {
            try { return JSON.parse(staffMember.academic_duties); } catch { return {}; }
          })()
        : (staffMember.academic_duties || {});

    const combinedSubjects = Array.from(new Set([...qual.primary_subjects, ...qual.secondary_subjects]));
    const enrichedDuties = {
      ...rawDuties,
      primary_subjects: qual.primary_subjects,
      secondary_subjects: qual.secondary_subjects,
      subjectsTaught: combinedSubjects.length > 0 ? combinedSubjects : (rawDuties.subjectsTaught || []),
      subjects: combinedSubjects.length > 0 ? combinedSubjects : (rawDuties.subjects || []),
      max_periods_per_week: qual.max_periods_per_week,
      homeroomClassId: assignedHomeroom?.id || rawDuties.homeroomClassId || null,
      homeroomClass: assignedHomeroom
        ? assignedHomeroom.class_label || `${assignedHomeroom.class_grade}-${assignedHomeroom.section}`
        : rawDuties.homeroomClass || rawDuties.class_teacher_of || null,
    };

    return NextResponse.json({
      success: true,
      institution: instRows[0] || null,
      availableClasses,
      subjectsCatalog,
      designationsCatalog,
      staff: sanitizeRecordAccountAccess({
        ...staffMember,
        academic_duties: enrichedDuties,
        primary_subjects: qual.primary_subjects,
        secondary_subjects: qual.secondary_subjects,
        max_periods_per_week: qual.max_periods_per_week,
      }),
    });
  } catch (error: any) {
    console.error('Error fetching staff member profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch staff profile' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request, undefined, {
      platformPermission: 'institutions:manage',
    });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Staff ID is required' }, { status: 400 });
    }

    const body = await request.json();
    const {
      full_name,
      name,
      phone,
      email,
      designation,
      department,
      staff_type,
      portal_role,
      employment_type,
      date_joined,
      reporting_to,
      monthly_salary,
      status,
      personal_details,
      employment_details,
      academic_duties,
      primary_subjects,
      secondary_subjects,
      max_periods_per_week,
      homeroom_class_id,
      documents,
      account_access,
    } = body;

    const existing = await query(
      `SELECT * FROM institutional_staff
       WHERE (staff_code = $1 OR id::text = $1)
        AND ($2::text IS NULL OR institution_id::text = $2::text)
       ORDER BY CASE WHEN $2::text IS NOT NULL AND institution_id::text = $2::text THEN 0 ELSE 1 END ASC
       LIMIT 1;`,
      [id, auth.actor.tenantId || null]
    );

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Staff record not found' }, { status: 404 });
    }

    const current = existing[0];
    if (!auth.actor.isSuperAdmin && current.institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const targetName = (full_name ?? name ?? current.full_name)?.trim() || current.full_name;
    const nextPhone = phone !== undefined ? String(phone).trim() : current.phone;
    const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : current.email;

    let existingPersonal: any = {};
    if (current.personal_details) {
      try {
        existingPersonal = typeof current.personal_details === 'string'
          ? JSON.parse(current.personal_details)
          : (current.personal_details || {});
      } catch {}
    }

    let existingEmployment: any = {};
    if (current.employment_details) {
      try {
        existingEmployment = typeof current.employment_details === 'string'
          ? JSON.parse(current.employment_details)
          : (current.employment_details || {});
      } catch {}
    }

    let existingDuties: any = {};
    if (current.academic_duties) {
      try {
        existingDuties = typeof current.academic_duties === 'string'
          ? JSON.parse(current.academic_duties)
          : (current.academic_duties || {});
      } catch {}
    }

    let existingDocuments: any[] = [];
    if (Array.isArray(current.documents)) {
      existingDocuments = current.documents;
    } else if (typeof current.documents === 'string') {
      try {
        const parsedDocs = JSON.parse(current.documents);
        if (Array.isArray(parsedDocs)) existingDocuments = parsedDocs;
      } catch {}
    }

    let existingAccess: any = {};
    if (current.account_access) {
      try {
        existingAccess =
          typeof current.account_access === 'string'
            ? JSON.parse(current.account_access)
            : current.account_access || {};
      } catch {}
    }

    const mergedPersonal = personal_details !== undefined
      ? {
          ...existingPersonal,
          ...(typeof personal_details === 'object' && personal_details !== null ? personal_details : {}),
        }
      : existingPersonal;

    const mergedEmployment = employment_details !== undefined
      ? {
          ...existingEmployment,
          ...(typeof employment_details === 'object' && employment_details !== null ? employment_details : {}),
        }
      : existingEmployment;
    // R2 keys must stay inside this school's documents folder; legacy links are left as they are
    if (Array.isArray(documents)) {
      for (const d of documents) {
        const ref = typeof d?.file_url === 'string' ? d.file_url.trim() : '';
        if (ref.startsWith('institutions/') && !isTenantFolderKey(ref, String(current.institution_id), 'documents')) {
          return NextResponse.json(
            { success: false, error: 'Invalid document storage key.' },
            { status: 400 }
          );
        }
      }
    }

    const finalDocuments = Array.isArray(documents) ? documents : existingDocuments;

    let mergedAccess = existingAccess;
    if (account_access !== undefined && typeof account_access === 'object' && account_access !== null) {
      mergedAccess = {
        ...existingAccess,
        ...(account_access.assigned_role !== undefined ? { assigned_role: String(account_access.assigned_role) } : {}),
        ...(account_access.portal_status !== undefined ? { portal_status: String(account_access.portal_status) } : {}),
        ...(account_access.two_factor_auth !== undefined ? { two_factor_auth: String(account_access.two_factor_auth) } : {}),
        ...(Array.isArray(account_access.permissions) ? { permissions: account_access.permissions } : {}),
      };
    }

    let mergedDuties = { ...existingDuties };
    if (academic_duties !== undefined && typeof academic_duties === 'object' && academic_duties !== null) {
      mergedDuties = {
        ...mergedDuties,
        ...academic_duties,
      };
    }

    // Optional homeroom class allocation update
    if (homeroom_class_id !== undefined) {
      if (homeroom_class_id && isValidUUID(homeroom_class_id)) {
        const clsRows = await query(
          `SELECT id, class_grade, section, class_label, homeroom_teacher_id
           FROM institutional_classes
           WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [homeroom_class_id, current.institution_id]
        );
        if (!clsRows[0]) {
          return NextResponse.json({ success: false, error: 'Selected homeroom class not found.' }, { status: 404 });
        }
        if (clsRows[0].homeroom_teacher_id && clsRows[0].homeroom_teacher_id !== current.id) {
          return NextResponse.json(
            { success: false, error: `${clsRows[0].class_label || `${clsRows[0].class_grade}-${clsRows[0].section}`} already has another homeroom teacher assigned.` },
            { status: 409 }
          );
        }
        await query(
          `UPDATE institutional_classes SET homeroom_teacher_id = NULL, updated_at = NOW()
           WHERE institution_id = $1 AND homeroom_teacher_id = $2 AND id <> $3;`,
          [current.institution_id, current.id, homeroom_class_id]
        );
        await query(
          `UPDATE institutional_classes SET homeroom_teacher_id = $1, updated_at = NOW()
           WHERE institution_id = $2 AND id = $3;`,
          [current.id, current.institution_id, homeroom_class_id]
        );
        const hLabel = clsRows[0].class_label || `${clsRows[0].class_grade}-${clsRows[0].section}`;
        mergedDuties.homeroomClassId = clsRows[0].id;
        mergedDuties.homeroomClass = hLabel;
        mergedDuties.class_teacher_of = hLabel;
      } else {
        await query(
          `UPDATE institutional_classes SET homeroom_teacher_id = NULL, updated_at = NOW()
           WHERE institution_id = $1 AND homeroom_teacher_id = $2;`,
          [current.institution_id, current.id]
        );
        mergedDuties.homeroomClassId = null;
        mergedDuties.homeroomClass = null;
        mergedDuties.class_teacher_of = null;
      }
      invalidateCache('api_institution_classes_');
    }

    // Optional primary & secondary subjects matrix sync
    const hasSubjectPayload =
      primary_subjects !== undefined ||
      secondary_subjects !== undefined ||
      academic_duties?.primary_subjects !== undefined ||
      academic_duties?.secondary_subjects !== undefined ||
      max_periods_per_week !== undefined;

    if (hasSubjectPayload) {
      const synced = await syncTeacherSubjectQualifications(current.institution_id, current.id, {
        primary_subjects: primary_subjects ?? academic_duties?.primary_subjects ?? mergedDuties.primary_subjects ?? [],
        secondary_subjects: secondary_subjects ?? academic_duties?.secondary_subjects ?? mergedDuties.secondary_subjects ?? [],
        max_periods_per_week: max_periods_per_week ?? academic_duties?.max_periods_per_week ?? mergedDuties.max_periods_per_week ?? 30,
      });
      const combined = Array.from(new Set([...synced.primary_subjects, ...synced.secondary_subjects]));
      mergedDuties.primary_subjects = synced.primary_subjects;
      mergedDuties.secondary_subjects = synced.secondary_subjects;
      mergedDuties.subjectsTaught = combined;
      mergedDuties.subjects = combined;
      mergedDuties.max_periods_per_week = synced.max_periods_per_week;
    }

    const nextPortalRole =
      portal_role !== undefined || staff_type !== undefined
        ? normalizeStaffPortalRole(portal_role ?? current.portal_role, staff_type ?? current.staff_type, designation ?? current.designation)
        : null;

    const updated = await query(
      `
      UPDATE institutional_staff
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        email = COALESCE($3, email),
        designation = COALESCE($4, designation),
        department = COALESCE($5, department),
        staff_type = COALESCE($6, staff_type),
        portal_role = COALESCE($19, portal_role),
        employment_type = COALESCE($7, employment_type),
        date_joined = COALESCE($8::date, date_joined),
        reporting_to = COALESCE($9, reporting_to),
        monthly_salary = COALESCE($10, monthly_salary),
        status = COALESCE($11, status),
        personal_details = $12::jsonb,
        employment_details = $13::jsonb,
        academic_duties = $14::jsonb,
        documents = $15::jsonb,
        account_access = $16::jsonb,
        updated_at = NOW()
      WHERE id = $17 AND institution_id = $18
      RETURNING *,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'YYYY-MM-DD') as date_joined_iso,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'FMDD Mon YYYY') as date_joined_formatted;
      `,
      [
        targetName ?? null,
        nextPhone ?? null,
        nextEmail ?? null,
        designation ?? null,
        department ?? null,
        staff_type ?? null,
        employment_type ?? null,
        date_joined ? String(date_joined).slice(0, 10) : null,
        reporting_to ?? null,
        monthly_salary !== undefined && monthly_salary !== '' ? parseFloat(monthly_salary.toString()) : null,
        status ?? null,
        JSON.stringify(mergedPersonal),
        JSON.stringify(mergedEmployment),
        JSON.stringify(mergedDuties),
        JSON.stringify(finalDocuments),
        JSON.stringify(mergedAccess),
        current.id,
        current.institution_id,
        nextPortalRole,
      ]
    );

    if (!updated || updated.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Staff member not found' },
        { status: 404 }
      );
    }

    invalidateCache('api_institution_staff_');
    invalidateCache('api_institution_timetable_');
    invalidateCache('api_institution_exams_');
    invalidateCache('api_teacher_');
    await invalidateCacheAsync('api_mobile_bundle_faculty_');

    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'FACULTY_PROFILE_UPDATED', $3, $4, $5, 'info', NOW());`,
        [
          auth.actor.isSuperAdmin ? 'Super Administrator' : 'Institutional Administrator',
          auth.actor.email,
          `Faculty: ${updated[0].full_name}`,
          updated[0].id,
          `Faculty dossier updated for ${updated[0].full_name} (${updated[0].staff_code || 'Staff'})`,
        ]
      );
    } catch {}

    const qual = await getTeacherSubjectQualifications(current.institution_id, current.id, mergedDuties);

    return NextResponse.json({
      success: true,
      staff: sanitizeRecordAccountAccess({
        ...updated[0],
        personal_details: mergedPersonal,
        employment_details: mergedEmployment,
        academic_duties: mergedDuties,
        primary_subjects: qual.primary_subjects,
        secondary_subjects: qual.secondary_subjects,
        max_periods_per_week: qual.max_periods_per_week,
      }),
    });
  } catch (error: any) {
    console.error('Error updating staff member:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update staff member' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
