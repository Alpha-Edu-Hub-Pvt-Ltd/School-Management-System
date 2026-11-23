import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        notices: [],
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const cacheKey = `api_institution_notices_${instId}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const notices = await query(
      `SELECT id, title, content, target_audience, priority, created_at
       FROM institutional_notices
       WHERE institution_id = $1
       ORDER BY created_at DESC;`,
      [instId]
    );

    const payload = { success: true, notices };
    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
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

    invalidateCache('api_institution_notices_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({ success: true, notice: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create notice' },
      { status: 500 }
    );
  }
}
