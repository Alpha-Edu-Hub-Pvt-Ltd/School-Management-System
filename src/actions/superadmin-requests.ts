'use server';

import crypto from 'crypto';
import { safeRevalidatePath as revalidatePath } from '@/lib/revalidate';
import { query, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireAuthGuard } from '@/lib/auth-guard';
import { Role } from '@/types';
import { AuthService } from '@/services/auth.service';
import { sendApplicationApprovedEmail, sendApplicationRejectedEmail } from '@/lib/email';

function parseInstNotes(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

function mapInstitutionToApplication(inst: any) {
  const notes = parseInstNotes(inst.notes);
  return {
    id: inst.id,
    applicationNumber: notes.application_number || `APP-${String(inst.id).slice(0, 8).toUpperCase()}`,
    institutionName: inst.name,
    institutionType: notes.institution_type || 'K-12 School',
    officialEmail: inst.contact_email,
    officialPhone: inst.contact_phone,
    administratorName: notes.admin_name || `${inst.name} Administrator`,
    administratorEmail: notes.admin_email || inst.contact_email,
    administratorPhone: notes.admin_phone || inst.contact_phone,
    city: inst.city || '',
    state: inst.state || '',
    status: String(inst.status || 'pending').toUpperCase(),
    rejectionReason: notes.rejection_reason || null,
    activationToken: notes.activation_token || null,
    activationExpiresAt: notes.activation_expires_at || null,
    activatedAt: notes.activated_at || null,
    createdAt: inst.created_at,
    tenant: {
      id: inst.id,
      name: inst.name,
      slug: inst.slug,
      createdAt: inst.created_at,
    },
    adminUser: {
      id: inst.id,
      firstName: notes.admin_name || inst.name,
      lastName: '',
      email: notes.admin_email || inst.contact_email,
      isActive: String(inst.status || '').toLowerCase() === 'active',
    },
  };
}

/**
 * Super Admin: Fetch institution applications with filtering and search
 */
export async function getInstitutionApplicationsAction({
  status,
  search,
  page = 1,
  limit = 20,
}: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const guard = await requireAuthGuard([Role.SUPER_ADMIN], { platformPermission: 'onboarding:manage' });
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    const whereClauses: string[] = ['1=1'];
    const params: any[] = [];

    if (status && status !== 'ALL') {
      params.push(status.toLowerCase());
      whereClauses.push(`LOWER(status) = $${params.length}`);
    }

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      params.push(q);
      whereClauses.push(
        `(name ILIKE $${params.length} OR contact_email ILIKE $${params.length} OR COALESCE(city, '') ILIKE $${params.length} OR COALESCE(notes, '') ILIKE $${params.length})`
      );
    }

    const offset = Math.max(0, (page - 1) * limit);
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const [rows, countRows] = await Promise.all([
      query(
        `SELECT * FROM institutions
         WHERE ${whereClauses.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx};`,
        [...params, limit, offset]
      ),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM institutions WHERE ${whereClauses.join(' AND ')};`,
        params
      ),
    ]);

    const total = Number(countRows[0]?.cnt || 0);
    return {
      success: true,
      applications: rows.map(mapInstitutionToApplication),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  } catch (err: unknown) {
    console.error('[GET-APPLICATIONS-ERROR]', err);
    return { success: false, error: 'Failed to retrieve institution applications' };
  }
}

/**
 * Super Admin: Fetch single institution application with full details
 */
export async function getInstitutionApplicationByIdAction(applicationId: string) {
  const guard = await requireAuthGuard([Role.SUPER_ADMIN], { platformPermission: 'onboarding:manage' });
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    const rows = await query(`SELECT * FROM institutions WHERE id::text = $1 LIMIT 1;`, [applicationId]);
    if (!rows[0]) {
      return { success: false, error: 'Application not found' };
    }
    return { success: true, application: mapInstitutionToApplication(rows[0]) };
  } catch (err: unknown) {
    console.error('[GET-APPLICATION-BY-ID-ERROR]', err);
    return { success: false, error: 'Failed to load application details' };
  }
}

/**
 * Super Admin: Mark application as UNDER_REVIEW
 */
export async function markApplicationUnderReviewAction(applicationId: string) {
  const guard = await requireAuthGuard([Role.SUPER_ADMIN], { platformPermission: 'onboarding:manage' });
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    const rows = await query<{ id: string; status: string }>(
      `SELECT id, status FROM institutions WHERE id::text = $1 LIMIT 1;`,
      [applicationId]
    );
    if (!rows[0]) return { success: false, error: 'Application not found' };
    if (String(rows[0].status).toLowerCase() !== 'pending') {
      return { success: true, message: `Application is already ${rows[0].status}` };
    }

    await query(
      `UPDATE institutions SET status = 'under_review', updated_at = NOW() WHERE id::text = $1;`,
      [applicationId]
    );
    invalidateCache('api_institutions');
    revalidatePath('/new-superadmin');
    return { success: true };
  } catch (err: unknown) {
    console.error('[MARK-UNDER-REVIEW-ERROR]', err);
    return { success: false, error: 'Failed to update application review state' };
  }
}

/**
 * Super Admin: Approve institution application & issue 7-day activation link
 */
export async function approveInstitutionApplicationAction(applicationId: string) {
  const guard = await requireAuthGuard([Role.SUPER_ADMIN], { platformPermission: 'onboarding:manage' });
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  try {
    const rows = await query<any>(`SELECT * FROM institutions WHERE id::text = $1 LIMIT 1;`, [applicationId]);
    const inst = rows[0];
    if (!inst) {
      return { success: false, error: 'Application not found' };
    }

    const notes = parseInstNotes(inst.notes);
    const statusLower = String(inst.status || '').toLowerCase();
    const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'alphaeduhub.in';
    const protocol = appDomain.includes('localhost') || appDomain.includes('127.0.0.1') ? 'http' : 'https';

    if (statusLower === 'active' && notes.activation_token) {
      const activationLink = `${protocol}://${appDomain}/register/activate?token=${notes.activation_token}`;
      return {
        success: true,
        message: 'Institution was already approved.',
        tenantId: inst.id,
        activationLink,
      };
    }

    if (statusLower === 'rejected') {
      return {
        success: false,
        error: 'Cannot approve an application that was marked as REJECTED.',
      };
    }

    const activationToken = crypto.randomBytes(32).toString('hex');
    const activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const updatedNotes = {
      ...notes,
      activation_token: activationToken,
      activation_expires_at: activationExpiresAt,
      approved_at: new Date().toISOString(),
      reviewed_by_id: guard.context.userId,
    };

    await query(
      `UPDATE institutions
       SET status = 'active',
           notes = $1,
           updated_at = NOW()
       WHERE id::text = $2;`,
      [JSON.stringify(updatedNotes), inst.id]
    );

    const adminEmail = notes.admin_email || inst.contact_email;
    const adminName = notes.admin_name || `${inst.name} Administrator`;
    const activationLink = `${protocol}://${appDomain}/register/activate?token=${activationToken}`;

    await Promise.all([
      query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), 'Super Administrator', $1, 'INSTITUTION_APPLICATION_APPROVED', 'Institution', $2, $3, 'info', NOW());`,
        [guard.context.session.email || 'superadmin@alphaeduhub.in', inst.id, `Approved onboarding application for ${inst.name}`]
      ).catch(fallbackOnOptionalError([])),
      sendApplicationApprovedEmail({
        to: adminEmail,
        recipientName: adminName,
        institutionName: inst.name,
        activationLink,
      }).catch((err) => {
        console.error('[ACTIVATION-EMAIL-DISPATCH-ERROR]', err);
      }),
    ]);

    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    revalidatePath('/new-superadmin');

    return {
      success: true,
      tenantId: inst.id,
      adminEmail,
      activationLink,
    };
  } catch (err: unknown) {
    console.error('[APPROVE-APPLICATION-ERROR]', err);
    return {
      success: false,
      error: 'An unexpected database error occurred during approval.',
    };
  }
}

/**
 * Super Admin: Reject institution application with required reason
 */
export async function rejectInstitutionApplicationAction({
  applicationId,
  reason,
}: {
  applicationId: string;
  reason: string;
}) {
  const guard = await requireAuthGuard([Role.SUPER_ADMIN], { platformPermission: 'onboarding:manage' });
  if (!guard.success) {
    return { success: false, error: guard.error };
  }

  if (!reason || reason.trim().length < 5) {
    return { success: false, error: 'A clear rejection reason (minimum 5 characters) is required.' };
  }

  try {
    const rows = await query<any>(`SELECT * FROM institutions WHERE id::text = $1 LIMIT 1;`, [applicationId]);
    const inst = rows[0];
    if (!inst) return { success: false, error: 'Application not found' };

    const statusLower = String(inst.status || '').toLowerCase();
    if (statusLower === 'active') {
      return {
        success: false,
        error: 'Cannot reject an application that has already been approved and provisioned.',
      };
    }

    if (statusLower === 'rejected') {
      return { success: true, message: 'Application was already rejected' };
    }

    const notes = parseInstNotes(inst.notes);
    const updatedNotes = {
      ...notes,
      rejection_reason: reason.trim(),
      rejected_at: new Date().toISOString(),
      reviewed_by_id: guard.context.userId,
    };

    await query(
      `UPDATE institutions SET status = 'rejected', notes = $1, updated_at = NOW() WHERE id::text = $2;`,
      [JSON.stringify(updatedNotes), inst.id]
    );

    const adminEmail = notes.admin_email || inst.contact_email;
    const adminName = notes.admin_name || `${inst.name} Administrator`;

    await Promise.all([
      query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), 'Super Administrator', $1, 'INSTITUTION_APPLICATION_REJECTED', 'Institution', $2, $3, 'warning', NOW());`,
        [guard.context.session.email || 'superadmin@alphaeduhub.in', inst.id, `Rejected application for ${inst.name}: ${reason.trim()}`]
      ).catch(fallbackOnOptionalError([])),
      sendApplicationRejectedEmail({
        to: adminEmail,
        recipientName: adminName,
        institutionName: inst.name,
        reason: reason.trim(),
      }).catch((err) => {
        console.error('[REJECTION-EMAIL-DISPATCH-ERROR]', err);
      }),
    ]);

    invalidateCache('api_institutions');
    revalidatePath('/new-superadmin');
    return { success: true };
  } catch (err: unknown) {
    console.error('[REJECT-APPLICATION-ERROR]', err);
    return { success: false, error: 'Failed to reject application' };
  }
}

