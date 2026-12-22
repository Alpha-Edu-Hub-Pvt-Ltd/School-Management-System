import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';
import {
  normalizeNoticeAudience,
  normalizeOptionalBannerField,
  resolveNoticePushTargets,
} from '@/lib/notices';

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

    // Backward-compatible safeguard if 007 / 009 migrations have not yet run on a DB
    await query(
      `ALTER TABLE institutional_notices
       ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
       ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW(),
       ADD COLUMN IF NOT EXISTS is_banner BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS banner_title TEXT,
       ADD COLUMN IF NOT EXISTS banner_subtitle TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_1 TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_2 TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_3 TEXT;`
    ).catch(() => {});

    const cacheKey = `api_institution_notices_${instId}_${includeArchived ? 'all' : 'active'}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const notices = await query(
      `SELECT id, title, content, target_audience, priority, category, author,
              is_pinned, COALESCE(is_banner, false) AS is_banner,
              banner_title, banner_subtitle, banner_tag_1, banner_tag_2, banner_tag_3,
              attachment_url, COALESCE(status, 'active') as status, created_at
       FROM institutional_notices
       WHERE institution_id = $1
         AND ($2::boolean = true OR COALESCE(status, 'active') <> 'archived')
       ORDER BY COALESCE(is_banner, false) DESC, COALESCE(is_pinned, false) DESC, created_at DESC;`,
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
      is_banner = false,
      banner_title,
      banner_subtitle,
      banner_tag_1,
      banner_tag_2,
      banner_tag_3,
    } = body;

    const bannerEnabled = Boolean(is_banner);
    const cleanBannerTitle = normalizeOptionalBannerField(banner_title);
    const cleanBannerSubtitle = normalizeOptionalBannerField(banner_subtitle);
    const cleanTag1 = normalizeOptionalBannerField(banner_tag_1);
    const cleanTag2 = normalizeOptionalBannerField(banner_tag_2);
    const cleanTag3 = normalizeOptionalBannerField(banner_tag_3);

    const effectiveTitle = (typeof title === 'string' ? title.trim() : '') || (bannerEnabled ? (cleanBannerTitle || '') : '');
    const effectiveContent =
      (typeof content === 'string' ? content.trim() : '') ||
      (bannerEnabled ? (cleanBannerSubtitle || cleanBannerTitle || effectiveTitle) : '');

    if (!effectiveTitle || !effectiveContent) {
      return NextResponse.json({ success: false, error: 'Title and content are required' }, { status: 400 });
    }

    const canonicalAudience = normalizeNoticeAudience(target_audience);
    const effectivePinned = typeof is_pinned === 'boolean' && !bannerEnabled ? is_pinned : bannerEnabled ? true : false;

    const result = await query(
      `INSERT INTO institutional_notices (
         institution_id, title, content, target_audience, priority, category, author,
         is_pinned, is_banner, banner_title, banner_subtitle, banner_tag_1, banner_tag_2, banner_tag_3
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *;`,
      [
        instId,
        effectiveTitle,
        effectiveContent,
        canonicalAudience,
        priority,
        category,
        author,
        effectivePinned,
        bannerEnabled,
        bannerEnabled ? cleanBannerTitle : null,
        bannerEnabled ? cleanBannerSubtitle : null,
        bannerEnabled ? cleanTag1 : null,
        bannerEnabled ? cleanTag2 : null,
        bannerEnabled ? cleanTag3 : null,
      ]
    );

    invalidateCache('api_institution_notices_');
    invalidateCache('api_institution_data_');
    invalidateCache('api_teacher_');
    invalidateCache('api_mobile_bundle_');

    const { targetRoles, route } = resolveNoticePushTargets(canonicalAudience, bannerEnabled);

    void dispatchInstitutionalPush({
      institutionId: instId,
      title: bannerEnabled ? `Banner: ${cleanBannerTitle || effectiveTitle}` : `New Notice: ${effectiveTitle}`,
      body: bannerEnabled ? (cleanBannerSubtitle || effectiveContent) : effectiveContent,
      category: 'circular',
      targetRoles,
      route,
      data: { noticeId: result[0]?.id, isBanner: bannerEnabled },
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
    const {
      id,
      is_pinned,
      is_banner,
      banner_title,
      banner_subtitle,
      banner_tag_1,
      banner_tag_2,
      banner_tag_3,
      title,
      content,
      target_audience,
      priority,
      category,
      action,
    } = body;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Notice ID required' }, { status: 400 });
    }

    await query(
      `ALTER TABLE institutional_notices
       ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
       ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW(),
       ADD COLUMN IF NOT EXISTS is_banner BOOLEAN NOT NULL DEFAULT FALSE,
       ADD COLUMN IF NOT EXISTS banner_title TEXT,
       ADD COLUMN IF NOT EXISTS banner_subtitle TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_1 TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_2 TEXT,
       ADD COLUMN IF NOT EXISTS banner_tag_3 TEXT;`
    ).catch(() => {});

    const nextStatus = action === 'restore' ? 'active' : null;
    const hasBannerToggle = typeof is_banner === 'boolean';
    const nextPinned =
      typeof is_pinned === 'boolean'
        ? is_pinned
        : hasBannerToggle
        ? is_banner
        : null;

    const updated = await query(
      `UPDATE institutional_notices
       SET is_pinned = COALESCE($1, is_pinned),
           is_banner = COALESCE($2, is_banner),
           title = COALESCE($3, title),
           content = COALESCE($4, content),
           target_audience = COALESCE($5, target_audience),
           priority = COALESCE($6, priority),
           category = COALESCE($7, category),
           status = COALESCE($8, status),
           banner_title = CASE WHEN $9::boolean THEN $10 ELSE banner_title END,
           banner_subtitle = CASE WHEN $11::boolean THEN $12 ELSE banner_subtitle END,
           banner_tag_1 = CASE WHEN $13::boolean THEN $14 ELSE banner_tag_1 END,
           banner_tag_2 = CASE WHEN $15::boolean THEN $16 ELSE banner_tag_2 END,
           banner_tag_3 = CASE WHEN $17::boolean THEN $18 ELSE banner_tag_3 END,
           updated_at = NOW()
       WHERE id = $19 AND institution_id = $20
       RETURNING *;`,
      [
        nextPinned,
        hasBannerToggle ? is_banner : null,
        typeof title === 'string' && title.trim() ? title.trim() : null,
        typeof content === 'string' && content.trim() ? content.trim() : null,
        typeof target_audience === 'string' && target_audience.trim()
          ? normalizeNoticeAudience(target_audience)
          : null,
        typeof priority === 'string' && priority.trim() ? priority.trim() : null,
        typeof category === 'string' && category.trim() ? category.trim() : null,
        nextStatus,
        banner_title !== undefined,
        normalizeOptionalBannerField(banner_title),
        banner_subtitle !== undefined,
        normalizeOptionalBannerField(banner_subtitle),
        banner_tag_1 !== undefined,
        normalizeOptionalBannerField(banner_tag_1),
        banner_tag_2 !== undefined,
        normalizeOptionalBannerField(banner_tag_2),
        banner_tag_3 !== undefined,
        normalizeOptionalBannerField(banner_tag_3),
        id,
        instId,
      ]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }

    invalidateCache(`api_institution_notices_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);
    invalidateCache(`api_mobile_bundle_parent_${instId}`);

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

    const archived = await query(
      `UPDATE institutional_notices
       SET status = 'archived', updated_at = NOW()
       WHERE id = $1 AND institution_id = $2
       RETURNING id, status;`,
      [id, instId]
    );
    if (!archived.length) {
      return NextResponse.json({ success: false, error: 'Notice not found' }, { status: 404 });
    }

    invalidateCache(`api_institution_notices_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_student_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);
    invalidateCache(`api_mobile_bundle_parent_${instId}`);

    return NextResponse.json({ success: true, archived: true, notice: archived[0] });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to archive notice' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
