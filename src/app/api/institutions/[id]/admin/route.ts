import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { isValidUUID } from '@/lib/tenant';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { buildInviteUrl, createInvitationToken } from '@/lib/auth/staff-login';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

function getRequestOrigin(request: Request): string {
  const fwdHost = request.headers.get('x-forwarded-host');
  const host = fwdHost || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || (host?.includes('localhost') ? 'http' : 'https');
  if (host) return `${proto}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL || 'https://alphaeduhub.in';
}

/**
 * Super Admin assigns/creates a School Admin account for a specific institution
 * using a secure 48h single-use invitation link (zero hardcoded passwords).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid institution UUID is required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const adminEmail = String(body.email || body.admin_email || '').trim().toLowerCase();
    const adminName = String(body.name || body.admin_name || '').trim();
    const adminPhone = body.phone ? String(body.phone).trim() : null;

    if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      return NextResponse.json({ success: false, error: 'Valid School Admin email is required' }, { status: 400 });
    }
    if (!adminName) {
      return NextResponse.json({ success: false, error: 'School Admin full name is required' }, { status: 400 });
    }

    const instRows = await query<{
      id: string;
      name: string;
      status: string;
      notes: Record<string, unknown> | string | null;
      contact_phone: string | null;
    }>(
      `SELECT id, name, status, notes, contact_phone FROM institutions WHERE id = $1::uuid LIMIT 1;`,
      [id]
    );
    if (!instRows.length) {
      return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
    }

    const inst = instRows[0];
    let parsedNotes: Record<string, unknown> = {};
    if (typeof inst.notes === 'string') {
      try {
        parsedNotes = JSON.parse(inst.notes);
      } catch {
        parsedNotes = {};
      }
    } else if (inst.notes && typeof inst.notes === 'object') {
      parsedNotes = { ...inst.notes };
    }

    // Store only hashed 48h invitation token and unguessable placeholder password hash
    const invite = createInvitationToken(48);
    const placeholderSecret = crypto.randomBytes(32).toString('hex');
    const placeholderHash = await bcrypt.hash(placeholderSecret, 12);
    const updatedNotes = {
      ...parsedNotes,
      admin_name: adminName,
      admin_email: adminEmail,
      password_hash: placeholderHash,
      must_change_password: true,
      invite_token_hash: invite.tokenHash,
      invite_expires_at: invite.expiresAt,
      invite_created_at: new Date().toISOString(),
      invite_created_by: auth.actor.email,
    };

    const nextStatus = inst.status === 'pending' ? 'active' : inst.status;
    await query(
      `UPDATE institutions
          SET contact_email = $1,
              contact_phone = COALESCE($2, contact_phone),
              status = $3,
              notes = $4,
              must_reset_password = FALSE,
              updated_at = NOW()
        WHERE id = $5::uuid;`,
      [adminEmail, adminPhone, nextStatus, JSON.stringify(updatedNotes), id]
    );

    await revokeAllUserSessions(id).catch(() => {});
    invalidateCache(`api_institution_data_${id}`);
    invalidateCache(`api_inst_profile_root_${id}`);
    invalidateCache('api_institutions_');

    const inviteUrl = buildInviteUrl(getRequestOrigin(request), invite.rawToken, 'admin');

    await logInstitutionAudit({
      institutionId: id,
      actorName: auth.actor.name,
      actorEmail: auth.actor.email,
      actorUserId: auth.actor.userId,
      actorRole: auth.actor.role,
      moduleKey: 'platform',
      action: 'SCHOOL_ADMIN_INVITED',
      entity: 'institutions',
      entityId: id,
      details: `Assigned School Admin "${adminName}" (${adminEmail}) with 48h single-use setup invite`,
      metadata: { adminEmail, expiresAt: invite.expiresAt },
      severity: 'warning',
    });

    return NextResponse.json(
      {
        success: true,
        institutionId: id,
        adminEmail,
        adminName,
        inviteUrl,
        expiresAt: invite.expiresAt,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to create School Admin invitation' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
