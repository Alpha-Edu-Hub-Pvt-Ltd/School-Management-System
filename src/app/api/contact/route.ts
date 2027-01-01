import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { requireSuperAdmin } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

let contactTableInitialized = false;

async function ensureContactInquiriesTable(): Promise<void> {
  if (contactTableInitialized) return;
  await query(`
    CREATE TABLE IF NOT EXISTS platform_contact_inquiries (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(150) NOT NULL,
      school_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      phone VARCHAR(60) NOT NULL,
      message TEXT NOT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'new',
      admin_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE platform_contact_inquiries ADD COLUMN IF NOT EXISTS admin_notes TEXT;
    ALTER TABLE platform_contact_inquiries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON platform_contact_inquiries(created_at DESC);
  `);
  contactTableInitialized = true;
}

const VALID_INQUIRY_STATUSES = new Set(['new', 'in_review', 'contacted', 'closed']);

/**
 * GET /api/contact
 * Super Admin endpoint to list submitted website contact leads.
 */
export async function GET(request: Request) {
  try {
    const auth = await requireSuperAdmin(request, 'support:manage');
    if (!auth.ok) return auth.response;

    await ensureContactInquiriesTable();

    const inquiries = await query<{
      id: string;
      name: string;
      school_name: string;
      email: string;
      phone: string;
      message: string;
      status: string;
      admin_notes: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT id::text, name, school_name, email, phone, message, status, admin_notes, created_at, updated_at
       FROM platform_contact_inquiries
       ORDER BY
         CASE
           WHEN status = 'new' THEN 1
           WHEN status = 'in_review' THEN 2
           WHEN status = 'contacted' THEN 3
           ELSE 4
         END,
         created_at DESC
       LIMIT 150;`
    );

    return NextResponse.json({
      success: true,
      inquiries,
      openCount: inquiries.filter((i) => i.status !== 'closed').length,
    });
  } catch (err) {
    console.error('[CONTACT_API_GET_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load website contact leads.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

/**
 * PATCH /api/contact
 * Super Admin endpoint to review, annotate, or close a submitted contact lead.
 */
export async function PATCH(request: Request) {
  try {
    const auth = await requireSuperAdmin(request, 'support:manage');
    if (!auth.ok) return auth.response;

    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim().toLowerCase();
    const adminNotes =
      typeof body?.admin_notes === 'string' ? body.admin_notes.trim().slice(0, 1000) : null;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json(
        { success: false, error: 'Valid inquiry ID is required.' },
        { status: 400 }
      );
    }

    if (!VALID_INQUIRY_STATUSES.has(status)) {
      return NextResponse.json(
        { success: false, error: 'Invalid inquiry status.' },
        { status: 400 }
      );
    }

    await ensureContactInquiriesTable();

    const updated = await query(
      `UPDATE platform_contact_inquiries
       SET status = $1,
           admin_notes = COALESCE($2, admin_notes),
           updated_at = NOW()
       WHERE id::text = $3
       RETURNING id::text, name, school_name, email, phone, message, status, admin_notes, created_at, updated_at;`,
      [status, adminNotes, id]
    );

    if (updated.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Contact inquiry not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, inquiry: updated[0] });
  } catch (err) {
    console.error('[CONTACT_API_PATCH_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Failed to update contact inquiry status.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

/**
 * POST /api/contact
 * Public inquiry intake with per-IP spam rate limiting.
 */
export async function POST(request: Request) {
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const name = String(body?.name || '').trim();
    const school = String(body?.school || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const phone = String(body?.phone || '').trim();
    const message = String(body?.message || '').trim();

    if (!name || !school || !email || !phone || !message) {
      return NextResponse.json(
        { success: false, error: 'Please complete all required inquiry fields.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid email address.' },
        { status: 400 }
      );
    }

    const clientIp = extractClientIp(request);
    const rl = await rateLimit({
      prefix: 'rl:contact-lead',
      key: clientIp,
      maxRequests: 5,
      windowSeconds: 300,
      failClosed: false,
    });

    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many inquiry submissions. Please try again in ${rl.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rl.retryAfterSeconds),
            'X-RateLimit-Remaining': String(rl.remaining),
          },
        }
      );
    }

    await ensureContactInquiriesTable();

    const rows = await query<{ id: string; created_at: string }>(
      `INSERT INTO platform_contact_inquiries (name, school_name, email, phone, message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, created_at;`,
      [name.slice(0, 150), school.slice(0, 255), email.slice(0, 255), phone.slice(0, 60), message.slice(0, 4000)]
    );

    return NextResponse.json(
      {
        success: true,
        inquiryId: rows[0]?.id || null,
        message: 'Inquiry submitted successfully. Our onboarding team will respond within 24 hours.',
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[CONTACT_API_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'Unable to submit your inquiry right now. Please email support@alphaeduhub.in directly.' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
