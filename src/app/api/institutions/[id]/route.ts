import { publicInstitution, publicInstitutionMetadata } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireRootOwner, requireSuperAdmin, requireSuperAdminOrInstitutionAdmin } from '@/lib/auth/guards';
import { isRootOwnerEmail } from '@/lib/auth/superadmin';
import { isTenantFolderKey } from '@/lib/storage/keys';
import { normalizeCampusTag } from '@/lib/campus-login-id';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
    }
    const res = await query('SELECT * FROM institutions WHERE id = $1', [id]);
    if (!res.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, institution: publicInstitution(res[0]) });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error fetching institution' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await requireSuperAdminOrInstitutionAdmin(request, id, {
      platformPermission: 'institutions:manage',
    });
    if (!auth.ok) return auth.response;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
    }

    const body = await request.json();

    // Prevent non-Super Admins from altering plan, billing, capacity, lifecycle status, branding, or features
    if (!auth.actor.isSuperAdmin) {
      const restrictedFields = [
        'plan_id',
        'max_student_capacity',
        'max_staff_capacity',
        'monthly_fee',
        'per_student_fee',
        'base_fee',
        'payment_status',
        'next_due_date',
        'billing_cycle',
        'status',
        'features',
        'app_display_name',
        'primary_color',
        'teacher_primary_color',
        'logo_url',
        'tagline',
      ];
      if (restrictedFields.some((f) => body[f] !== undefined)) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Forbidden: Only Super Admin may modify billing, plan, capacity, status, branding, or feature flags.',
          },
          { status: 403 }
        );
      }
    }

    // Restrict subscription pricing tier & fee overrides strictly to Root Owner
    if (!isRootOwnerEmail(auth.actor.email)) {
      const rootFinancialFields = ['plan_id', 'monthly_fee', 'per_student_fee', 'base_fee', 'billing_cycle'];
      if (rootFinancialFields.some((f) => body[f] !== undefined)) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only Root Owner may modify subscription pricing tiers or fees.' },
          { status: 403 }
        );
      }
    }

    const {
      name,
      nickname,
      app_display_name,
      location,
      city,
      state,
      contact_email,
      contact_phone,
      plan_id,
      max_student_capacity,
      max_staff_capacity,
      monthly_fee,
      per_student_fee,
      base_fee,
      payment_status,
      next_due_date,
      billing_cycle,
      status,
      notes,
      affiliation,
      website,
      address,
      admin_name,
      admin_email,
      admin_phone,
      admin_designation,
      academic_levels,
      logo_key,
      primary_color,
      teacher_primary_color,
      logo_url,
      tagline,
      features,
    } = body;

    // A logo key must point inside this institution's own logos folder
    if (logo_key !== undefined && logo_key !== null && logo_key !== '') {
      if (typeof logo_key !== 'string' || !isTenantFolderKey(logo_key, id, 'logos')) {
        return NextResponse.json(
          { success: false, error: 'Invalid logo storage key.' },
          { status: 400 }
        );
      }
    }

    // Fetch existing institution to merge notes cleanly
    let existingNotes: any = {};
    const existing = await query('SELECT * FROM institutions WHERE id = $1 LIMIT 1;', [id]);
    if (existing.length > 0 && existing[0].notes) {
      try {
        existingNotes = typeof existing[0].notes === 'string'
          ? JSON.parse(existing[0].notes)
          : (existing[0].notes || {});
      } catch {}
    }

    // Merge notes payload
    const incomingNotes = publicInstitutionMetadata(notes);
    const mergedNotes = {
      ...existingNotes,
      ...incomingNotes,
      ...(affiliation !== undefined ? { affiliation } : {}),
      ...(website !== undefined ? { website } : {}),
      ...(address !== undefined ? { address } : {}),
      ...(admin_name !== undefined ? { admin_name } : {}),
      ...(admin_email !== undefined ? { admin_email } : {}),
      ...(admin_phone !== undefined ? { admin_phone } : {}),
      ...(admin_designation !== undefined ? { admin_designation } : {}),
      ...(academic_levels !== undefined ? { academic_levels } : {}),
      ...(logo_key !== undefined ? { logo_key: logo_key || '' } : {}),
    };

    const finalNotesString = JSON.stringify(mergedNotes);
    const normalizedAppDisplayName = app_display_name !== undefined
      ? (String(app_display_name).trim() || null)
      : undefined;
    const normalizedPrimaryColor = primary_color !== undefined
      ? (String(primary_color).trim() || null)
      : undefined;
    const normalizedTeacherPrimaryColor = teacher_primary_color !== undefined
      ? (String(teacher_primary_color).trim() || null)
      : undefined;
    const normalizedLogoUrl = logo_url !== undefined
      ? (String(logo_url).trim() || null)
      : undefined;
    const normalizedTagline = tagline !== undefined
      ? (String(tagline).trim() || null)
      : undefined;
    const normalizedNickname = nickname !== undefined
      ? (normalizeCampusTag(nickname) || null)
      : undefined;

    if (normalizedNickname) {
      const conflict = await query(
        `SELECT id FROM institutions WHERE LOWER(TRIM(COALESCE(nickname, ''))) = $1 AND id <> $2 LIMIT 1;`,
        [normalizedNickname, id]
      );
      if (conflict.length > 0) {
        return NextResponse.json(
          { success: false, error: `Campus nickname "${normalizedNickname}" is already in use by another institution.` },
          { status: 409 }
        );
      }
    }

    const normalizedFeatures =
      features !== undefined && features !== null && typeof features === 'object' && !Array.isArray(features)
        ? features
        : undefined;

    const res = await query(
      `
      UPDATE institutions
      SET 
        name = COALESCE($1, name),
        nickname = CASE WHEN $31::boolean THEN $32 ELSE nickname END,
        app_display_name = CASE WHEN $19::boolean THEN $20 ELSE app_display_name END,
        primary_color = CASE WHEN $21::boolean THEN $22 ELSE primary_color END,
        teacher_primary_color = CASE WHEN $23::boolean THEN $24 ELSE teacher_primary_color END,
        logo_url = CASE WHEN $25::boolean THEN $26 ELSE logo_url END,
        tagline = CASE WHEN $27::boolean THEN $28 ELSE tagline END,
        features = CASE WHEN $29::boolean THEN COALESCE(features, '{}'::jsonb) || $30::jsonb ELSE features END,
        location = COALESCE($2, location),
        city = COALESCE($3, city),
        state = COALESCE($4, state),
        contact_email = COALESCE($5, contact_email),
        contact_phone = COALESCE($6, contact_phone),
        plan_id = COALESCE($7, plan_id),
        max_student_capacity = COALESCE($8, max_student_capacity),
        max_staff_capacity = COALESCE($9, max_staff_capacity),
        notes = $10,
        monthly_fee = COALESCE($11, monthly_fee),
        per_student_fee = COALESCE($12, per_student_fee),
        base_fee = COALESCE($13, base_fee),
        payment_status = COALESCE($14, payment_status),
        next_due_date = COALESCE($15, next_due_date),
        billing_cycle = COALESCE($16, billing_cycle),
        status = COALESCE($17, status),
        updated_at = NOW()
      WHERE id = $18
      RETURNING *;
    `,
      [
        name ?? null,
        location ?? null,
        city ?? null,
        state ?? null,
        contact_email ?? null,
        contact_phone ?? null,
        plan_id ?? null,
        max_student_capacity !== undefined ? parseInt(max_student_capacity.toString(), 10) : null,
        max_staff_capacity !== undefined ? parseInt(max_staff_capacity.toString(), 10) : null,
        finalNotesString,
        monthly_fee !== undefined ? parseFloat(monthly_fee.toString()) : null,
        per_student_fee !== undefined ? parseFloat(per_student_fee.toString()) : null,
        base_fee !== undefined ? parseFloat(base_fee.toString()) : null,
        payment_status ?? null,
        next_due_date ? new Date(next_due_date).toISOString().split('T')[0] : null,
        billing_cycle ?? null,
        status ?? null,
        id,
        app_display_name !== undefined,
        normalizedAppDisplayName ?? null,
        primary_color !== undefined,
        normalizedPrimaryColor ?? null,
        teacher_primary_color !== undefined,
        normalizedTeacherPrimaryColor ?? null,
        logo_url !== undefined,
        normalizedLogoUrl ?? null,
        tagline !== undefined,
        normalizedTagline ?? null,
        normalizedFeatures !== undefined,
        JSON.stringify(normalizedFeatures ?? {}),
        nickname !== undefined,
        normalizedNickname ?? null,
      ]
    );

    // Record audit event
    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'INSTITUTION_PROFILE_UPDATED', $3, $4, $5, 'info', NOW());`,
        [
          mergedNotes.admin_name || res[0]?.name || 'Administrator',
          mergedNotes.admin_email || res[0]?.contact_email || 'admin@school',
          res[0]?.name || 'Campus Profile',
          id,
          `Campus profile and administrative details updated successfully.`,
        ]
      );
    } catch (auditErr) {
      console.warn('Audit log write error:', auditErr);
    }

    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache(`api_institution_data_${id}`);
    invalidateCache(`api_inst_profile_public_${id}`);
    invalidateCache(`api_inst_profile_root_${id}`);
    invalidateCache('tenant_ctx_');

    return NextResponse.json({
      success: true,
      institution: publicInstitution(res[0]),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error updating institution' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
    }
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || '').trim().toLowerCase();
    if (action !== 'restore' && action !== 'archive') {
      return NextResponse.json(
        { success: false, error: 'Unsupported action. Use action="restore" or action="archive".' },
        { status: 400 }
      );
    }
    const nextStatus = action === 'restore' ? 'active' : 'archived';
    const updated = await query(
      `UPDATE institutions
       SET status = $1, updated_at = NOW()
       WHERE id::text = $2
       RETURNING id, name, status, updated_at;`,
      [nextStatus, id]
    );
    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
    }
    invalidateCache('api_institutions_');
    return NextResponse.json({
      success: true,
      archived: action === 'archive',
      restored: action === 'restore',
      institution: publicInstitution(updated[0]),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error updating institution archive state' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
    }
    const updated = await query(
      `UPDATE institutions
       SET status = 'archived', updated_at = NOW()
       WHERE id::text = $1
       RETURNING *;`,
      [id]
    );
    if (!updated.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }
    invalidateCache('api_institutions_');
    return NextResponse.json({
      success: true,
      archived: true,
      message: `Institution "${updated[0].name}" archived safely. Historical student, exam, attendance, and billing records remain preserved.`,
      institution: publicInstitution(updated[0]),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Error archiving institution' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
