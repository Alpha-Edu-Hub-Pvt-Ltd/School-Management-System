import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  formatTeacherUsername,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';
import { syncTeacherSubjectQualifications } from '@/lib/teacherSubjects';
import { formatStaffCode, getNextGlobalStaffSequence } from '@/lib/staffCodes';
import { resolveEffectivePermissions } from '@/lib/auth/permissions';
import {
  buildInviteUrl,
  createInvitationToken,
  findDisallowedPermissionsForTenant,
  generateDepartmentLoginId,
  isWorkspaceEnabledForTenant,
} from '@/lib/auth/staff-login';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === '1';
    const cacheKey = `api_institution_staff_${instId}`;
    const cached = forceRefresh ? null : await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const [staffMembers, designedSubRows, classSubjectRows, classJsonbRows, designationCatalogRows, nextSeq] = await Promise.all([
      query(
        `
        SELECT 
          s.id, s.staff_code, s.full_name, s.email, s.phone, s.designation,
          s.staff_type, s.department, s.employment_type, s.date_joined,
          s.reporting_to, s.status, s.avatar_url, s.monthly_salary,
          s.academic_duties, s.attendance_stats, s.leave_details, s.account_access,
          s.created_at
        FROM institutional_staff s
        WHERE s.institution_id = $1
        ORDER BY s.created_at ASC;
        `,
        [instId]
      ),
      query<{ name: string }>(
        `SELECT DISTINCT TRIM(name) AS name
         FROM institutional_subjects
         WHERE institution_id = $1 AND is_active = true AND TRIM(COALESCE(name, '')) <> ''
         ORDER BY name ASC;`,
        [instId]
      ),
      query<{ name: string }>(
        `SELECT DISTINCT TRIM(s.name) AS name
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         JOIN institutional_classes c ON c.id = cs.class_id
         WHERE cs.institution_id = $1 AND s.is_active = true AND COALESCE(c.is_active, true) = true
         ORDER BY name ASC;`,
        [instId]
      ),
      query<{ subjects: unknown }>(
        `SELECT subjects FROM institutional_classes
         WHERE institution_id = $1 AND COALESCE(is_active, true) = true;`,
        [instId]
      ),
      query<{ id: string; name: string; staff_type: string | null; department: string | null }>(
        `SELECT id, TRIM(name) AS name, staff_type, department
         FROM institutional_designations
         WHERE institution_id = $1 AND is_active = true AND TRIM(COALESCE(name, '')) <> ''
         ORDER BY name ASC;`,
        [instId]
      ),
      getNextGlobalStaffSequence(),
    ]);

    const subjectSet = new Map<string, string>();
    const addSubject = (raw?: unknown) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!subjectSet.has(key)) subjectSet.set(key, clean);
    };
    designedSubRows.forEach((r) => addSubject(r.name));
    classSubjectRows.forEach((r) => addSubject(r.name));
    classJsonbRows.forEach((r) => {
      if (Array.isArray(r.subjects)) r.subjects.forEach(addSubject);
    });
    staffMembers.forEach((s: any) => {
      if (s.department && String(s.department).trim().toLowerCase() !== 'general') {
        addSubject(s.department);
      }
    });
    const designedSubjects = Array.from(subjectSet.values()).sort((a, b) => a.localeCompare(b));

    const designationSet = new Map<string, string>();
    const addDesignation = (raw?: unknown) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!designationSet.has(key)) designationSet.set(key, clean);
    };
    designationCatalogRows.forEach((d) => addDesignation(d.name));
    staffMembers.forEach((s: any) => addDesignation(s.designation));
    const designedDesignations = Array.from(designationSet.values()).sort((a, b) => a.localeCompare(b));

    const nextStaffCode = formatStaffCode(nextSeq);

    // Aggregate metrics
    const totalFaculty = staffMembers.length;
    const teachingStaff = staffMembers.filter((s: any) => s.staff_type === 'Teacher').length;
    const adminSupport = staffMembers.filter((s: any) => s.staff_type !== 'Teacher').length;
    const presentToday = staffMembers.filter((s: any) => s.status === 'active').length;

    const safeStaff = staffMembers.map(sanitizeRecordAccountAccess);

    const payload = {
      success: true,
      institution: tenant,
      staff: safeStaff,
      designedSubjects,
      designedDesignations,
      designationsCatalog: designationCatalogRows,
      nextStaffCode,
      stats: {
        totalFaculty,
        teachingStaff,
        adminSupport,
        presentToday,
      },
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching staff list:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch staff' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const body = await request.json();
    const {
      full_name,
      email, // Personal Gmail
      phone,
      designation = 'Teacher',
      staff_type = 'Teacher',
      department = 'General',
      employment_type = 'Full-time',
      monthly_salary = 45000,
      reporting_to = 'Principal',
      registration_number,
      dob = null,
      gender = null,
      blood_group = null,
      emergency_contact = null,
      address = null,
      qualifications = null,
      experience_years = null,
      date_joined = null,
      homeroom_class_id = null,
      primary_subjects = [],
      secondary_subjects = [],
      max_periods_per_week = 30,
      department_slug = null,
      role_id = null,
      permission_codes = [],
      invite_mode = null,
    } = body;

    const isDepartmentInviteFlow = Boolean(department_slug || role_id || invite_mode === 'invite_link');
    const normalizedEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : '';

    if (!full_name?.trim()) {
      return NextResponse.json({ success: false, error: 'Full name is required.' }, { status: 400 });
    }
    if (!isDepartmentInviteFlow && (!normalizedEmail || !phone?.trim())) {
      return NextResponse.json(
        { success: false, error: 'Full name, email, and phone are required.' },
        { status: 400 }
      );
    }
    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ success: false, error: 'Please provide a valid email address.' }, { status: 400 });
    }

    // Enforce tenant module boundaries when assigning roles or granular permissions during creation
    let selectedRoleRow: { id: string; slug: string; workspace_key: string | null; department_id: string | null } | null = null;
    if (isDepartmentInviteFlow) {
      const ctx = await resolveEffectivePermissions(auth.actor);
      if (role_id && isValidUUID(String(role_id))) {
        const rRows = await query<{ id: string; slug: string; workspace_key: string | null; department_id: string | null }>(
          `SELECT id, slug, workspace_key, department_id FROM roles
            WHERE id = $1::uuid AND is_active = TRUE AND (institution_id IS NULL OR institution_id = $2::uuid)
            LIMIT 1;`,
          [String(role_id), instId]
        );
        if (!rRows.length) {
          return NextResponse.json({ success: false, error: 'Selected role not found for this institution.' }, { status: 400 });
        }
        selectedRoleRow = rRows[0];
        if (['super_admin', 'institution_admin'].includes(selectedRoleRow.slug)) {
          return NextResponse.json({ success: false, error: 'Cannot assign super_admin or institution_admin role.' }, { status: 403 });
        }
        if (!auth.actor.isSuperAdmin && !isWorkspaceEnabledForTenant(selectedRoleRow.workspace_key, ctx.enabledModules)) {
          return NextResponse.json(
            {
              success: false,
              code: 'MODULE_DISABLED',
              error: `Cannot assign "${selectedRoleRow.slug}" because its module is disabled by Super Admin.`,
            },
            { status: 403 }
          );
        }
      }
      if (Array.isArray(permission_codes) && permission_codes.length > 0 && !auth.actor.isSuperAdmin) {
        const cleanCodes = permission_codes.filter((c: unknown): c is string => typeof c === 'string');
        const violations = findDisallowedPermissionsForTenant(cleanCodes, ctx.enabledModules);
        if (violations.length > 0) {
          return NextResponse.json(
            {
              success: false,
              code: violations[0].reason === 'reserved' ? 'FORBIDDEN_PERMISSION' : 'MODULE_DISABLED',
              error: `Cannot grant permissions outside authority or for disabled modules: ${violations.map((v) => v.code).join(', ')}`,
            },
            { status: 403 }
          );
        }
      }
    }

    let homeroomClass: { id: string; class_grade: string; section: string; class_label: string | null; room_number: string | null; homeroom_teacher_id: string | null } | null = null;
    if (homeroom_class_id && isValidUUID(homeroom_class_id)) {
      const clsRows = await query(
        `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
         FROM institutional_classes
         WHERE id = $1 AND institution_id = $2
         LIMIT 1;`,
        [homeroom_class_id, instId]
      );
      if (!clsRows[0]) {
        return NextResponse.json(
          { success: false, error: 'Selected homeroom class was not found for this institution.' },
          { status: 400 }
        );
      }
      if (clsRows[0].homeroom_teacher_id) {
        return NextResponse.json(
          { success: false, error: `${clsRows[0].class_label || `${clsRows[0].class_grade} - ${clsRows[0].section}`} already has a homeroom teacher assigned.` },
          { status: 409 }
        );
      }
      homeroomClass = clsRows[0];
    }

    // Determine globally unique registration number (staff_code) and login ID
    const manualStaffCode = (registration_number || '').trim();
    let seq = manualStaffCode ? 0 : await getNextGlobalStaffSequence();
    let staff_code = manualStaffCode || formatStaffCode(seq);
    let login_username = isDepartmentInviteFlow
      ? generateDepartmentLoginId({
          sequence: seq || Math.floor(100 + Math.random() * 900),
          department: String(department_slug || selectedRoleRow?.workspace_key || department || 'staff'),
          institutionName: tenant.name,
          institutionSlug: tenant.slug,
        })
      : formatTeacherUsername(staff_code);

    // Generate secure random password (or placeholder + 48h hashed invite link)
    const rawPassword = isDepartmentInviteFlow ? generateRandomPassword(24) : (body.password || generateRandomPassword(10));
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const invite = isDepartmentInviteFlow ? createInvitationToken(48) : null;

    const account_access: Record<string, any> = {
      login_username,
      password_hash: passwordHash,
      must_change_password: true,
      ...(invite
        ? {
            invite_token_hash: invite.tokenHash,
            invite_expires_at: invite.expiresAt,
            invite_mode: 'invite_link',
          }
        : {}),
      credentials_dispatched: false,
      email_dispatched: false,
      email_dispatched_at: null,
      email_status: normalizedEmail ? 'pending' : 'login_id_only',
      created_at: new Date().toISOString(),
    };

    const personalDetails: Record<string, any> = {
      ...(dob ? { dob } : {}),
      ...(gender ? { gender } : {}),
      ...(blood_group ? { blood_group } : {}),
      ...(emergency_contact ? { emergency_contact } : {}),
      ...(address ? { address } : {}),
    };

    const employmentDetails: Record<string, any> = {
      ...(qualifications ? { qualifications } : {}),
      ...(experience_years ? { experience_years } : {}),
    };

    const academicDuties: Record<string, any> = {
      ...(homeroomClass
        ? {
            homeroomClassId: homeroomClass.id,
            homeroomClass: homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
            class_teacher_of: homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
            roomNumber: homeroomClass.room_number || null,
          }
        : {}),
    };

    let res: any[] = [];
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        res = await query(
          `
          INSERT INTO institutional_staff (
            institution_id, staff_code, full_name, email, phone, designation,
            staff_type, department, employment_type, reporting_to, monthly_salary,
            date_joined, personal_details, employment_details, academic_duties,
            account_access, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::date, CURRENT_DATE), $13::jsonb, $14::jsonb, $15::jsonb, $16, 'active')
          RETURNING *;
          `,
          [
            instId,
            staff_code,
            full_name,
            normalizedEmail,
            phone.trim(),
            designation || 'Teacher',
            staff_type,
            department || 'General',
            employment_type,
            reporting_to,
            monthly_salary,
            date_joined || null,
            JSON.stringify(personalDetails),
            JSON.stringify(employmentDetails),
            JSON.stringify(academicDuties),
            JSON.stringify(account_access),
          ]
        );
        break;
      } catch (err: any) {
        if (err?.code === '23505' && !manualStaffCode && attempt < 4) {
          seq = Math.max(seq + 1, await getNextGlobalStaffSequence());
          staff_code = formatStaffCode(seq);
          login_username = formatTeacherUsername(staff_code);
          account_access.login_username = login_username;
          continue;
        }
        if (err?.code === '23505') {
          return NextResponse.json(
            { success: false, error: `Staff code "${staff_code}" is already registered. Leave blank to auto-assign a unique code.` },
            { status: 409 }
          );
        }
        throw err;
      }
    }

    const insertedStaff = res[0];

    if ((Array.isArray(primary_subjects) && primary_subjects.length > 0) || (Array.isArray(secondary_subjects) && secondary_subjects.length > 0)) {
      const synced = await syncTeacherSubjectQualifications(instId, insertedStaff.id, {
        primary_subjects,
        secondary_subjects,
        max_periods_per_week,
      });
      const combinedSubjects = Array.from(new Set([...synced.primary_subjects, ...synced.secondary_subjects]));
      const nextDuties = {
        ...academicDuties,
        primary_subjects: synced.primary_subjects,
        secondary_subjects: synced.secondary_subjects,
        subjectsTaught: combinedSubjects,
        subjects: combinedSubjects,
        max_periods_per_week: synced.max_periods_per_week,
      };
      await query(
        `UPDATE institutional_staff SET academic_duties = $1::jsonb WHERE id = $2 AND institution_id = $3;`,
        [JSON.stringify(nextDuties), insertedStaff.id, instId]
      ).catch(() => {});
      insertedStaff.academic_duties = nextDuties;
    }

    if (homeroomClass) {
      await query(
        `UPDATE institutional_classes
         SET homeroom_teacher_id = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [insertedStaff.id, homeroomClass.id, instId]
      );
      invalidateCache('api_institution_classes_');
    }

    // Update staff_count in institutions
    await query(
      `UPDATE institutions 
       SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
       WHERE id = $1;`,
      [instId]
    );

    // Persist initial department role assignment & explicit action permissions when created via Staff Access
    if (selectedRoleRow) {
      await query(
        `INSERT INTO staff_role_assignments
           (institution_id, staff_id, role_id, department_id, is_primary, is_active, assigned_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, TRUE, TRUE, $5)
         ON CONFLICT (institution_id, staff_id, role_id) DO UPDATE
           SET is_primary = TRUE, is_active = TRUE, updated_at = NOW();`,
        [instId, insertedStaff.id, selectedRoleRow.id, selectedRoleRow.department_id, auth.actor.userId]
      ).catch(() => {});
    }

    if (isDepartmentInviteFlow && Array.isArray(permission_codes) && permission_codes.length > 0) {
      for (const rawCode of permission_codes) {
        const code = typeof rawCode === 'string' ? rawCode.trim() : '';
        if (!code) continue;
        await query(
          `INSERT INTO staff_permission_overrides
             (institution_id, staff_id, permission_id, effect, reason, granted_by)
           SELECT $1::uuid, $2::uuid, p.id, 'allow', 'Initial staff creation', $3
             FROM permissions p WHERE p.code = $4
           ON CONFLICT (institution_id, staff_id, permission_id) DO UPDATE
             SET effect = 'allow', granted_by = EXCLUDED.granted_by;`,
          [instId, insertedStaff.id, auth.actor.userId, code]
        ).catch(() => {});
      }
    }

    // Send credentials via SMTP only when a real personal email is provided and not invite-link-only
    let emailResult: { success: boolean; message: string } = {
      success: false,
      message: isDepartmentInviteFlow ? 'invite_link_generated' : 'no_email_provided',
    };
    if (normalizedEmail && !isDepartmentInviteFlow) {
      emailResult = await sendFacultyOnboardingEmail({
        toName: full_name,
        toEmail: normalizedEmail,
        username: login_username,
        password: rawPassword,
        registrationNumber: staff_code,
        institutionName: tenant.name,
        designation,
        department,
      });

      if (emailResult.success) {
        account_access.credentials_dispatched = true;
        account_access.email_dispatched = true;
        account_access.email_dispatched_at = new Date().toISOString();
        account_access.email_status = 'delivered';
      } else {
        account_access.email_status = emailResult.message;
      }
      await query(
        `UPDATE institutional_staff SET account_access = $1 WHERE id = $2;`,
        [JSON.stringify(account_access), insertedStaff.id]
      );
    }

    const reqOrigin =
      request.headers.get('x-forwarded-host') || request.headers.get('host')
        ? `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('x-forwarded-host') || request.headers.get('host')}`
        : process.env.NEXT_PUBLIC_APP_URL || 'https://alphaeduhub.in';
    const inviteUrl = invite ? buildInviteUrl(reqOrigin, invite.rawToken, 'staff') : null;

    await logInstitutionAudit({
      institutionId: instId,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'rbac',
      action: 'STAFF_ACCOUNT_CREATED',
      entity: 'institutional_staff',
      entityId: insertedStaff.id,
      details: `Created staff account "${full_name}" (loginId=${login_username}${selectedRoleRow ? `, role=${selectedRoleRow.slug}` : ''})`,
      metadata: { loginId: login_username, role: selectedRoleRow?.slug || null, hasInviteLink: Boolean(invite) },
    });

    // Invalidate staff, classes, institution, and dashboard caches
    invalidateCache('api_institution_staff_');
    invalidateCache('api_institution_classes_');
    invalidateCache('api_institution_data_');
    invalidateCache('api_dashboard');
    invalidateCache('api_mobile_bundle_faculty_');

    return NextResponse.json({
      success: true,
      loginId: login_username,
      ...(inviteUrl ? { inviteUrl, inviteExpiresAt: invite?.expiresAt } : {}),
      staff: sanitizeRecordAccountAccess({ ...insertedStaff, account_access }),
      credentials: {
        username: login_username,
        ...(isDepartmentInviteFlow ? {} : { temporary_password: rawPassword }),
        registration_number: staff_code,
        email_dispatched: emailResult.success,
        email_status: emailResult.message,
      },
    });
  } catch (error: any) {
    console.error('Error creating staff:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
