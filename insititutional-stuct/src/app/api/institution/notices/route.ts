import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const notices = await query(
      `SELECT id, title, content, target_audience, priority, created_at
       FROM institutional_notices
       WHERE institution_id = $1
       ORDER BY created_at DESC;`,
      [instId]
    );
    return NextResponse.json({ success: true, notices });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch notices' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const body = await request.json();
    const { title, content, target_audience = 'all', priority = 'normal' } = body;

    if (!title || !content) {
      return NextResponse.json(
        { success: false, error: 'Title and content are required' },
        { status: 400 }
      );
    }

    const result = await query(
      `INSERT INTO institutional_notices (institution_id, title, content, target_audience, priority)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [instId, title, content, target_audience, priority]
    );

    return NextResponse.json({ success: true, notice: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create notice' },
      { status: 500 }
    );
  }
}
