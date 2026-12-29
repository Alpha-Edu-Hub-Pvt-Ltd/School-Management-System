import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

let schemaPromise: Promise<void> | null = null;

export async function ensureHandoverSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await query(`
    CREATE TABLE IF NOT EXISTS institutional_cash_handovers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      handover_date DATE NOT NULL,
      expected_cash NUMERIC(12, 2) NOT NULL DEFAULT 0,
      expected_bank NUMERIC(12, 2) NOT NULL DEFAULT 0,
      counted_cash NUMERIC(12, 2) NOT NULL DEFAULT 0,
      variance NUMERIC(12, 2) NOT NULL DEFAULT 0,
      bank_deposit_ref VARCHAR(120),
      deposited_to VARCHAR(140) DEFAULT 'School Bank Account',
      clerk_notes TEXT,
      submitted_by_name VARCHAR(140) DEFAULT 'Finance Desk',
      status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
      verified_by VARCHAR(140),
      verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (institution_id, handover_date)
    );
  `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

const BANK_MODES = new Set(['RAZORPAY', 'UPI', 'ONLINE', 'BANK_TRANSFER', 'NEFT', 'RTGS', 'CARD', 'CHEQUE']);

async function getDayReceiptBreakdown(instId: string, dateStr: string) {
  const rows = await query<{ payment_mode: string; total: string; cnt: string }>(
    `SELECT UPPER(COALESCE(payment_mode, 'CASH')) AS payment_mode,
            COALESCE(SUM(amount_paid), 0)::text AS total,
            COUNT(*)::text AS cnt
     FROM institutional_fee_receipts
     WHERE institution_id = $1
       AND UPPER(COALESCE(payment_status, 'PAID')) = 'PAID'
       AND COALESCE(payment_date::date, created_at::date) = $2::date
     GROUP BY 1;`,
    [instId, dateStr]
  ).catch(fallbackOnOptionalError([]));

  let expectedCash = 0;
  let expectedBank = 0;
  let cashCount = 0;
  let bankCount = 0;

  for (const r of rows) {
    const amt = Number(r.total || 0);
    const cnt = Number(r.cnt || 0);
    if (BANK_MODES.has(r.payment_mode)) {
      expectedBank += amt;
      bankCount += cnt;
    } else {
      expectedCash += amt;
      cashCount += cnt;
    }
  }

  return { expectedCash, expectedBank, cashCount, bankCount };
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureHandoverSchema();

    const { searchParams } = new URL(request.url);
    const rawDate = String(searchParams.get('date') || '').trim();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);

    const [breakdown, history] = await Promise.all([
      getDayReceiptBreakdown(instId, dateStr),
      query(
        `SELECT * FROM institutional_cash_handovers
         WHERE institution_id = $1
         ORDER BY handover_date DESC
         LIMIT 30;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const existingHandover = history.find((h: any) => String(h.handover_date).slice(0, 10) === dateStr) || null;

    return NextResponse.json({
      success: true,
      date: dateStr,
      breakdown,
      existingHandover,
      history,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load cash handover.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'verify_handover') {
      // Strictly Principal / Campus Admin only
      const auth = await requireInstitutionTenant(request);
      if (!auth.ok) return auth.response;
      const { instId } = auth;

      await ensureHandoverSchema();
      const id = String(body?.id || '').trim();
      const status = String(body?.status || '').toUpperCase();
      if (!isValidUUID(id) || !['VERIFIED', 'FLAGGED'].includes(status)) {
        return NextResponse.json({ success: false, error: 'Valid handover ID and status required.' }, { status: 400 });
      }

      await query(
        `UPDATE institutional_cash_handovers
         SET status = $1, verified_by = 'Principal', verified_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [status, id, instId]
      );
      return NextResponse.json({
        success: true,
        message: status === 'VERIFIED' ? 'Cash handover verified.' : 'Cash handover flagged for review.',
      });
    }

    if (action === 'submit_handover') {
      const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
      if (!auth.ok) return auth.response;
      const { instId, actor } = auth;

      await ensureHandoverSchema();
      const rawDate = String(body?.handover_date || '').trim();
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
      const countedCash = Number(body?.counted_cash);
      if (!Number.isFinite(countedCash) || countedCash < 0) {
        return NextResponse.json({ success: false, error: 'Valid counted cash amount is required.' }, { status: 400 });
      }

      const breakdown = await getDayReceiptBreakdown(instId, dateStr);
      const variance = countedCash - breakdown.expectedCash;

      const saved = await query(
        `INSERT INTO institutional_cash_handovers (
           institution_id, handover_date, expected_cash, expected_bank, counted_cash, variance,
           bank_deposit_ref, deposited_to, clerk_notes, submitted_by_name, status
         )
         VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, 'SUBMITTED')
         ON CONFLICT (institution_id, handover_date)
         DO UPDATE SET
           expected_cash = EXCLUDED.expected_cash,
           expected_bank = EXCLUDED.expected_bank,
           counted_cash = EXCLUDED.counted_cash,
           variance = EXCLUDED.variance,
           bank_deposit_ref = EXCLUDED.bank_deposit_ref,
           deposited_to = EXCLUDED.deposited_to,
           clerk_notes = EXCLUDED.clerk_notes,
           submitted_by_name = EXCLUDED.submitted_by_name,
           status = 'SUBMITTED',
           verified_by = NULL,
           verified_at = NULL
         RETURNING *;`,
        [
          instId,
          dateStr,
          breakdown.expectedCash,
          breakdown.expectedBank,
          countedCash,
          variance,
          String(body?.bank_deposit_ref || '').trim() || null,
          String(body?.deposited_to || 'School Bank Account').trim(),
          String(body?.clerk_notes || '').trim() || null,
          actor?.name || 'Finance Desk',
        ]
      );

      return NextResponse.json({
        success: true,
        handover: saved[0],
        message:
          variance === 0
            ? `Drawer closed for ${dateStr} with ₹0 variance. Sent for Principal review.`
            : `Drawer closed for ${dateStr} (Variance: ₹${variance.toLocaleString('en-IN')}). Sent for Principal review.`,
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported handover action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Handover action failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
