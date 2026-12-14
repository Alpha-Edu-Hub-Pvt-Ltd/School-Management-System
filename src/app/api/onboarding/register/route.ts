import { randomUUID } from 'node:crypto';
import { publicInstitution } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { sendApplicationReceivedEmail } from '@/lib/emailjs';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { verifyTurnstileForRequest } from '@/lib/security/turnstile';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const clientIp = extractClientIp(request);
    const rl = await rateLimit({
      prefix: 'rl:onboarding-register',
      key: clientIp,
      maxRequests: 5,
      windowSeconds: 900,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many institution registration attempts. Please try again in ${rl.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSeconds) },
        }
      );
    }

    const body = await request.json();
    const turnstile = await verifyTurnstileForRequest(
      request,
      body?.turnstileToken || body?.['cf-turnstile-response'],
      { alwaysRequireInProd: true }
    );
    if (!turnstile.ok) {
      return NextResponse.json(
        { success: false, error: turnstile.error || 'Security verification failed.' },
        { status: 403 }
      );
    }
    const {
      name,
      slug,
      location,
      city,
      state,
      contact_email,
      contact_phone,
      institution_type = 'K-12 School',
      plan_id = 'professional',
      max_student_capacity = 1200,
      max_staff_capacity = 90,
      admin_name,
      website,
      academic_levels,
    } = body;

    if (!name || !contact_email || !contact_phone) {
      return NextResponse.json(
        { success: false, error: 'Institution name, official email, and phone number are required.' },
        { status: 400 }
      );
    }

    const cleanEmail = contact_email.toLowerCase().trim();

    // Check if institution already exists
    const existing = await query(
      `SELECT id, name FROM institutions WHERE contact_email = $1 OR (slug = $2 AND slug IS NOT NULL)`,
      [cleanEmail, slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `An institution application is already associated with email ${cleanEmail}. Our team is reviewing it.`,
        },
        { status: 409 }
      );
    }

    const generatedSlug =
      slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
    const domain = `${generatedSlug}.alphaeduhub.in`;

    const referenceNumber = `APP-${randomUUID().replaceAll('-', '').toUpperCase()}`;

    const notesObj = {
      institution_type,
      admin_name: admin_name || `${name} Admin`,
      website: website || null,
      academic_levels: academic_levels || [],
      application_number: referenceNumber,
      registered_at: new Date().toISOString(),
      source: 'public_onboarding_form',
    };

    const insertResult = await query(
      `
      INSERT INTO institutions (
        name, slug, domain, location, city, state, contact_email, contact_phone,
        status, plan_id, student_count, staff_count, max_student_capacity,
        max_staff_capacity, logo_icon, per_student_fee, base_fee, monthly_fee, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, 0, 0, $10, $11, 'school', 20.0, 0.0, 0.0, $12)
      RETURNING *;
    `,
      [
        name.trim(),
        generatedSlug,
        domain,
        location || `${city || 'City'}, ${state || 'State'}`,
        city || 'City',
        state || 'State',
        cleanEmail,
        contact_phone.trim(),
        plan_id,
        parseInt(max_student_capacity, 10) || 1200,
        parseInt(max_staff_capacity, 10) || 90,
        JSON.stringify(notesObj),
      ]
    );

    // Activity log
    try {
      await query(
        `
        INSERT INTO platform_activities (type, title, description, color, institution_id)
        VALUES ('institution_registered', 'New Institution Registration', $1, 'amber', $2);
      `,
        [`${name} submitted a new registration application awaiting Super Admin review`, insertResult[0].id]
      );
    } catch {}

    // Dispatch Application Confirmation Email with Reference Number & Direct Tracking Link
    const statusUrl = `https://alphaeduhub.in/register/institution/status/${encodeURIComponent(referenceNumber)}`;
    try {
      await sendApplicationReceivedEmail({
        adminName: admin_name || `${name} Administrator`,
        adminEmail: cleanEmail,
        institutionName: name.trim(),
        referenceNumber,
        statusUrl,
        status: 'Under Review',
      });
    } catch (emailErr) {
      console.warn('[REGISTRATION-REFERENCE-EMAIL-FAILED]:', emailErr);
    }

    return NextResponse.json({
      success: true,
      institution: publicInstitution(insertResult[0]),
      referenceNumber,
      statusUrl,
      message: 'Institution registration application received! Reference number and tracking link sent to your email.',
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to submit registration application.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
