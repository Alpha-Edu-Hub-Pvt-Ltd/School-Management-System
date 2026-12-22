import { randomUUID } from 'node:crypto';
import { query, getDbPool, fallbackOnOptionalError } from '@/lib/db';
import {
  CreateFeeTermSchema,
  CreateFeeTermInput,
  CollectFeePaymentSchema,
  CollectFeePaymentInput,
  GenerateQuarterlyInvoicesSchema,
  GenerateQuarterlyInvoicesInput,
} from '@/lib/validations/fee-term';

export interface LateFeeCalculationResult {
  isOverdue: boolean;
  daysPastDue: number;
  gracePeriodExpired: boolean;
  lateFee: number;
}

/**
 * Records a new academic fee schedule period in institutional_schedules.
 */
export async function createFeeTerm(tenantId: string, rawInput: CreateFeeTermInput) {
  const input = CreateFeeTermSchema.parse(rawInput);

  const rows = await query<{ id: string; title: string; event_date: Date | string }>(
    `INSERT INTO institutional_schedules (institution_id, title, description, event_date, category)
     VALUES ($1::uuid, $2, $3, $4::date, 'fee_term')
     RETURNING id::text, title, event_date;`,
    [
      tenantId,
      input.name,
      JSON.stringify({
        termNumber: input.termNumber,
        startDate: input.startDate,
        endDate: input.endDate,
        dueDate: input.dueDate,
        lateFeeGraceDays: input.lateFeeGraceDays,
        lateFeeAmount: input.lateFeeAmount,
        lateFeePerDay: input.lateFeePerDay,
      }),
      input.dueDate,
    ]
  );

  return {
    id: rows[0]?.id || '',
    tenantId,
    name: input.name,
    termNumber: input.termNumber,
    startDate: new Date(input.startDate),
    endDate: new Date(input.endDate),
    dueDate: new Date(input.dueDate),
    lateFeeGraceDays: input.lateFeeGraceDays,
    lateFeeAmount: input.lateFeeAmount,
    lateFeePerDay: input.lateFeePerDay,
  };
}

/**
 * Calculates whether an invoice has breached its grace period and computes the exact late fine.
 */
export function calculateLateFineForInvoice(
  invoice: {
    dueDate: Date;
    feeTerm?: {
      lateFeeGraceDays: number;
      lateFeeAmount: number | string;
      lateFeePerDay: boolean;
    } | null;
  },
  asOfDate: Date = new Date()
): LateFeeCalculationResult {
  const dueTime = new Date(invoice.dueDate).getTime();
  const currentTime = asOfDate.getTime();
  const diffDays = Math.floor((currentTime - dueTime) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return {
      isOverdue: false,
      daysPastDue: 0,
      gracePeriodExpired: false,
      lateFee: 0,
    };
  }

  const graceDays = invoice.feeTerm?.lateFeeGraceDays ?? 10;
  const lateFeeAmount = Number(invoice.feeTerm?.lateFeeAmount ?? 50);
  const isPerDay = invoice.feeTerm?.lateFeePerDay ?? false;

  if (diffDays <= graceDays) {
    return {
      isOverdue: true,
      daysPastDue: diffDays,
      gracePeriodExpired: false,
      lateFee: 0,
    };
  }

  const chargeableDays = diffDays - graceDays;
  const computedFine = isPerDay ? lateFeeAmount * chargeableDays : lateFeeAmount;

  return {
    isOverdue: true,
    daysPastDue: diffDays,
    gracePeriodExpired: true,
    lateFee: computedFine,
  };
}

/**
 * Computes invoice batch summary for active students in a class/grade.
 */
export async function generateQuarterlyInvoicesForClass(
  tenantId: string,
  rawInput: GenerateQuarterlyInvoicesInput
) {
  const input = GenerateQuarterlyInvoicesSchema.parse(rawInput);

  const classRows = await query<{ id: string; class_grade: string }>(
    `SELECT id::text, class_grade FROM institutional_classes WHERE id::text = $1 AND institution_id::text = $2 LIMIT 1;`,
    [input.classGradeId, tenantId]
  ).catch(fallbackOnOptionalError([]));

  const gradeName = classRows[0]?.class_grade || null;
  const students = await query<{ id: string; student_code: string | null; full_name: string | null }>(
    `SELECT id::text, student_code, full_name
     FROM institutional_students
     WHERE institution_id::text = $1
       AND COALESCE(status, 'active') = 'active'
       AND ($2::text IS NULL OR LOWER(TRIM(class_grade)) = LOWER(TRIM($2)));`,
    [tenantId, gradeName]
  );

  return {
    generatedCount: students.length,
    feeTermId: input.feeTermId,
    classGradeId: input.classGradeId,
  };
}

interface InstitutionalPayment {
  tenantId: string;
  studentId: string | null;
  studentCode?: string;
  amount: number;
  paymentMode: string;
  transactionId?: string;
  title?: string;
  term?: string | null;
  breakdown?: object;
  remarks?: string;
}

