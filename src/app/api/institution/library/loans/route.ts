import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus } from '@/lib/db';
import { nextInstitutionCounter } from '@/lib/db/counters';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { isValidUUID } from '@/lib/tenant';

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
    const loans = await query(
      `SELECT l.*, b.title, b.author, c.accession_number
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       JOIN library_copies c ON c.id = l.copy_id
       WHERE l.institution_id = $1::uuid
       ORDER BY CASE WHEN l.status IN ('issued', 'overdue') THEN 0 ELSE 1 END, l.due_at ASC
       LIMIT 200;`,
      [auth.tenantId]
    );
    return NextResponse.json({ success: true, loans });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Failed to load loans' }, { status: getHttpErrorStatus(error) });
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

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action === 'return' ? 'return' : 'issue';

    await client.query('BEGIN');

    if (action === 'return') {
      const loanId = String(body.loan_id || '').trim();
      if (!isValidUUID(loanId)) {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: false, error: 'Valid loan_id UUID required' }, { status: 400 });
      }
      const loanRes = await client.query(
        `SELECT l.*, b.daily_fine_rate
         FROM library_loans l
         JOIN library_books b ON b.id = l.book_id
         WHERE l.id = $1::uuid AND l.institution_id = $2::uuid AND l.status IN ('issued', 'overdue')
         LIMIT 1 FOR UPDATE;`,
        [loanId, auth.tenantId]
      );
      const loan = loanRes.rows[0];
      if (!loan) {
        await client.query('ROLLBACK');
        return NextResponse.json({ success: false, error: 'Active loan not found' }, { status: 404 });
      }
      const overdueDays = Math.max(
        0,
        Math.floor((Date.now() - new Date(loan.due_at).getTime()) / (1000 * 60 * 60 * 24))
      );
      const fineAmount = overdueDays * Number(loan.daily_fine_rate || 5);

      const updated = await client.query(
        `UPDATE library_loans
         SET status = 'returned', returned_at = NOW(), returned_to = $1, fine_amount = $2
         WHERE id = $3::uuid RETURNING *;`,
        [auth.actor.userId, fineAmount, loanId]
      );
      await client.query(`UPDATE library_copies SET status = 'available' WHERE id = $1::uuid;`, [loan.copy_id]);
      await client.query(`UPDATE library_books SET available_copies = available_copies + 1, updated_at = NOW() WHERE id = $1::uuid;`, [loan.book_id]);
      await client.query('COMMIT');
      return NextResponse.json({ success: true, loan: updated.rows[0], overdueDays, fineAmount });
    }

    // Issue flow
    const copyId = String(body.copy_id || '').trim();
    const bookId = String(body.book_id || '').trim();
    const borrowerId = String(body.borrower_id || '').trim();
    const borrowerType = body.borrower_type === 'staff' ? 'staff' : 'student';
    const dueDays = Math.min(90, Math.max(1, Number(body.due_days || 14)));

    if (!isValidUUID(borrowerId) || (!isValidUUID(copyId) && !isValidUUID(bookId))) {
      await client.query('ROLLBACK');
      return NextResponse.json({ success: false, error: 'borrower_id and copy_id (or book_id) are required' }, { status: 400 });
    }

    let copyRes;
    if (isValidUUID(copyId)) {
      copyRes = await client.query(
        `SELECT id, book_id FROM library_copies
         WHERE id = $1::uuid AND institution_id = $2::uuid AND status = 'available' LIMIT 1 FOR UPDATE;`,
        [copyId, auth.tenantId]
      );
    } else {
      // Auto-create accession copy if issuing by book_id and copies are empty? No — only issue available physical copy.
      copyRes = await client.query(
        `SELECT id, book_id FROM library_copies
         WHERE book_id = $1::uuid AND institution_id = $2::uuid AND status = 'available' LIMIT 1 FOR UPDATE;`,
        [bookId, auth.tenantId]
      );
    }

    let copy = copyRes.rows[0];
    if (!copy && isValidUUID(bookId) && body.auto_accession === true) {
      const { formatted: accession } = await nextInstitutionCounter(auth.tenantId, 'library_copy', {
        prefix: 'LIB-',
        client,
      });
      const created = await client.query(
        `INSERT INTO library_copies (institution_id, book_id, accession_number, status)
         VALUES ($1::uuid, $2::uuid, $3, 'available') RETURNING id, book_id;`,
        [auth.tenantId, bookId, accession]
      );
      copy = created.rows[0];
    }

    if (!copy) {
      await client.query('ROLLBACK');
      return NextResponse.json({ success: false, error: 'No available copy found for this book.' }, { status: 409 });
    }

    const dueAt = new Date(Date.now() + dueDays * 24 * 60 * 60 * 1000).toISOString();
    const inserted = await client.query(
      `INSERT INTO library_loans
         (institution_id, copy_id, book_id, borrower_type, borrower_id, borrower_name, issued_by, due_at, status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6, $7, $8, 'issued')
       RETURNING *;`,
      [auth.tenantId, copy.id, copy.book_id, borrowerType, borrowerId, body.borrower_name || null, auth.actor.userId, dueAt]
    );
    await client.query(`UPDATE library_copies SET status = 'issued' WHERE id = $1::uuid;`, [copy.id]);
    await client.query(
      `UPDATE library_books SET available_copies = GREATEST(0, available_copies - 1), updated_at = NOW() WHERE id = $1::uuid;`,
      [copy.book_id]
    );
    await client.query('COMMIT');
    return NextResponse.json({ success: true, loan: inserted.rows[0] }, { status: 201 });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return NextResponse.json({ success: false, error: 'Failed to process library loan' }, { status: getHttpErrorStatus(error) });
  } finally {
    client.release();
  }
}
