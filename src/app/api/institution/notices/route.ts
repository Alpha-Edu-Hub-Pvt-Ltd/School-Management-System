import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, notices: [] }, { headers: { 'X-Cache': 'EMPTY-TENANT' } });
    }

    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get('include_archived') === 'true';

    // Backward-compatible safeguard if 007_soft_archive_columns.sql has not yet run on a DB
    await query(
      `ALTER TABLE institutional_notices
       ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
       ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();`
    ).catch(() => {});

    const cacheKey = `api_institution_notices_${instId}_${includeArchived ? 'all' : 'active'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const notices = await query(
      `SELECT id, title, content, target_audience, priority, category, author, is_pinned, attachment_url, COALESCE(status, 'active') as status, created_at
       FROM institutional_notices
       WHERE institution_id = $1
         AND ($2::boolean = true OR COALESCE(status, 'active') <> 'archived')
       ORDER BY COALESCE(is_pinned, false) DESC, created_at DESC;`,
      [instId, includeArchived]
    );

    const payload = { success: true, notices };
    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch notices' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      title,
      content,
      target_audience = 'all',
      priority = 'normal',
      category = 'Academic',
      author = 'Institutional Admin',
      is_pinned = false,
    } = body;

    if (!title || !content) {
      return NextResponse.json({ success: false, error: 'Title and content are required' }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO institutional_notices (
         institution_id, title, content, target_audience, priority, category, author, is_pinned
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *;`,
      [instId, title.trim(), content.trim(), target_audience, priority, category, author, Boolean(is_pinned)]
    );

    invalidateCache('api_institution_notices_');
    invalidateCache('api_institution_data_');
    invalidateCache('api_teacher_');

    const audLower = String(target_audience || 'all').toLowerCase();
    const targetRoles: Array<'STUDENT' | 'TEACHER'> =
      audLower.includes('teacher') || audLower.includes('staff')
        ? ['TEACHER']
        : audLower.includes('student')
        ? ['STUDENT']
        : ['STUDENT', 'TEACHER'];

    void dispatchInstitutionalPush({
      institutionId: instId,
      title: `New Notice: ${title.trim()}`,
      body: content.trim(),
      category: 'circular',
      targetRoles,
      route: targetRoles.length === 1 && targetRoles[0] === 'TEACHER'
        ? '/(teacher)/notices'
        : targetRoles.length === 1 && targetRoles[0] === 'STUDENT'
          ? '/(student)/notices'
          : '/notices',
      data: { noticeId: result[0]?.id },
    });

    return NextResponse.json({ success: true, notice: result[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create notice' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, is_pinned, title, content, target_audience, priority, category, action } = body;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Notice ID required' }, { status: 400 });
    }

    await query(
      `ALTER TABLE institutional_notices
       ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
       ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();`
    ).catch(() => {});

    const nextStatus = action === 'restore' ? 'active' : null;

    const updated = await query(
      `UPDATE institutional_notices
       SET is_pinned = COALESCE($1, is_pinned),
           title = COALESCE($2, title),
           content = COALESCE($3, content),
           target_audience = COALESCE($4, target_audience),
           priority = COALESCE($5, priority),
           category = COALESCE($6, category),
           status = COALESCE($7, status),
           updated_at = NOW()
       WHERE id = $8 AND institution_id = $9
       RETURNING *;`,
      [
        typeof is_pinned === 'boolean' ? is_pinned : null,
        typeof title === 'string' && title.trim() ? title.trim() : null,
        typeof content === 'string' && content.trim() ? content.trim() : null,
        typeof target_audience === 'string' && target_audience.trim() ? target_audience.trim() : null,
        typeof priority === 'string' && priority.trim() ? priority.trim() : null,
        typeof category === 'string' && category.trim() ? category.trim() : null,
        nextStatus,
        id,
        instId,
      ]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }

    invalidateCache('api_institution_notices_');
    invalidateCache('api_institution_data_');
    invalidateCache('api_teacher_');

    return NextResponse.json({ success: true, notice: updated[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update notice' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Notice ID required' }, { status: 400 });
    }

    await query(
      `ALTER TABLE institutional_notices
       ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
       ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();`
    ).catch(() => {});

    await query(
      `UPDATE institutional_notices SET status = 'archived', updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
      [id, instId]
    );
    invalidateCache('api_institution_notices_');
    invalidateCache('api_teacher_');

    return NextResponse.json({ success: true, archived: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete notice' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
