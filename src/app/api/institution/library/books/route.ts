import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'library',
    permission: 'library:view',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') || '').trim();
    const books = await query(
      `SELECT id, isbn, title, author, publisher, category, edition, published_year,
              shelf_location, total_copies, available_copies, daily_fine_rate, status, created_at
       FROM library_books
       WHERE institution_id = $1::uuid
         AND status = 'active'
         AND ($2::text IS NULL OR title ILIKE $2 OR author ILIKE $2 OR COALESCE(isbn, '') ILIKE $2)
       ORDER BY title ASC
       LIMIT 200;`,
      [auth.tenantId, search ? `%${search}%` : null]
    );
    return NextResponse.json({ success: true, books });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load library books' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  const actor = await authenticateRequest(request);
  const auth = await authorizeRequest(request, {
    actor,
    module: 'library',
    permission: 'library:create',
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || '').trim();
    const author = String(body.author || '').trim();
    if (!title || !author) {
      return NextResponse.json({ success: false, error: 'title and author are required' }, { status: 400 });
    }

    const inserted = await query(
      `INSERT INTO library_books
         (institution_id, isbn, title, author, publisher, category, edition, published_year, shelf_location, daily_fine_rate)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *;`,
      [
        auth.tenantId,
        body.isbn ? String(body.isbn).trim() : null,
        title,
        author,
        body.publisher ? String(body.publisher).trim() : null,
        String(body.category || 'General').trim(),
        body.edition ? String(body.edition).trim() : null,
        body.published_year ? Number(body.published_year) : null,
        body.shelf_location ? String(body.shelf_location).trim() : null,
        Math.max(0, Number(body.daily_fine_rate ?? 5)),
      ]
    );
    return NextResponse.json({ success: true, book: inserted[0] }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to add book' }, { status: getHttpErrorStatus(error) });
  }
}
