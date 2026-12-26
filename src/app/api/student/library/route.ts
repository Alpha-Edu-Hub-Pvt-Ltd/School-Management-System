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
    targetOwnerId: actor?.role === 'student' ? actor.userId : null,
  });
  if (!auth.ok) return auth.response;
  if (!auth.tenantId) {
    return NextResponse.json({ success: false, error: 'Institution context required' }, { status: 400 });
  }

  try {
    const loans = await query(
      `SELECT l.id, l.issued_at, l.due_at, l.returned_at, l.fine_amount, l.fine_paid, l.status,
              b.title, b.author, b.isbn, c.accession_number
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       JOIN library_copies c ON c.id = l.copy_id
       WHERE l.institution_id = $1::uuid AND l.borrower_id = $2::uuid
       ORDER BY l.issued_at DESC
       LIMIT 100;`,
      [auth.tenantId, auth.actor.userId]
    );
    return NextResponse.json({ success: true, loans }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load library records' }, { status: getHttpErrorStatus(error) });
  }
}
