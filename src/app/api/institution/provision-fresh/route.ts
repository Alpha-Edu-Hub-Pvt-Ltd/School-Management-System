import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { TENANT_COOKIE_NAME } from '@/lib/tenant';
import { invalidateCache } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    let name = 'New Institution';
    let city = 'Campus';

    try {
      const body = await request.json();
      if (body?.name) name = body.name.trim();
      if (body?.city) city = body.city.trim();
    } catch {
      // Body is optional
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '') + '-' + Math.floor(100 + Math.random() * 900);
    const domain = `${slug}.alphaeduhub.com`;
    const contactEmail = `admin@${slug}.edu.in`;

    const insertRes = await query(
      `
      INSERT INTO institutions (
        name, slug, domain, location, city, state, contact_email, contact_phone,
        status, plan_id, student_count, staff_count, max_student_capacity,
        max_staff_capacity, logo_icon, monthly_fee
      ) VALUES (
        $1, $2, $3, $4, $5, 'Punjab', $6, '+91 98765 43210',
        'active', 'enterprise', 0, 0, 2000, 120, 'school', 14999.00
      ) RETURNING id, name, slug, domain, status, created_at;
      `,
      [name, slug, domain, `${city}, Punjab`, city, contactEmail]
    );

    const newInst = insertRes[0];

    // Invalidate caches
    invalidateCache('api_institution_data');
    invalidateCache('api_institution_students');
    invalidateCache('api_dashboard');

    const res = NextResponse.json({
      success: true,
      message: `Fresh institutional portal provisioned for "${newInst.name}". All tables initialized to 0 records.`,
      institution: newInst,
    });

    res.cookies.set(TENANT_COOKIE_NAME, newInst.id, {
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: false,
    });

    return res;
  } catch (error: any) {
    console.error('Error provisioning fresh institution:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