/**
 * Public: Validate activation token for administrator setup
 */
export async function verifyActivationTokenAction(token: string) {
  if (!token || token.trim().length < 16) {
    return { success: false, error: 'Invalid or missing activation token.' };
  }

  try {
    const rows = await query<any>(
      `SELECT * FROM institutions WHERE notes IS NOT NULL AND notes::text ILIKE '%' || $1 || '%' LIMIT 5;`,
      [token.trim()]
    );

    const inst = rows.find((r) => parseInstNotes(r.notes).activation_token === token.trim());
    if (!inst) {
      return { success: false, error: 'Activation token is invalid or does not exist.' };
    }

    const notes = parseInstNotes(inst.notes);
    if (notes.activated_at) {
      return {
        success: false,
        error: 'This administrator account has already been activated. You can sign in using your credentials.',
        alreadyActivated: true,
      };
    }

    if (notes.activation_expires_at && new Date(notes.activation_expires_at) < new Date()) {
      return {
        success: false,
        error: 'This activation invitation has expired (validity: 7 days). Please contact platform support for a new invitation link.',
        expired: true,
      };
    }

    return {
      success: true,
      institutionName: inst.name,
      adminEmail: notes.admin_email || inst.contact_email,
      adminName: notes.admin_name || `${inst.name} Administrator`,
    };
  } catch (err: unknown) {
    console.error('[VERIFY-ACTIVATION-TOKEN-ERROR]', err);
    return { success: false, error: 'Failed to verify activation token.' };
  }
}

