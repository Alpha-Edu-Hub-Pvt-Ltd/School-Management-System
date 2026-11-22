import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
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

    const notesObj = {
      institution_type,
      admin_name: admin_name || `${name} Admin`,
      website: website || null,
      academic_levels: academic_levels || [],
      registered_at: new Date().toISOString(),
      source: 'public_onboarding_form',
    };

    const insertResult = await query(
      `
      INSERT INTO institutions (
        name, slug, domain, location, city, state, contact_email, contact_phone,
        status, plan_id, student_count, staff_count, max_student_capacity,
        max_staff_capacity, logo_icon, monthly_fee, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, 0, 0, $10, $11, 'school', 14999.0, $12)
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

    return NextResponse.json({
      success: true,
      institution: insertResult[0],
      referenceNumber: `APP-${Date.now().toString().slice(-6)}`,
      message: 'Institution registration application received! Super admin review in progress.',
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to submit registration application.' },
      { status: 500 }
    );
  }
}
