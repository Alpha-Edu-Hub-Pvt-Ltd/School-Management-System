import { requireSuperAdmin } from '@/lib/auth/guards';
import { publicInstitution } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  sendInstitutionApprovedEmail,
} from '@/lib/emailjs';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'onboarding:manage');
  if (!auth.ok) return auth.response;
  try {
    // 1. Fetch pending institutions awaiting approval
    const pending = await query(`
      SELECT 
        i.id, i.name, i.slug, i.domain, i.location, i.city, i.state, 
        i.contact_email, i.contact_phone, i.status, i.plan_id, 
        i.student_count, i.staff_count, i.max_student_capacity, i.max_staff_capacity,
        i.monthly_fee, i.notes, i.created_at, p.name as plan_name
      FROM institutions i
      LEFT JOIN subscription_plans p ON i.plan_id = p.id
      WHERE i.status = 'pending'
      ORDER BY i.created_at DESC;
    `);

    // 2. Fetch all scheduled consultation meetings
    let meetings: any[] = [];
    try {
      meetings = await query(`
        SELECT 
          id, institution_name, contact_name, contact_email, contact_phone,
          scheduled_date, time_slot, meeting_platform, meeting_link,
          institution_type, estimated_students, notes, status, created_at
        FROM onboarding_meetings
        ORDER BY 
          CASE WHEN status = 'scheduled' THEN 1 ELSE 2 END,
          scheduled_date ASC,
          created_at DESC;
      `);
    } catch (meetingErr) {
      console.warn('Note: onboarding_meetings query failed, returning empty list:', meetingErr);
      meetings = [];
    }

    return NextResponse.json({
      success: true,
      pending: pending.map(publicInstitution),
      meetings,
      count: pending.length,
      meetingsCount: meetings.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch onboarding requests' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireSuperAdmin(request, 'onboarding:manage');
  if (!auth.ok) return auth.response;
  try {
    const rl = await rateLimit({
      prefix: 'rl:onboarding-action',
      key: extractClientIp(request),
      maxRequests: 30,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many onboarding requests. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { institution_id, meeting_id, action } = body;

    // ── CASE A: Meeting Actions (complete, cancel) ──
    if (meeting_id) {
      if (action === 'complete_meeting' || action === 'complete') {
        const updatedMeeting = await query(
          `UPDATE onboarding_meetings SET status = 'completed', updated_at = NOW() WHERE id = $1 RETURNING *;`,
          [meeting_id]
        );
        return NextResponse.json({ success: true, meeting: updatedMeeting[0] });
      }

      if (action === 'cancel_meeting' || action === 'cancel') {
        const updatedMeeting = await query(
          `UPDATE onboarding_meetings SET status = 'cancelled', updated_at = NOW() WHERE id = $1 RETURNING *;`,
          [meeting_id]
        );
        return NextResponse.json({ success: true, meeting: updatedMeeting[0] });
      }
    }

    // ── CASE B: Institution Actions (approve, reject) ──
    if (institution_id) {
      const targetStatus = action === 'approve' ? 'active' : 'inactive';

      const updated = await query(
        `
        UPDATE institutions 
        SET status = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING *;
      `,
        [targetStatus, institution_id]
      );

      if (!updated.length) {
        return NextResponse.json(
          { success: false, error: 'Institution not found' },
          { status: 404 }
        );
      }

      const inst = updated[0];

      // If approved by Super Admin, issue credentials and dispatch direct SMTP notification to Institutional Admin
      let emailStatus = null;
      let generatedAdminPassword = null;

      if (action === 'approve') {
        generatedAdminPassword = generateRandomPassword(10);
        const passwordHash = await bcrypt.hash(generatedAdminPassword, 12);

        let existingNotes: any = {};
        try {
          if (inst.notes) existingNotes = typeof inst.notes === 'string' ? JSON.parse(inst.notes) : inst.notes;
        } catch {
          existingNotes = { raw_notes: inst.notes };
        }

        const targetEmail = (existingNotes.admin_email || inst.contact_email || '').trim();
        const targetName = (existingNotes.admin_name || `${inst.name} Administrator`).trim();

        const adminCreds = {
          ...existingNotes,
          admin_email: targetEmail,
          must_change_password: true,
          password_hash: passwordHash,
          approved_at: new Date().toISOString(),
        };

        await query(
          `UPDATE institutions SET notes = $1 WHERE id = $2;`,
          [JSON.stringify(adminCreds), inst.id]
        );

        const emailRes = await sendInstitutionApprovedEmail({
          adminName: targetName,
          adminEmail: targetEmail,
          institutionName: inst.name,
          username: targetEmail,
          password: generatedAdminPassword,
          domain: inst.domain,
        });

        // If contact_email is also present and different from targetEmail, deliver to it as well
        if (inst.contact_email && inst.contact_email.toLowerCase().trim() !== targetEmail.toLowerCase()) {
          try {
            await sendInstitutionApprovedEmail({
              adminName: targetName,
              adminEmail: inst.contact_email.toLowerCase().trim(),
              institutionName: inst.name,
              username: targetEmail,
              password: generatedAdminPassword,
              domain: inst.domain,
            });
          } catch (ccErr) {
            console.warn('[CONTACT-EMAIL-DISPATCH-WARN]', ccErr);
          }
        }

        emailStatus = emailRes;
      }

      await query(
        `
        INSERT INTO platform_activities (type, title, description, color, institution_id)
        VALUES ($1, $2, $3, $4, $5);
      `,
        [
          action === 'approve' ? 'institution_activated' : 'institution_rejected',
          action === 'approve' ? 'Institution activated' : 'Application declined',
          `${inst.name} onboarding request was ${action === 'approve' ? 'approved and activated' : 'declined'} by Super Admin`,
          action === 'approve' ? 'emerald' : 'rose',
          inst.id,
        ]
      );

      return NextResponse.json({
        success: true,
        institution: publicInstitution(inst),
        credentialsIssued: Boolean(generatedAdminPassword),
        temporaryPassword: generatedAdminPassword,
        adminEmail: inst.contact_email,
        emailStatus,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Missing institution_id or meeting_id parameter' },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('Error handling onboarding action:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to process onboarding action' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
