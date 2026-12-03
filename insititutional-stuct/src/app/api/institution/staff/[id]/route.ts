import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = params;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Staff ID is required' }, { status: 400 });
    }

    // Check by staff_code or UUID, prioritizing the caller's institution
    const staffMembers = await query(
      `
      SELECT 
        id, institution_id, staff_code, full_name, email, phone,
        designation, staff_type, department, employment_type,
        to_char(date_joined, 'YYYY-MM-DD') as date_joined_iso,
        to_char(date_joined, 'DD Month YYYY') as date_joined_formatted,
        reporting_to, status, avatar_url, monthly_salary,
        personal_details, employment_details, academic_duties,
        attendance_stats, leave_details, salary_payroll,
        documents, performance, account_access, career_history,
        created_at, updated_at
      FROM institutional_staff
      WHERE staff_code = $1 OR id::text = $1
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

    return NextResponse.json({
      success: true,
      staff: sanitizeRecordAccountAccess(staffMember)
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
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireSuperAdminOrInstitutionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = params;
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
      reporting_to,
      monthly_salary,
      status,
      personal_details,
      academic_duties,
      documents,
      account_access,
    } = body;

    // Fetch existing staff to lock immutable identity fields and merge JSONB payloads cleanly
    let existingPersonal: any = {};
    let existingDuties: any = {};
    const existing = await query(
      `SELECT * FROM institutional_staff
       WHERE staff_code = $1 OR id::text = $1
       ORDER BY CASE WHEN $2::text IS NOT NULL AND institution_id::text = $2::text THEN 0 ELSE 1 END ASC
       LIMIT 1;`,
      [id, auth.actor.tenantId || null]
    );

    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: 'Staff record not found' }, { status: 404 });
    }

    if (!auth.actor.isSuperAdmin && existing[0].institution_id !== auth.actor.tenantId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const targetName = existing[0].full_name || full_name || name;
    const immutablePhone = existing[0].phone || phone;
    const immutableEmail = existing[0].email || email;

    if (existing.length > 0 && existing[0].personal_details) {
      try {
        existingPersonal = typeof existing[0].personal_details === 'string'
          ? JSON.parse(existing[0].personal_details)
          : (existing[0].personal_details || {});
      } catch {}
    }

    if (existing.length > 0 && existing[0].academic_duties) {
      try {
        existingDuties = typeof existing[0].academic_duties === 'string'
          ? JSON.parse(existing[0].academic_duties)
          : (existing[0].academic_duties || {});
      } catch {}
    }

    let mergedPersonal = existingPersonal;
    let existingDocuments: any[] = [];
    let existingAccess: any = {};

    if (Array.isArray(existing[0].documents)) {
      existingDocuments = existing[0].documents;
    } else if (typeof existing[0].documents === 'string') {
      try {
        const parsedDocs = JSON.parse(existing[0].documents);
        if (Array.isArray(parsedDocs)) existingDocuments = parsedDocs;
      } catch {}
    }

    if (existing[0].account_access) {
      try {
        existingAccess =
          typeof existing[0].account_access === 'string'
            ? JSON.parse(existing[0].account_access)
            : existing[0].account_access || {};
      } catch {}
    }

    mergedPersonal = personal_details !== undefined
      ? {
          ...existingPersonal,
          ...(typeof personal_details === 'object' && personal_details !== null ? personal_details : {}),
        }
      : existingPersonal;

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

    let mergedDuties = existingDuties;
    if (academic_duties !== undefined && typeof academic_duties === 'object' && academic_duties !== null) {
      const nextHomeroom = academic_duties.homeroomClass !== undefined
        ? academic_duties.homeroomClass
        : (academic_duties.class_teacher_of !== undefined ? academic_duties.class_teacher_of : existingDuties.homeroomClass);

      const nextSubjects = Array.isArray(academic_duties.subjectsTaught)
        ? academic_duties.subjectsTaught
        : (Array.isArray(academic_duties.subjects) ? academic_duties.subjects : existingDuties.subjectsTaught || existingDuties.subjects || []);

      mergedDuties = {
        ...existingDuties,
        ...academic_duties,
        homeroomClass: nextHomeroom || null,
        class_teacher_of: nextHomeroom || null,
        subjectsTaught: nextSubjects,
        subjects: nextSubjects,
      };
    }

    const finalPersonalString = JSON.stringify(mergedPersonal);
    const finalDutiesString = JSON.stringify(mergedDuties);
    const finalDocumentsString = JSON.stringify(finalDocuments);
    const finalAccessString = JSON.stringify(mergedAccess);

    const updated = await query(
      `
      UPDATE institutional_staff
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        email = COALESCE($3, email),
        designation = COALESCE($4, designation),
        department = COALESCE($5, department),
        reporting_to = COALESCE($6, reporting_to),
        monthly_salary = COALESCE($7, monthly_salary),
        status = COALESCE($8, status),
        personal_details = $9,
        academic_duties = $10::jsonb,
        documents = $11::jsonb,
        account_access = $12::jsonb,
        updated_at = NOW()
      WHERE id = $13 AND institution_id = $14
      RETURNING *;
      `,
      [
        targetName ?? null,
        immutablePhone ?? null,
        immutableEmail ?? null,
        designation ?? null,
        department ?? null,
        reporting_to ?? null,
        monthly_salary ? parseFloat(monthly_salary.toString()) : null,
        status ?? null,
        finalPersonalString,
        finalDutiesString,
        finalDocumentsString,
        finalAccessString,
        existing[0].id,
        existing[0].institution_id,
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

    // Record audit log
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

    return NextResponse.json({
      success: true,
      staff: sanitizeRecordAccountAccess({
        ...updated[0],
        personal_details: mergedPersonal,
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
