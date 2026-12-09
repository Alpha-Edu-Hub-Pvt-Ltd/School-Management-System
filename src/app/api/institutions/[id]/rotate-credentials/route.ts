import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { generateRandomPassword, sendInstitutionApprovedEmail } from '@/lib/emailjs';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;

    const instRes = await query(
      'SELECT id, name, domain, contact_email, notes, status FROM institutions WHERE id = $1 LIMIT 1;',
      [id]
    );

    if (!instRes.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found.' },
        { status: 404 }
      );
    }

    const inst = instRes[0];
    let parsedNotes: any = {};
    try {
      parsedNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : (inst.notes || {});
    } catch {}

    const targetEmail = parsedNotes.admin_email || inst.contact_email;
    const adminName = parsedNotes.admin_name || `${inst.name} Administrator`;

    if (!targetEmail) {
      return NextResponse.json(
        { success: false, error: 'No administrator email associated with this campus.' },
        { status: 400 }
      );
    }

    // Generate new secure password
    const newPassword = generateRandomPassword(10);
    const passwordHash = await bcrypt.hash(newPassword, 12);
    const rotatedAt = new Date().toISOString();

    const updatedNotes = {
      ...parsedNotes,
      admin_email: targetEmail,
      must_change_password: true,
      password_hash: passwordHash,
      last_rotated_at: rotatedAt,
    };

    await query(
      `UPDATE institutions SET notes = $1, must_reset_password = FALSE, updated_at = NOW() WHERE id = $2;`,
      [JSON.stringify(updatedNotes), id]
    );

    // Send credentials via direct SMTP
    const emailResult = await sendInstitutionApprovedEmail({
      adminName,
      adminEmail: targetEmail,
      institutionName: inst.name,
      username: targetEmail,
      password: newPassword,
      domain: inst.domain,
    });

    // Record audit trail
    await query(
      `
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
      VALUES ($1, $2, $3, $4, $5, $6, $7);
    `,
      [
        'Super Administrator',
        auth.actor.email || 'superadmin@alphaeduhub.in',
        'ADMIN_PASSWORD_ROTATED',
        `Institution: ${inst.name}`,
        id,
        `Admin credentials rotated and dispatched to ${targetEmail} by Super Admin`,
        'warning',
      ]
    );

    // Platform activity
    await query(
      `
      INSERT INTO platform_activities (type, title, description, color, institution_id)
      VALUES ($1, $2, $3, $4, $5);
    `,
      [
        'credentials_rotated',
        'Admin Password Rotated',
        `Access credentials for ${inst.name} were rotated and dispatched to ${targetEmail}.`,
        'purple',
        id,
      ]
    );

    return NextResponse.json({
      success: true,
      newPassword,
      targetEmail,
      emailSent: emailResult.success,
      rotatedAt,
      message: `Password rotated successfully. Credentials emailed to ${targetEmail}.`,
    });
  } catch (error: any) {
    console.error('Error rotating credentials:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to rotate credentials.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
