import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const queryInstId = searchParams.get('institutionId') || searchParams.get('institution_id');
    const all = searchParams.get('all') === 'true';

    let instId = queryInstId;
    if (!instId && !all) {
      const tenant = await resolveTenant(request);
      instId = tenant.id;
    }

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
      { status: 500 }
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

    let targetInstId = institution_id;
    let targetInstName = institution_name;

    if (!targetInstId) {
      const tenant = await resolveTenant(request);
      targetInstId = tenant.id;
      targetInstName = tenant.name || 'Campus Tenant';
    }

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
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, status, resolution } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Ticket ID required' },
        { status: 400 }
      );
    }

    const res = await query(
      `
      UPDATE institution_support_queries
      SET 
        status = COALESCE($1, status),
        resolution = COALESCE($2, resolution),
        updated_at = NOW()
      WHERE id = $3
      RETURNING *;
    `,
      [status || null, resolution || null, id]
    );

    return NextResponse.json({ success: true, ticket: res[0] });
  } catch (error: any) {
    console.error('Error updating support ticket:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update ticket' },
      { status: 500 }
    );
  }
}
