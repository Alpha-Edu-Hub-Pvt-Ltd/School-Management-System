import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

const CHANNELS = new Set(['call', 'email', 'whatsapp', 'visit', 'note']);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:view',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  try {
    const followups = await query(
      `SELECT * FROM admission_followups
       WHERE institution_id = $1::uuid AND application_id = $2::uuid
       ORDER BY created_at DESC;`,
      [auth.tenantId, id]
    );
    return NextResponse.json({ success: true, followups });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load follow-ups' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'admissions',
    permission: 'admissions:create',
  });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!auth.tenantId || !isValidUUID(id)) {
    return NextResponse.json({ success: false, error: 'Valid application UUID required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const summary = String(body.summary || '').trim();
    if (!summary) {
      return NextResponse.json({ success: false, error: 'summary is required' }, { status: 400 });
    }
    const channel = CHANNELS.has(String(body.channel || 'call')) ? String(body.channel || 'call') : 'call';

    const appCheck = await query(
      `SELECT id FROM admission_applications WHERE id = $1::uuid AND institution_id = $2::uuid AND deleted_at IS NULL LIMIT 1;`,
      [id, auth.tenantId]
    );
    if (!appCheck.length) {
      return NextResponse.json({ success: false, error: 'Application not found' }, { status: 404 });
    }

    const inserted = await query(
      `INSERT INTO admission_followups
         (institution_id, application_id, staff_id, staff_name, channel, summary, next_followup_at, outcome)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8)
       RETURNING *;`,
      [
        auth.tenantId,
        id,
        auth.actor.userId,
        auth.actor.name || auth.actor.email,
        channel,
        summary,
        body.next_followup_at || null,
        body.outcome ? String(body.outcome).trim() : null,
      ]
    );

    return NextResponse.json({ success: true, followup: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to log follow-up' }, { status: getHttpErrorStatus(error) });
  }
}
