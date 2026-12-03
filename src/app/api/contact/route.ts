import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';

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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created ON platform_contact_inquiries(created_at DESC);
  `);
  contactTableInitialized = true;
}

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
