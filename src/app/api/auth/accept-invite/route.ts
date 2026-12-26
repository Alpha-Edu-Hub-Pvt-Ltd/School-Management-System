import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { query, getHttpErrorStatus } from '@/lib/db';
import { hashInvitationToken, verifyInvitationToken } from '@/lib/auth/staff-login';
import { revokeAllUserSessions } from '@/lib/session-revocation';
import { logInstitutionAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

const AcceptInviteSchema = z.object({
  token: z.string().min(32, 'Invalid invitation token').max(256),
  type: z.enum(['staff', 'admin']).default('staff'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Must contain at least one special character'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine((d) => d.password === d.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

function parseJsonObject(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? { ...(raw as Record<string, any>) } : {};
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawToken = (searchParams.get('token') || '').trim();
  const type = searchParams.get('type') === 'admin' ? 'admin' : 'staff';

  if (rawToken.length < 32) {
    return NextResponse.json({ success: false, error: 'Invalid or missing invitation token.' }, { status: 400 });
  }

  try {
    const tokenHash = hashInvitationToken(rawToken);
    if (type === 'admin') {
      const rows = await query<{ id: string; name: string; contact_email: string; notes: unknown }>(
        `SELECT id, name, contact_email, notes
           FROM institutions
          WHERE (CASE WHEN notes LIKE '{%' THEN notes::jsonb->>'invite_token_hash' ELSE NULL END) = $1
          LIMIT 1;`,
        [tokenHash]
      );
      if (!rows.length) {
        return NextResponse.json({ success: false, error: 'Invitation link is invalid or has already been used.' }, { status: 404 });
      }
      const inst = rows[0];
      const notes = parseJsonObject(inst.notes);
      if (!verifyInvitationToken(rawToken, notes.invite_token_hash, notes.invite_expires_at)) {
        return NextResponse.json({ success: false, error: 'Invitation link has expired.' }, { status: 410 });
      }
      return NextResponse.json({
        success: true,
        type: 'admin',
        displayName: notes.admin_name || `${inst.name} Administrator`,
        loginId: notes.admin_email || inst.contact_email,
        institutionName: inst.name,
        expiresAt: notes.invite_expires_at,
      });
    }

    const rows = await query<{
      id: string;
      full_name: string;
      institution_id: string;
      inst_name: string;
      account_access: unknown;
    }>(
      `SELECT s.id, s.full_name, s.institution_id, i.name AS inst_name, s.account_access
         FROM institutional_staff s
         JOIN institutions i ON i.id = s.institution_id
        WHERE s.account_access->>'invite_token_hash' = $1
        LIMIT 1;`,
      [tokenHash]
    );
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Invitation link is invalid or has already been used.' }, { status: 404 });
    }
    const staff = rows[0];
    const acc = parseJsonObject(staff.account_access);
    if (!verifyInvitationToken(rawToken, acc.invite_token_hash, acc.invite_expires_at)) {
      return NextResponse.json({ success: false, error: 'Invitation link has expired.' }, { status: 410 });
    }
    return NextResponse.json({
      success: true,
      type: 'staff',
      displayName: staff.full_name,
      loginId: acc.login_username || staff.full_name,
      institutionName: staff.inst_name,
      expiresAt: acc.invite_expires_at,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Could not verify invitation link.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = AcceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Invalid password setup input.' },
        { status: 400 }
      );
    }

    const { token: rawToken, type, password } = parsed.data;
    const tokenHash = hashInvitationToken(rawToken);
    const passwordHash = await bcrypt.hash(password, 12);

    if (type === 'admin') {
      const rows = await query<{ id: string; name: string; contact_email: string; notes: unknown }>(
        `SELECT id, name, contact_email, notes
           FROM institutions
          WHERE (CASE WHEN notes LIKE '{%' THEN notes::jsonb->>'invite_token_hash' ELSE NULL END) = $1
          LIMIT 1;`,
        [tokenHash]
      );
      if (!rows.length) {
        return NextResponse.json({ success: false, error: 'Invitation link is invalid or has already been used.' }, { status: 404 });
      }
      const inst = rows[0];
      const notes = parseJsonObject(inst.notes);
      if (!verifyInvitationToken(rawToken, notes.invite_token_hash, notes.invite_expires_at)) {
        return NextResponse.json({ success: false, error: 'Invitation link has expired.' }, { status: 410 });
      }

      delete notes.invite_token_hash;
      delete notes.invite_expires_at;
      notes.password_hash = passwordHash;
      notes.must_change_password = false;
      notes.password_set_at = new Date().toISOString();

      await query(
        `UPDATE institutions
            SET notes = $1, must_reset_password = FALSE, updated_at = NOW()
          WHERE id = $2::uuid;`,
        [JSON.stringify(notes), inst.id]
      );
      await revokeAllUserSessions(inst.id).catch(() => {});

      await logInstitutionAudit({
        institutionId: inst.id,
        actorName: notes.admin_name || 'School Admin',
        actorEmail: notes.admin_email || inst.contact_email,
        actorUserId: inst.id,
        actorRole: 'institution_admin',
        moduleKey: 'auth',
        action: 'SCHOOL_ADMIN_INVITE_ACCEPTED',
        entity: 'institutions',
        entityId: inst.id,
        details: `School Admin set password via single-use invitation link for ${inst.name}`,
      });

      return NextResponse.json({
        success: true,
        loginId: notes.admin_email || inst.contact_email,
        portal: 'institution-admin',
        message: 'Password set successfully. You can now log in to your School Admin dashboard.',
      });
    }

    const rows = await query<{
      id: string;
      full_name: string;
      email: string | null;
      institution_id: string;
      account_access: unknown;
    }>(
      `SELECT id, full_name, email, institution_id, account_access
         FROM institutional_staff
        WHERE account_access->>'invite_token_hash' = $1
        LIMIT 1;`,
      [tokenHash]
    );
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Invitation link is invalid or has already been used.' }, { status: 404 });
    }
    const staff = rows[0];
    const acc = parseJsonObject(staff.account_access);
    if (!verifyInvitationToken(rawToken, acc.invite_token_hash, acc.invite_expires_at)) {
      return NextResponse.json({ success: false, error: 'Invitation link has expired.' }, { status: 410 });
    }

    delete acc.invite_token_hash;
    delete acc.invite_expires_at;
    delete acc.temporary_password;
    acc.password_hash = passwordHash;
    acc.must_change_password = false;
    acc.password_set_at = new Date().toISOString();

    await query(
      `UPDATE institutional_staff
          SET account_access = $1::jsonb, updated_at = NOW()
        WHERE id = $2::uuid AND institution_id = $3::uuid;`,
      [JSON.stringify(acc), staff.id, staff.institution_id]
    );
    await revokeAllUserSessions(staff.id).catch(() => {});

    await logInstitutionAudit({
      institutionId: staff.institution_id,
      actorName: staff.full_name,
      actorEmail: staff.email || acc.login_username || '',
      actorUserId: staff.id,
      actorRole: 'faculty',
      moduleKey: 'auth',
      action: 'STAFF_INVITE_ACCEPTED',
      entity: 'institutional_staff',
      entityId: staff.id,
      details: `Staff member ${staff.full_name} (${acc.login_username || staff.id}) set password via single-use invitation link`,
    });

    return NextResponse.json({
      success: true,
      loginId: acc.login_username || staff.email,
      portal: null,
      message: 'Password set successfully. You can now sign in with your login ID.',
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to accept invitation.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
