import bcrypt from 'bcryptjs';
import { publicInstitution, publicInstitutionMetadata } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { withCachedQuery, invalidateCache } from '@/lib/cache';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { DEFAULT_INSTITUTION_STORAGE_GB, resolveInstitutionStorageQuotaGb } from '@/lib/storage/usage';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || '';
    const plan = searchParams.get('plan') || '';
    const forceRefresh = searchParams.get('refresh') === '1';

    const cacheKey = `api_institutions_public_${search}_${status}_${plan}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 60, async () => {
      let sql = `
        SELECT 
          id, name, slug, domain, location, city, state, contact_email, 
          contact_phone, status, plan_id,
          COALESCE((SELECT COUNT(*)::int FROM institutional_students WHERE deleted_at IS NULL AND institution_id = institutions.id), student_count) as student_count,
          COALESCE((SELECT COUNT(*)::int FROM institutional_staff WHERE institution_id = institutions.id), staff_count) as staff_count,
          max_student_capacity, max_staff_capacity, logo_icon, monthly_fee,
          per_student_fee, base_fee, payment_status, next_due_date, last_paid_at, last_paid_amount, billing_cycle,
          notes, created_at, updated_at
        FROM institutions
        WHERE 1=1
      `;
      const params: any[] = [];

      if (search) {
        params.push(`%${search}%`);
        sql += ` AND (name ILIKE $${params.length} OR location ILIKE $${params.length} OR contact_email ILIKE $${params.length} OR slug ILIKE $${params.length})`;
      }

      if (status) {
        params.push(status);
        sql += ` AND status = $${params.length}`;
      } else {
        sql += ` AND COALESCE(status, '') <> 'archived'`;
      }

      if (plan) {
        params.push(plan);
        sql += ` AND plan_id = $${params.length}`;
      }

      sql += ` ORDER BY created_at DESC;`;

      const institutions = await query(sql, params);
      return { success: true, institutions: institutions.map(publicInstitution) };
    }, { bypassCache: forceRefresh });

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
        'Server-Timing': hit ? 'cache;desc="Distributed Redis / L1 Cache Hit"' : 'db;desc="Institutions query"',
      },
    });
  } catch (error: any) {
    console.error('Error fetching institutions:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch institutions' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireSuperAdmin(request, 'institutions:manage');
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const {
      name,
      slug,
      domain,
      location,
      city,
      state,
      contact_email,
      contact_phone,
      plan_id = 'growth',
      max_student_capacity = 1000,
      max_staff_capacity = 80,
      logo_icon = 'school',
      status = 'pending',
    } = body;

    if (!name || !location) {
      return NextResponse.json(
        { success: false, error: 'Name and location are required' },
        { status: 400 }
      );
    }

    const generatedSlug =
      slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');

    // Get plan fee
    const planRes = await query<{ monthly_price: string }>(
      'SELECT monthly_price FROM subscription_plans WHERE id = $1',
      [plan_id]
    );
    const monthlyFee = planRes[0]?.monthly_price ? parseFloat(planRes[0].monthly_price) : 8999.0;

    const metadata = publicInstitutionMetadata(body.notes);
    metadata.max_storage_gb = resolveInstitutionStorageQuotaGb(metadata) || DEFAULT_INSTITUTION_STORAGE_GB;
    if (typeof body.provisionalPassword === 'string' && body.provisionalPassword.length >= 10) {
      metadata.password_hash = await bcrypt.hash(body.provisionalPassword, 12);
      metadata.must_change_password = true;
    }
    const insertResult = await query(
      `
      INSERT INTO institutions (
        name, slug, domain, location, city, state, contact_email, contact_phone,
        status, plan_id, student_count, staff_count, max_student_capacity,
        max_staff_capacity, logo_icon, monthly_fee, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *;
    `,
      [
        name,
        generatedSlug,
        domain || `${generatedSlug}.alphaeduhub.com`,
        location,
        city || location,
        state || location,
        contact_email || `admin@${generatedSlug}.edu.in`,
        contact_phone || '+91 98000 00000',
        status,
        plan_id,
        0,
        0,
        parseInt(max_student_capacity.toString(), 10),
        parseInt(max_staff_capacity.toString(), 10),
        logo_icon,
        monthlyFee,
        JSON.stringify(metadata),
      ]
    );

    const newInst = insertResult[0];

    // Add activity
    await query(
      `
      INSERT INTO platform_activities (type, title, description, color, institution_id)
      VALUES ($1, $2, $3, $4, $5);
    `,
      [
        'institution_registered',
        'New institution registered',
        `${name} registered for ${plan_id.toUpperCase()} plan`,
        'purple',
        newInst.id,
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
        'INSTITUTION_CREATED',
        `Institution: ${name}`,
        newInst.id,
        `Created institution ${name} with max student capacity ${max_student_capacity}`,
        'info',
      ]
    );

    // Invalidate platform cache
    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache('tenant_ctx_');

    return NextResponse.json({ success: true, institution: publicInstitution(newInst) });
  } catch (error: any) {
    console.error('Error creating institution:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create institution' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
