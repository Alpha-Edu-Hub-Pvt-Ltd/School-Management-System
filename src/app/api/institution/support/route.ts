import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant, hasPlatformPermission } from '@/lib/auth/guards';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const queryInstId = searchParams.get('institutionId') || searchParams.get('institution_id');
    const all = searchParams.get('all') === 'true';

    const auth = await requireInstitutionTenant(request, queryInstId, {
      platformPermission: 'support:manage',
    });
    if (!auth.ok) return auth.response;
    if (all && !hasPlatformPermission(auth.actor, 'support:manage')) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const instId = auth.instId;

    let sql = 'SELECT * FROM institution_support_queries';
    const params: any[] = [];

    if (!all && instId) {
      params.push(instId);
      sql += ' WHERE institution_id = $1';
    }

    sql += ' ORDER BY created_at DESC;';

    const tickets = await query(sql, params);
    return NextResponse.json({ success: true, tickets });
  } catch (error: any) {
    console.error('Error fetching support tickets:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch tickets' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      institution_id,
      institution_name,
      contact_email,
      contact_phone,
      subject,
      category = 'Technical',
      priority = 'normal',
      message,
    } = body;

    const auth = await requireInstitutionTenant(request, institution_id);
    if (!auth.ok) return auth.response;

    const targetInstId = institution_id || auth.instId;
    const targetInstName = institution_name || auth.tenant.name || 'Campus Workspace';

    if (!subject || !message) {
      return NextResponse.json(
        { success: false, error: 'Subject and message are required' },
        { status: 400 }
      );
    }

    const ticketNumber = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;

    const res = await query(
      `
      INSERT INTO institution_support_queries (
        ticket_number, institution_id, institution_name, contact_email,
        contact_phone, subject, category, priority, status, message
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *;
    `,
      [
        ticketNumber,
        targetInstId,
        targetInstName || 'Campus Workspace',
        contact_email || null,
        contact_phone || null,
        subject,
        category,
        priority,
        'open',
        message,
      ]
    );

    return NextResponse.json({ success: true, ticket: res[0] });
  } catch (error: any) {
    console.error('Error creating support ticket:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to raise ticket' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, status, resolution } = body;

    const auth = await requireInstitutionTenant(request, undefined, {
      platformPermission: 'support:manage',
    });
    if (!auth.ok) return auth.response;

    if (!id || !isValidUUID(id)) {
      return NextResponse.json(
        { success: false, error: 'Ticket ID required' },
        { status: 400 }
      );
    }

    const res = hasPlatformPermission(auth.actor, 'support:manage')
      ? await query(
          `UPDATE institution_support_queries
           SET status = COALESCE($1, status), resolution = COALESCE($2, resolution), updated_at = NOW()
           WHERE id = $3 RETURNING *;`,
          [status || null, resolution || null, id]
        )
      : await query(
          `UPDATE institution_support_queries
           SET status = COALESCE($1, status), resolution = COALESCE($2, resolution), updated_at = NOW()
           WHERE id = $3 AND institution_id = $4 RETURNING *;`,
          [status || null, resolution || null, id, auth.instId]
        );

    if (res.length === 0) {
      return NextResponse.json({ success: false, error: 'Ticket not found or forbidden' }, { status: 404 });
    }

    return NextResponse.json({ success: true, ticket: res[0] });
  } catch (error: any) {
    console.error('Error updating support ticket:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update ticket' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