/**
 * Public: Activate administrator account by setting secure password
 */
export async function activateAdminAccountAction({
  token,
  password,
}: {
  token: string;
  password: string;
}) {
  if (!token || token.trim().length < 16) {
    return { success: false, error: 'Invalid activation token.' };
  }

  if (!password || password.length < 8) {
    return { success: false, error: 'Password must be at least 8 characters long.' };
  }

  try {
    const rows = await query<any>(
      `SELECT * FROM institutions WHERE notes IS NOT NULL AND notes::text ILIKE '%' || $1 || '%' LIMIT 5;`,
      [token.trim()]
    );

    const inst = rows.find((r) => parseInstNotes(r.notes).activation_token === token.trim());
    if (!inst) {
      return { success: false, error: 'Invalid or unrecognized activation token.' };
    }

    const notes = parseInstNotes(inst.notes);
    if (notes.activated_at) {
      return { success: false, error: 'This administrator account has already been activated.' };
    }

    if (notes.activation_expires_at && new Date(notes.activation_expires_at) < new Date()) {
      return { success: false, error: 'Activation token has expired.' };
    }

    const newPasswordHash = await AuthService.hashPassword(password);
    const adminEmail = notes.admin_email || inst.contact_email;
    const updatedNotes = {
      ...notes,
      password_hash: newPasswordHash,
      temporary_password: null,
      must_change_password: false,
      activated_at: new Date().toISOString(),
      activation_token: null,
    };

    await Promise.all([
      query(
        `UPDATE institutions SET status = 'active', notes = $1, updated_at = NOW() WHERE id::text = $2;`,
        [JSON.stringify(updatedNotes), inst.id]
      ),
      query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'ADMIN_ACCOUNT_ACTIVATED', 'Institution', $3, $4, 'info', NOW());`,
        [notes.admin_name || inst.name, adminEmail, inst.id, `Administrator account activated for ${inst.name}`]
      ).catch(fallbackOnOptionalError([])),
    ]);

    invalidateCache('api_institutions');
    return {
      success: true,
      message: 'Account successfully activated!',
      email: adminEmail,
    };
  } catch (err: unknown) {
    console.error('[ACTIVATE-ADMIN-ACCOUNT-ERROR]', err);
    return { success: false, error: 'Failed to activate administrator account.' };
  }
}
