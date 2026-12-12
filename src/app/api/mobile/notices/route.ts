import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { getHttpErrorStatus, query } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    if (!actor.tenantId || !['faculty', 'student'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const category = new URL(request.url).searchParams.get('category');
    if (category && category.length > 100) {
      return NextResponse.json({ success: false, error: 'Invalid notice category' }, { status: 400 });
    }
    const audience = actor.role === 'faculty'
      ? ['all', 'both', 'teachers', 'teacher', 'staff', 'faculty']
      : ['all', 'both', 'students', 'student'];
    const notices = await query(`
      SELECT id, institution_id, title, content, target_audience, priority, category, author,
             is_pinned, is_banner, banner_title, banner_subtitle, banner_tag_1, banner_tag_2,
             banner_tag_3, status, attachment_url, created_at
      FROM institutional_notices
      WHERE institution_id = $1 AND COALESCE(status, 'active') <> 'archived'
        AND (target_audience IS NULL OR LOWER(TRIM(target_audience)) = ANY($2::text[]))
        AND ($3::text IS NULL OR category = $3)
      ORDER BY is_banner DESC NULLS LAST, is_pinned DESC NULLS LAST, created_at DESC
      LIMIT 100;
    `, [actor.tenantId, audience, category === 'All' ? null : category]);
    return NextResponse.json({ success: true, notices }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Unable to load notices' }, { status: getHttpErrorStatus(error) });
  }
}
