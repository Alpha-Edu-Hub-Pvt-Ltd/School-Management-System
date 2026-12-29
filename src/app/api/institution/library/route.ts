import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

import { invalidateCache, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

let schemaPromise: Promise<void> | null = null;

async function ensureLibrarySchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await query(`
    CREATE TABLE IF NOT EXISTS institutional_library_books (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      accession_no VARCHAR(64) NOT NULL,
      isbn VARCHAR(40),
      barcode VARCHAR(80),
      title VARCHAR(255) NOT NULL,
      author VARCHAR(255) NOT NULL,
      subject VARCHAR(120),
      category VARCHAR(80) DEFAULT 'General',
      rack_location VARCHAR(80),
      total_copies INTEGER NOT NULL DEFAULT 1,
      available_copies INTEGER NOT NULL DEFAULT 1,
      damaged_copies INTEGER NOT NULL DEFAULT 0,
      lost_copies INTEGER NOT NULL DEFAULT 0,
      unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
      vendor_name VARCHAR(160),
      invoice_number VARCHAR(80),
      status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_library_circulation (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      book_id UUID NOT NULL REFERENCES institutional_library_books(id) ON DELETE CASCADE,
      member_type VARCHAR(16) NOT NULL DEFAULT 'STUDENT',
      member_id UUID,
      member_code VARCHAR(80) NOT NULL,
      member_name VARCHAR(180) NOT NULL,
      class_label VARCHAR(80),
      issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
      due_date DATE NOT NULL,
      return_date DATE,
      renew_count INTEGER NOT NULL DEFAULT 0,
      status VARCHAR(24) NOT NULL DEFAULT 'ISSUED',
      condition_on_return VARCHAR(32),
      fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      fine_waived BOOLEAN NOT NULL DEFAULT FALSE,
      fine_paid BOOLEAN NOT NULL DEFAULT FALSE,
      fee_synced BOOLEAN NOT NULL DEFAULT FALSE,
      remarks TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_library_audits (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      audit_name VARCHAR(180) NOT NULL,
      audited_by VARCHAR(140) DEFAULT 'Operations / Librarian',
      total_expected INTEGER NOT NULL DEFAULT 0,
      total_verified INTEGER NOT NULL DEFAULT 0,
      missing_count INTEGER NOT NULL DEFAULT 0,
      damaged_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      audited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureLibrarySchema();

    const cacheKey = `api_institution_library_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
    const [books, circulation, audits, students, staff] = await Promise.all([
      query(
        `SELECT * FROM institutional_library_books
         WHERE institution_id = $1
         ORDER BY status ASC, created_at DESC;`,
        [instId]
      ),
      query(
        `SELECT c.*,
                b.title AS book_title,
                b.author AS book_author,
                b.accession_no,
                b.isbn,
                b.rack_location,
                b.unit_price,
                CASE
                  WHEN c.status = 'ISSUED' AND c.due_date < CURRENT_DATE
                    THEN (CURRENT_DATE - c.due_date)
                  ELSE 0
                END AS overdue_days
         FROM institutional_library_circulation c
         JOIN institutional_library_books b ON b.id = c.book_id
         WHERE c.institution_id = $1
         ORDER BY CASE c.status WHEN 'ISSUED' THEN 0 WHEN 'RESERVED' THEN 1 ELSE 2 END, c.due_date ASC, c.created_at DESC
         LIMIT 300;`,
        [instId]
      ),
      query(
        `SELECT * FROM institutional_library_audits
         WHERE institution_id = $1
         ORDER BY audited_at DESC
         LIMIT 40;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, student_code, full_name, class_grade, section
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND LOWER(COALESCE(status, 'active')) = 'active'
         ORDER BY class_grade ASC, full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, staff_code, full_name, designation
         FROM institutional_staff
         WHERE institution_id = $1 AND LOWER(COALESCE(status, 'active')) = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const activeBooks = books.filter((b: any) => b.status === 'ACTIVE');
    const totalTitles = activeBooks.length;
    const totalCopies = activeBooks.reduce((s: number, b: any) => s + Number(b.total_copies || 0), 0);
    const availableCopies = activeBooks.reduce((s: number, b: any) => s + Number(b.available_copies || 0), 0);
    const stockValue = activeBooks.reduce(
      (s: number, b: any) => s + Number(b.total_copies || 0) * Number(b.unit_price || 0),
      0
    );

    const activeLoans = circulation.filter((c: any) => c.status === 'ISSUED');
    const overdueLoans = activeLoans.filter((c: any) => Number(c.overdue_days || 0) > 0);
    const unpaidFines = circulation
      .filter((c: any) => Number(c.fine_amount || 0) > 0 && !c.fine_paid && !c.fine_waived)
      .reduce((s: number, c: any) => s + Number(c.fine_amount || 0), 0);

    return {
      success: true,
      books,
      circulation,
      audits,
      students,
      staff,
      summary: {
        totalTitles,
        totalCopies,
        availableCopies,
        activeLoans: activeLoans.length,
        overdueCount: overdueLoans.length,
        unpaidFines,
        stockValue,
      },
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load library directory.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowOperations: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureLibrarySchema();
    invalidateCache(`api_institution_library_${instId}`);
    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'add_book') {
      const title = String(body.title || '').trim();
      const author = String(body.author || '').trim();
      if (!title || !author) {
        return NextResponse.json({ success: false, error: 'Title and author are required.' }, { status: 400 });
      }
      const isbn = String(body.isbn || '').trim() || null;
      const totalCopies = Math.max(1, Number(body.total_copies) || 1);

      // Pre-order / accession duplicate check
      if (isbn && !body.allow_duplicate) {
        const dup = await query(
          `SELECT id, title, accession_no FROM institutional_library_books
           WHERE institution_id = $1 AND isbn = $2 AND status = 'ACTIVE' LIMIT 1;`,
          [instId, isbn]
        );
        if (dup.length > 0) {
          return NextResponse.json(
            { success: false, error: `ISBN already cataloged under ${dup[0].accession_no} (${dup[0].title}).` },
            { status: 409 }
          );
        }
      }

      const countRes = await query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM institutional_library_books WHERE institution_id = $1;`,
        [instId]
      );
      const nextNum = Number(countRes[0]?.cnt || 0) + 1;
      const accessionNo = String(body.accession_no || '').trim() || `LIB-${String(nextNum).padStart(4, '0')}`;

      const inserted = await query(
        `INSERT INTO institutional_library_books (
           institution_id, accession_no, isbn, barcode, title, author, subject, category,
           rack_location, total_copies, available_copies, unit_price, vendor_name, invoice_number
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12, $13)
         RETURNING *;`,
        [
          instId,
          accessionNo,
          isbn,
          String(body.barcode || accessionNo).trim(),
          title,
          author,
          String(body.subject || '').trim() || null,
          String(body.category || 'General').trim(),
          String(body.rack_location || '').trim() || null,
          totalCopies,
          Math.max(0, Number(body.unit_price) || 0),
          String(body.vendor_name || '').trim() || null,
          String(body.invoice_number || '').trim() || null,
        ]
      );

      return NextResponse.json({ success: true, book: inserted[0], message: `Cataloged ${accessionNo}` });
    }

    if (action === 'archive_book') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid book ID required.' }, { status: 400 });
      const nextStatus = body.status === 'ACTIVE' ? 'ACTIVE' : 'ARCHIVED';
      await query(
        `UPDATE institutional_library_books SET status = $1, updated_at = NOW() WHERE id = $2 AND institution_id = $3;`,
        [nextStatus, id, instId]
      );
      return NextResponse.json({ success: true, message: `Book marked ${nextStatus.toLowerCase()}.` });
    }

    if (action === 'issue_book') {
      const bookId = String(body.book_id || '').trim();
      const memberType = body.member_type === 'STAFF' ? 'STAFF' : 'STUDENT';
      const memberId = String(body.member_id || '').trim();
      const days = Math.max(1, Math.min(90, Number(body.loan_days) || 14));

      if (!isValidUUID(bookId) || !isValidUUID(memberId)) {
        return NextResponse.json({ success: false, error: 'Select a valid book and member.' }, { status: 400 });
      }

      const bookRows = await query(
        `SELECT * FROM institutional_library_books WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [bookId, instId]
      );
      if (!bookRows.length || bookRows[0].status !== 'ACTIVE') {
        return NextResponse.json({ success: false, error: 'Book not available.' }, { status: 404 });
      }
      if (Number(bookRows[0].available_copies) <= 0) {
        return NextResponse.json({ success: false, error: 'No copies available on shelf. Place a reservation instead.' }, { status: 409 });
      }

      let memberCode = '';
      let memberName = '';
      let classLabel = '';
      if (memberType === 'STUDENT') {
        const sRows = await query(
          `SELECT id, student_code, full_name, class_grade, section FROM institutional_students
           WHERE id = $1 AND institution_id = $2 AND deleted_at IS NULL LIMIT 1;`,
          [memberId, instId]
        );
        if (!sRows.length) return NextResponse.json({ success: false, error: 'Student not found.' }, { status: 404 });
        memberCode = sRows[0].student_code;
        memberName = sRows[0].full_name;
        classLabel = `${sRows[0].class_grade || ''}${sRows[0].section ? `-${sRows[0].section}` : ''}`;
      } else {
        const stRows = await query(
          `SELECT id, staff_code, full_name, designation FROM institutional_staff
           WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [memberId, instId]
        );
        if (!stRows.length) return NextResponse.json({ success: false, error: 'Staff member not found.' }, { status: 404 });
        memberCode = stRows[0].staff_code;
        memberName = stRows[0].full_name;
        classLabel = stRows[0].designation || 'Faculty';
      }

      // Enforce borrowing limit (3 for Student, 5 for Staff) & block duplicate active title checkout
      const activeMemberLoans = await query(
        `SELECT id, book_id FROM institutional_library_circulation
         WHERE institution_id = $1 AND member_code = $2 AND status = 'ISSUED';`,
        [instId, memberCode]
      );
      const maxLimit = memberType === 'STAFF' ? 5 : 3;
      if (activeMemberLoans.length >= maxLimit) {
        return NextResponse.json(
          { success: false, error: `${memberName} already has ${activeMemberLoans.length}/${maxLimit} active books.` },
          { status: 409 }
        );
      }
      if (activeMemberLoans.some((l: any) => l.book_id === bookId)) {
        return NextResponse.json(
          { success: false, error: `${memberName} already has an active copy of this title.` },
          { status: 409 }
        );
      }

      await query(
        `INSERT INTO institutional_library_circulation (
           institution_id, book_id, member_type, member_id, member_code, member_name, class_label,
           issue_date, due_date, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE, CURRENT_DATE + ($8 || ' days')::interval, 'ISSUED');`,
        [instId, bookId, memberType, memberId, memberCode, memberName, classLabel, String(days)]
      );
      await query(
        `UPDATE institutional_library_books
         SET available_copies = GREATEST(0, available_copies - 1), updated_at = NOW()
         WHERE id = $1 AND institution_id = $2;`,
        [bookId, instId]
      );

      return NextResponse.json({ success: true, message: `Issued "${bookRows[0].title}" to ${memberName}.` });
    }

    if (action === 'renew_book') {
      const loanId = String(body.loan_id || '').trim();
      if (!isValidUUID(loanId)) return NextResponse.json({ success: false, error: 'Valid loan ID required.' }, { status: 400 });
      const rows = await query(
        `SELECT * FROM institutional_library_circulation WHERE id = $1 AND institution_id = $2 AND status = 'ISSUED' LIMIT 1;`,
        [loanId, instId]
      );
      if (!rows.length) return NextResponse.json({ success: false, error: 'Active loan not found.' }, { status: 404 });
      if (Number(rows[0].renew_count || 0) >= 2) {
        return NextResponse.json({ success: false, error: 'Maximum renewal limit (2) reached.' }, { status: 409 });
      }
      await query(
        `UPDATE institutional_library_circulation
         SET due_date = GREATEST(due_date, CURRENT_DATE) + INTERVAL '7 days',
             renew_count = renew_count + 1
         WHERE id = $1 AND institution_id = $2;`,
        [loanId, instId]
      );
      return NextResponse.json({ success: true, message: 'Loan renewed by 7 days.' });
    }

    if (action === 'return_book') {
      const loanId = String(body.loan_id || '').trim();
      const condition = String(body.condition || 'GOOD').toUpperCase();
      const fineAmount = Math.max(0, Number(body.fine_amount) || 0);
      const waiveFine = Boolean(body.waive_fine);
      const syncToFees = Boolean(body.sync_to_fees);

      if (!isValidUUID(loanId)) return NextResponse.json({ success: false, error: 'Valid loan ID required.' }, { status: 400 });

      const rows = await query(
        `SELECT * FROM institutional_library_circulation WHERE id = $1 AND institution_id = $2 AND status = 'ISSUED' LIMIT 1;`,
        [loanId, instId]
      );
      if (!rows.length) return NextResponse.json({ success: false, error: 'Active loan not found.' }, { status: 404 });
      const loan = rows[0];

      const nextStatus = condition === 'LOST' ? 'LOST' : 'RETURNED';
      const synced = Boolean(syncToFees && !waiveFine && fineAmount > 0 && loan.member_type === 'STUDENT' && loan.member_id);

      await query(
        `UPDATE institutional_library_circulation
         SET status = $1,
             return_date = CURRENT_DATE,
             condition_on_return = $2,
             fine_amount = $3,
             fine_waived = $4,
             fine_paid = $5,
             fee_synced = $6,
             remarks = $7
         WHERE id = $8 AND institution_id = $9;`,
        [
          nextStatus,
          condition,
          fineAmount,
          waiveFine,
          !waiveFine && fineAmount === 0,
          synced,
          String(body.remarks || '').trim() || null,
          loanId,
          instId,
        ]
      );

      if (condition === 'LOST') {
        await query(
          `UPDATE institutional_library_books SET lost_copies = lost_copies + 1, updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
          [loan.book_id, instId]
        );
      } else if (condition === 'DAMAGED') {
        await query(
          `UPDATE institutional_library_books SET damaged_copies = damaged_copies + 1, available_copies = available_copies + 1, updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
          [loan.book_id, instId]
        );
      } else {
        await query(
          `UPDATE institutional_library_books SET available_copies = LEAST(total_copies, available_copies + 1), updated_at = NOW() WHERE id = $1 AND institution_id = $2;`,
          [loan.book_id, instId]
        );
      }

      if (synced) {
        await query(
          `UPDATE institutional_students
           SET fee_amount_due = COALESCE(fee_amount_due, 0) + $1,
               fee_status = CASE WHEN COALESCE(fee_amount_paid, 0) > 0 THEN 'partial' ELSE 'due' END,
               updated_at = NOW()
           WHERE id = $2 AND institution_id = $3;`,
          [fineAmount, loan.member_id, instId]
        );
      }

      return NextResponse.json({
        success: true,
        message: synced
          ? `Book ${nextStatus.toLowerCase()} & ₹${fineAmount} fine synced to student Fees.`
          : `Book ${nextStatus.toLowerCase()} successfully.`,
      });
    }

    if (action === 'clear_fine') {
      const loanId = String(body.loan_id || '').trim();
      const mode = body.mode === 'WAIVE' ? 'WAIVE' : 'PAID';
      if (!isValidUUID(loanId)) return NextResponse.json({ success: false, error: 'Valid loan ID required.' }, { status: 400 });
      await query(
        `UPDATE institutional_library_circulation
         SET fine_paid = $1, fine_waived = $2
         WHERE id = $3 AND institution_id = $4;`,
        [mode === 'PAID', mode === 'WAIVE', loanId, instId]
      );
      return NextResponse.json({ success: true, message: mode === 'PAID' ? 'Fine marked paid.' : 'Fine waived.' });
    }

    if (action === 'run_audit') {
      const auditName = String(body.audit_name || '').trim() || `Stock Audit ${new Date().toISOString().slice(0, 10)}`;
      const totalExpected = Math.max(0, Number(body.total_expected) || 0);
      const totalVerified = Math.max(0, Number(body.total_verified) || 0);
      const missingCount = Math.max(0, Number(body.missing_count) || 0);
      const damagedCount = Math.max(0, Number(body.damaged_count) || 0);

      await query(
        `INSERT INTO institutional_library_audits (
           institution_id, audit_name, total_expected, total_verified, missing_count, damaged_count, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7);`,
        [instId, auditName, totalExpected, totalVerified, missingCount, damagedCount, String(body.notes || '').trim() || null]
      );
      return NextResponse.json({ success: true, message: 'Stock audit logged.' });
    }

    return NextResponse.json({ success: false, error: 'Unsupported library action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Library action failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
