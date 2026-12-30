import { NextResponse } from 'next/server';
import { authenticateRequest } from '@/lib/auth/guards';
import { fallbackOnOptionalError, getHttpErrorStatus, query } from '@/lib/db';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

function canonicalizeGrade(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^class\s+/i, '')
    .replace(/^grade\s+/i, '')
    .replace(/(\d+)(st|nd|rd|th)\b/gi, '$1')
    .trim();
  return cleaned;
}

/**
 * GET /api/mobile/student-fees
 * Consolidated, Redis-cached fee overview + receipts for mobile student portal.
 * Replaces 3-4 direct PostgREST queries with 1 cached API call.
 */
export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!actor.tenantId || !['student', 'faculty'].includes(actor.role)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const requestedStudentId = searchParams.get('student_id')?.trim();
    const studentId =
      actor.role === 'student' ? actor.userId : requestedStudentId || actor.userId;
    const forceRefresh = searchParams.get('refresh') === '1';

    const instId = actor.tenantId;
    const instCacheKey = `api_mobile_fee_structures_${instId}`;
    const studentCacheKey = `api_mobile_student_fees_${instId}_${studentId}`;

    if (forceRefresh) {
      await Promise.all([
        invalidateCacheAsync(instCacheKey),
        invalidateCacheAsync(studentCacheKey),
      ]);
    }

    // Run Layer 1 (shared fee structures) & Layer 2 (student + receipts) in parallel
    const [
      { data: structures, hit: structHit },
      { data: studentFeeBase, hit: studentHit },
    ] = await Promise.all([
      withCachedQuery(instCacheKey, 300, async () =>
        query<Record<string, unknown>>(
          `SELECT *
           FROM public.institutional_fee_structures
           WHERE institution_id = $1::uuid
           ORDER BY total_annual_fee DESC
           LIMIT 50;`,
          [instId]
        ).catch(fallbackOnOptionalError([]))
      ),
      withCachedQuery(studentCacheKey, 30, async () => {
        const studentRows = await query<{
          id: string;
          institution_id: string;
          class_id: string | null;
          student_code: string;
          full_name: string;
          student_email: string | null;
          parent_phone: string | null;
          emergency_contact: string | null;
          class_grade: string;
          section: string | null;
          fee_status: string | null;
          fee_amount_paid: string | number | null;
          fee_amount_due: string | number | null;
          fee_history: unknown;
        }>(
          `SELECT
             id, institution_id, class_id, student_code, full_name,
             student_email, parent_phone, emergency_contact,
             class_grade, section, fee_status,
             fee_amount_paid, fee_amount_due, fee_history
           FROM public.institutional_students
           WHERE id = $1::uuid
             AND institution_id = $2::uuid
             AND deleted_at IS NULL
           LIMIT 1;`,
          [studentId, instId]
        );

        const student = studentRows[0] || null;
        if (!student) {
          return null;
        }

        const receipts = await query<Record<string, unknown>>(
          `SELECT *
           FROM public.institutional_fee_receipts
           WHERE institution_id = $1::uuid
             AND (student_id = $2::uuid OR student_code = $3)
           ORDER BY payment_date DESC, created_at DESC;`,
          [instId, student.id, student.student_code]
        ).catch(fallbackOnOptionalError([]));

        return { student, receipts };
      }),
    ]);

    let feeOverview: Record<string, unknown> | null = null;
    if (studentFeeBase?.student) {
      const { student, receipts } = studentFeeBase;
      const normalizedGrade = canonicalizeGrade(student.class_grade).toLowerCase();
      const structure =
        (student.class_id
          ? structures.find(
              (s) => s.class_id && String(s.class_id) === String(student.class_id)
            )
          : null) ||
        structures.find(
          (s) =>
            normalizedGrade &&
            canonicalizeGrade(String(s.class_grade || '')).toLowerCase() === normalizedGrade
        ) ||
        null;

      const seenKeys = new Set<string>();
      const mergedReceipts: Record<string, unknown>[] = [];
      for (const r of receipts) {
        const k = r.receipt_number || r.transaction_id || r.id;
        if (k) seenKeys.add(String(k));
        mergedReceipts.push(r);
      }

      if (Array.isArray(student.fee_history)) {
        for (const h of student.fee_history as Array<Record<string, unknown>>) {
          if (!h || typeof h !== 'object') continue;
          const rNum = String(h.receipt_number || h.id || '').trim();
          const txId = String(h.transaction_id || '').trim();
          if ((rNum && seenKeys.has(rNum)) || (txId && seenKeys.has(txId))) continue;
          const amt = Number(h.amount_paid ?? h.amount ?? 0);
          if (!Number.isFinite(amt) || amt <= 0) continue;
          if (rNum) seenKeys.add(rNum);
          const rawPayStatus = String(h.status || 'PAID').toUpperCase();
          mergedReceipts.push({
            id: String(h.id || rNum || `hist-${mergedReceipts.length}`),
            institution_id: instId,
            student_id: student.id,
            student_code: student.student_code,
            receipt_number: rNum || `RCP-${mergedReceipts.length + 1}`,
            title: String(h.title || 'Institutional Fee Payment'),
            term: h.term ? String(h.term) : '',
            payment_date: String(h.date || h.created_at || '').split('T')[0] || '',
            payment_mode: String(h.payment_mode || 'Institutional Counter'),
            transaction_id: txId || undefined,
            amount_paid: amt,
            payment_status:
              rawPayStatus === 'PENDING'
                ? 'PENDING'
                : rawPayStatus === 'FAILED'
                  ? 'FAILED'
                  : 'PAID',
            breakdown:
              h.breakdown && typeof h.breakdown === 'object' ? h.breakdown : {},
          });
        }
      }

      const receiptsPaidTotal = mergedReceipts
        .filter((r) => String(r.payment_status || 'PAID').toUpperCase() === 'PAID')
        .reduce((acc, r) => acc + Number(r.amount_paid || 0), 0);
      const dbAmountPaid = Number(student.fee_amount_paid ?? 0);
      const dbAmountDue =
        student.fee_amount_due !== undefined && student.fee_amount_due !== null
          ? Number(student.fee_amount_due)
          : null;
      const amountPaid = Math.max(dbAmountPaid, receiptsPaidTotal);
      const baseTotalAnnual = Math.max(
        Number(structure?.total_annual_fee ?? 0),
        dbAmountDue !== null ? dbAmountPaid + dbAmountDue : 0,
        amountPaid
      );
      const amountDue =
        receiptsPaidTotal > dbAmountPaid
          ? Math.max(0, baseTotalAnnual - amountPaid)
          : dbAmountDue !== null
            ? dbAmountDue
            : Math.max(0, baseTotalAnnual - amountPaid);
      const totalAnnual = Math.max(baseTotalAnnual, amountPaid + amountDue);

      const rawStatus = String(student.fee_status || '').toLowerCase();
      const hasRecordedPayment = amountPaid > 0 || mergedReceipts.length > 0;
      const resolvedFeeStatus: 'paid' | 'due' | 'partial' | 'unpaid' =
        amountDue <= 0 && amountPaid > 0
          ? 'paid'
          : amountPaid > 0 && amountDue > 0
            ? 'partial'
            : amountDue > 0
              ? rawStatus === 'partial' || hasRecordedPayment
                ? 'partial'
                : 'due'
              : 'unpaid';

      feeOverview = {
        student_id: student.id,
        institution_id: instId,
        student_code: student.student_code,
        student_name: student.full_name || 'Student',
        student_email: student.student_email ?? undefined,
        student_phone: student.parent_phone || student.emergency_contact || undefined,
        class_grade: student.class_grade,
        section: student.section ?? undefined,
        fee_status: resolvedFeeStatus,
        total_annual_fee: totalAnnual,
        amount_paid: amountPaid,
        amount_due: amountDue,
        structure,
        receipts: mergedReceipts,
      };
    }

    return NextResponse.json(
      { success: true, feeOverview },
      {
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Cache': structHit && studentHit ? 'HIT' : 'MISS',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Unable to load student fees' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
