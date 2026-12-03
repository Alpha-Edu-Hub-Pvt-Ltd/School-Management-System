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

/**
 * Records a fee receipt and atomically updates student balance in institutional_students.
 */
export async function collectFeePaymentAtomic(
  tenantId: string,
  rawInput: CollectFeePaymentInput
) {
  const input = CollectFeePaymentSchema.parse(rawInput);
  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const stuRows = await client.query(
      `SELECT id::text, student_code, full_name, first_name, last_name,
              class_grade, section, fee_amount_due::text, fee_amount_paid::text
       FROM institutional_students
       WHERE institution_id::text = $1 AND id::text = $2
       LIMIT 1;`,
      [tenantId, input.feeInvoiceId]
    );

    const stu = stuRows.rows[0] as
      | {
          id: string;
          student_code: string | null;
          full_name: string | null;
          first_name: string | null;
          last_name: string | null;
          class_grade: string | null;
          section: string | null;
          fee_amount_due: string | null;
          fee_amount_paid: string | null;
        }
      | undefined;
    if (!stu) {
      throw new Error('Student or fee ledger account not found for this tenant.');
    }

    const currentDue = parseFloat(stu.fee_amount_due || '0');
    const currentPaid = parseFloat(stu.fee_amount_paid || '0');
    const newPaid = currentPaid + input.amount;
    const newDue = Math.max(0, currentDue - input.amount);
    const nextStatus = newDue <= 0 ? 'paid' : 'partial';
    const receiptNo = `RCP-${Date.now().toString(36).toUpperCase()}`;
    const studentName =
      stu.full_name?.trim() || [stu.first_name, stu.last_name].filter(Boolean).join(' ') || 'Student';

    await client.query(
      `UPDATE institutional_students
       SET fee_amount_paid = $1,
           fee_amount_due = $2,
           fee_status = $3,
           updated_at = NOW()
       WHERE id::text = $4;`,
      [newPaid, newDue, nextStatus, stu.id]
    );

    const receiptRes = await client.query(
      `INSERT INTO institutional_fee_receipts (
         institution_id, student_id, receipt_number, student_name,
         class_grade, section, amount_paid, payment_mode, remarks, status
       )
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, 'paid')
       RETURNING id::text;`,
      [
        tenantId,
        stu.id,
        receiptNo,
        studentName,
        stu.class_grade || 'General',
        stu.section || 'A',
        input.amount,
        input.paymentMethod,
        input.remarks || null,
      ]
    );

    await client.query('COMMIT');

    return {
      success: true,
      receiptId: receiptRes.rows[0]?.id || '',
      receiptNumber: receiptNo,
      amountPaid: input.amount,
      remainingDue: newDue,
      feeStatus: nextStatus,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