export class FeePaymentError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function recordInstitutionalPayment(payment: InstitutionalPayment) {
  const cents = Math.round(payment.amount * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new FeePaymentError('Valid positive amount is required', 400);
  const amount = cents / 100;
  const client = await getDbPool().connect();
  try {
    await client.query('BEGIN');
    if (payment.transactionId) {
      // Serialize use of a provider reference across webhook and interactive requests.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0));', [payment.transactionId]);
    }

    const { rows: [student, duplicate] } = await client.query(
      `SELECT s.id, s.class_id, s.student_code, s.full_name, s.class_grade, s.section,
              s.fee_amount_paid, s.fee_amount_due, s.fee_status,
              COALESCE(i.current_academic_year, '2026-2027') as academic_year
       FROM institutional_students s
       LEFT JOIN institutions i ON i.id = s.institution_id
       WHERE s.institution_id::text = $1
         AND s.deleted_at IS NULL
         AND (CASE WHEN $2::text IS NOT NULL THEN s.id::text = $2 ELSE s.student_code = $3 END)
       ORDER BY s.id LIMIT 2 FOR UPDATE OF s;`,
      [payment.tenantId, payment.studentId, payment.studentCode || null]
    );
    if (duplicate) throw new FeePaymentError('Student code identifies more than one student', 409);
    if (!student) throw new FeePaymentError('Student not found', 404);

    if (payment.transactionId) {
      const { rows: [receipt] } = await client.query(
        'SELECT * FROM institutional_fee_receipts WHERE transaction_id = $1 LIMIT 1;',
        [payment.transactionId]
      );
      if (receipt) {
        if (receipt.institution_id !== payment.tenantId || receipt.student_id !== student.id ||
            Number(receipt.amount_paid) !== amount) {
          throw new FeePaymentError('Payment reference is already associated with a different payment', 409);
        }
        await client.query('COMMIT');
        return { receipt, fee_amount_paid: student.fee_amount_paid, fee_amount_due: student.fee_amount_due, fee_status: student.fee_status };
      }
    }

    const resolvedStudentCode = String(student.student_code || payment.studentCode || '').trim();
    if (!resolvedStudentCode) {
      throw new FeePaymentError('Student code is required to record a fee receipt', 400);
    }

    const receiptNumber = `RCP-${randomUUID()}`;
    const resolvedTitle = payment.title?.trim() || 'Institutional Fee Payment';
    const resolvedTerm = payment.term?.trim() || 'Annual Fee';

    const { rows: [balance] } = await client.query(
      `UPDATE institutional_students
       SET fee_amount_paid = COALESCE(fee_amount_paid, 0) + $3,
           fee_amount_due = GREATEST(0, COALESCE(fee_amount_due, 0) - $3),
           fee_status = CASE WHEN COALESCE(fee_amount_due, 0) <= $3 THEN 'paid' ELSE 'partial' END,
           fee_history = COALESCE(fee_history, '[]'::jsonb) || jsonb_build_array(
             jsonb_build_object(
               'id', $4::text,
               'receipt_number', $4::text,
               'title', $5::text,
               'term', $6::text,
               'amount', $3::numeric,
               'amount_paid', $3::numeric,
               'payment_mode', $7::text,
               'transaction_id', $8::text,
               'remarks', $9::text,
               'status', 'PAID',
               'date', CURRENT_DATE::text,
               'created_at', NOW()::text
             )
           ),
           updated_at = NOW()
       WHERE institution_id::text = $1 AND id = $2
       RETURNING fee_amount_paid, fee_amount_due, fee_status;`,
      [
        payment.tenantId,
        student.id,
        amount,
        receiptNumber,
        resolvedTitle,
        resolvedTerm,
        payment.paymentMode,
        payment.transactionId || null,
        payment.remarks ?? null,
      ]
    );
    await client.query(
      `UPDATE institutional_class_enrollments
       SET fee_amount_paid = $3,
           fee_amount_due = $4,
           fee_status = $5,
           updated_at = NOW()
       WHERE institution_id::text = $1 AND student_id = $2 AND status = 'ACTIVE';`,
      [
        payment.tenantId,
        student.id,
        Number(balance?.fee_amount_paid || 0),
        Number(balance?.fee_amount_due || 0),
        balance?.fee_status || 'paid',
      ]
    );
    const { rows: [receipt] } = await client.query(
      `INSERT INTO institutional_fee_receipts (
         institution_id, student_id, student_code, class_id, receipt_number,
         title, term, payment_date, payment_mode, transaction_id,
         amount_paid, payment_status, breakdown, academic_year
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE, $8, $9, $10, 'PAID', $11::jsonb, $12)
       RETURNING *;`,
      [
        payment.tenantId,
        student.id,
        resolvedStudentCode,
        student.class_id || null,
        receiptNumber,
        resolvedTitle,
        resolvedTerm,
        payment.paymentMode,
        payment.transactionId || null,
        amount,
        JSON.stringify(payment.breakdown ?? {}),
        student.academic_year || '2026-2027',
      ]
    );
    await client.query('COMMIT');
    return {
      ...balance,
      receipt: {
        ...receipt,
        student_name: student.full_name,
        class_grade: student.class_grade,
        section: student.section,
      },
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function collectFeePaymentAtomic(tenantId: string, rawInput: CollectFeePaymentInput) {
  const input = CollectFeePaymentSchema.parse(rawInput);
  const result = await recordInstitutionalPayment({
    tenantId, studentId: input.feeInvoiceId, amount: input.amount,
    paymentMode: input.paymentMethod, transactionId: input.razorpayPaymentId, remarks: input.remarks,
  });
  return {
    success: true,
    receiptId: result.receipt.id,
    receiptNumber: result.receipt.receipt_number,
    amountPaid: Number(result.receipt.amount_paid),
    remainingDue: Number(result.fee_amount_due),
    feeStatus: result.fee_status,
  };
}
