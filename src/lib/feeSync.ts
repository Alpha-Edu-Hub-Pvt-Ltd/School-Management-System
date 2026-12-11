import { query } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';

export type CanonicalFeeStatus = 'paid' | 'partial' | 'due' | 'unpaid';

/**
 * Derive canonical fee status strictly from numerical balances.
 * A zero-balance student with zero payments defaults to `'unpaid'`, never `'paid'`.
 */
export function computeFeeStatus({
  feeAmountDue,
  feeAmountPaid,
}: {
  feeAmountDue: number;
  feeAmountPaid: number;
}): CanonicalFeeStatus {
  const due = Number(feeAmountDue) || 0;
  const paid = Number(feeAmountPaid) || 0;

  if (due <= 0 && paid > 0) return 'paid';
  if (paid > 0 && due > 0) return 'partial';
  if (due > 0) return 'due';
  return 'unpaid';
}

/**
 * Look up the configured annual fee total from `institutional_fee_structures`
 * by exact `class_id` first, then falling back to `class_grade` inside the tenant.
 */
export async function resolveClassFeeAmount({
  instId,
  classId,
  classGrade,
}: {
  instId: string;
  classId?: string | null;
  classGrade?: string | null;
}): Promise<number | null> {
  if (classId && isValidUUID(classId)) {
    const byClassId = await query<{ total_annual_fee: string | number }>(
      `SELECT total_annual_fee
       FROM institutional_fee_structures
       WHERE institution_id = $1 AND class_id = $2
       ORDER BY created_at DESC
       LIMIT 1;`,
      [instId, classId]
    );
    if (byClassId[0] !== undefined) {
      return Math.max(0, Number(byClassId[0].total_annual_fee || 0));
    }
  }

  const normalizedGrade = (classGrade || '').trim();
  if (normalizedGrade) {
    const byGrade = await query<{ total_annual_fee: string | number }>(
      `SELECT total_annual_fee
       FROM institutional_fee_structures
       WHERE institution_id = $1
         AND LOWER(TRIM(class_grade)) = LOWER(TRIM($2))
       ORDER BY created_at DESC
       LIMIT 1;`,
      [instId, normalizedGrade]
    );
    if (byGrade[0] !== undefined) {
      return Math.max(0, Number(byGrade[0].total_annual_fee || 0));
    }
  }

  return null;
}

/**
 * Propagate a class fee structure's annual fee across matching active students
 * and their active class enrollments, subtracting any amounts already paid.
 */
export async function syncClassFeeStructureToStudents({
  instId,
  classId,
  classGrade,
  totalAnnualFee,
}: {
  instId: string;
  classId?: string | null;
  classGrade?: string | null;
  totalAnnualFee: number;
}): Promise<{ updatedStudentIds: string[]; updatedCount: number }> {
  const cleanTotal = Math.max(0, Number(totalAnnualFee) || 0);
  const validClassId = classId && isValidUUID(classId) ? classId : null;
  const cleanGrade = (classGrade || '').trim() || null;

  if (!validClassId && !cleanGrade) {
    return { updatedStudentIds: [], updatedCount: 0 };
  }

  let updatedStudents: Array<{
    id: string;
    fee_amount_paid: string | number;
    fee_amount_due: string | number;
    fee_status: string;
  }> = [];

  if (validClassId) {
    updatedStudents = await query(
      `UPDATE institutional_students
       SET fee_amount_due = GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)),
           fee_status = CASE
             WHEN GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) <= 0
              AND COALESCE(fee_amount_paid, 0) > 0 THEN 'paid'
             WHEN COALESCE(fee_amount_paid, 0) > 0
              AND GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) > 0 THEN 'partial'
             WHEN GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) > 0 THEN 'due'
             ELSE 'unpaid'
           END,
           updated_at = NOW()
       WHERE institution_id = $1
         AND LOWER(COALESCE(status, 'active')) = 'active'
         AND (
           class_id = $2::uuid
           OR (
             class_id IS NULL
             AND $4::text IS NOT NULL
             AND LOWER(TRIM(COALESCE(class_grade, ''))) = LOWER(TRIM($4::text))
           )
         )
       RETURNING id, fee_amount_paid, fee_amount_due, fee_status;`,
      [instId, validClassId, cleanTotal, cleanGrade]
    );
  } else if (cleanGrade) {
    updatedStudents = await query(
      `UPDATE institutional_students
       SET fee_amount_due = GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)),
           fee_status = CASE
             WHEN GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) <= 0
              AND COALESCE(fee_amount_paid, 0) > 0 THEN 'paid'
             WHEN COALESCE(fee_amount_paid, 0) > 0
              AND GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) > 0 THEN 'partial'
             WHEN GREATEST(0, $3::numeric - COALESCE(fee_amount_paid, 0)) > 0 THEN 'due'
             ELSE 'unpaid'
           END,
           updated_at = NOW()
       WHERE institution_id = $1
         AND LOWER(COALESCE(status, 'active')) = 'active'
         AND LOWER(TRIM(COALESCE(class_grade, ''))) = LOWER(TRIM($2::text))
       RETURNING id, fee_amount_paid, fee_amount_due, fee_status;`,
      [instId, cleanGrade, cleanTotal]
    );
  }

  const updatedIds = updatedStudents.map((s) => s.id);
  if (updatedIds.length > 0) {
    await query(
      `UPDATE institutional_class_enrollments e
       SET fee_amount_paid = COALESCE(s.fee_amount_paid, 0),
           fee_amount_due = COALESCE(s.fee_amount_due, 0),
           fee_status = s.fee_status,
           updated_at = NOW()
       FROM institutional_students s
       WHERE e.student_id = s.id
         AND e.institution_id = $1
         AND e.status = 'ACTIVE'
         AND s.id = ANY($2::uuid[]);`,
      [instId, updatedIds]
    );
  }

  return { updatedStudentIds: updatedIds, updatedCount: updatedIds.length };
}
