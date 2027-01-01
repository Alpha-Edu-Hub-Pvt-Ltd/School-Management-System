import { invalidateCacheAsync } from '@/lib/cache';
import { publicInstitution } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  sendInstitutionApprovedEmail,
} from '@/lib/emailjs';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { status } = body; // 'active', 'pending', 'inactive', 'suspended', 'maintenance'

    if (!['active', 'pending', 'inactive', 'suspended', 'maintenance'].includes(status)) {
      return NextResponse.json(
        { success: false, error: 'Invalid status' },
        { status: 400 }
      );
    }

    const currentRes = await query(
      'SELECT name, status, contact_email, domain, notes FROM institutions WHERE id = $1',
      [id]
    );
    if (!currentRes.length) {
      return NextResponse.json(
        { success: false, error: 'Institution not found' },
        { status: 404 }
      );
    }

    const currentInst = currentRes[0];
    const updated = await query(
      `
      UPDATE institutions 
      SET status = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *;
    `,
      [status, id]
    );

    // If transitioned to active, dispatch Institutional Admin Dashboard credentials
    let emailStatus = null;
    let generatedAdminPassword = null;

    if (status === 'active' && currentInst.status !== 'active') {
      generatedAdminPassword = generateRandomPassword(10);
      const passwordHash = await bcrypt.hash(generatedAdminPassword, 12);

      let existingNotes: any = {};
      try {
        existingNotes = typeof currentInst.notes === 'string' ? JSON.parse(currentInst.notes) : (currentInst.notes || {});
      } catch {}

      const targetEmail = (existingNotes.admin_email || currentInst.contact_email || updated[0].contact_email || '').trim();
      const targetName = (existingNotes.admin_name || `${currentInst.name} Administrator`).trim();

      const adminCreds = {
        ...existingNotes,
        admin_email: targetEmail,
        must_change_password: true,
        password_hash: passwordHash,
        approved_at: new Date().toISOString(),
      };

      const serializedNotes = JSON.stringify(adminCreds);
      await query(`UPDATE institutions SET notes = $1 WHERE id = $2;`, [
        serializedNotes,
        id,
      ]);
      updated[0].notes = serializedNotes;

      emailStatus = await sendInstitutionApprovedEmail({
        adminName: targetName,
        adminEmail: targetEmail,
        institutionName: currentInst.name,
        username: targetEmail,
        password: generatedAdminPassword,
        domain: updated[0].domain,
      });

      if (currentInst.contact_email && currentInst.contact_email.toLowerCase().trim() !== targetEmail.toLowerCase()) {
        try {
          await sendInstitutionApprovedEmail({
            adminName: targetName,
            adminEmail: currentInst.contact_email.toLowerCase().trim(),
            institutionName: currentInst.name,
            username: targetEmail,
            password: generatedAdminPassword,
            domain: updated[0].domain,
          });
        } catch (ccErr) {
          console.warn('[CONTACT-EMAIL-DISPATCH-WARN]', ccErr);
        }
      }
    }

    // Activity color and text
    const color = status === 'active' ? 'green' : status === 'maintenance' ? 'amber' : status === 'pending' ? 'amber' : 'rose';
    const title =
      status === 'active'
        ? 'Institution activated'
        : status === 'maintenance'
        ? 'Institution placed in maintenance mode'
        : status === 'pending'
        ? 'Institution placed under review'
        : 'Institution deactivated';

    await query(
      `
      INSERT INTO platform_activities (type, title, description, color, institution_id)
      VALUES ($1, $2, $3, $4, $5);
    `,
      [
        `institution_${status}`,
        title,
        `${currentInst.name} status updated to ${status}${status === 'active' ? ' and admin credentials dispatched' : ''}`,
        color,
        id,
      ]
    );

    // Audit log
    await query(
      `
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
      VALUES ($1, $2, $3, $4, $5, $6, $7);
    `,
      [
        'System Administrator',
        'admin@alphaeduhub.com',
        'STATUS_CHANGE',
        `Institution: ${currentInst.name}`,
        id,
        `Status transitioned from ${currentInst.status} to ${status}`,
        status === 'suspended' ? 'warning' : 'info',
      ]
    );

    await Promise.all(
      [
        `api_inst_profile_root_${id}`,
        `api_inst_profile_public_${id}`,
        'api_institutions',
        'api_dashboard',
        'api_superadmin_analysis',
        `tenant_ctx_${id}`,
      ].map((key) => invalidateCacheAsync(key))
    );

    return NextResponse.json({
      success: true,
      institution: publicInstitution(updated[0]),
      emailStatus,
      temporary_password: generatedAdminPassword,
    });
  } catch (error: any) {
    console.error('Error updating status:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update status' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
