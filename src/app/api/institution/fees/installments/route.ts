import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { isValidUUID } from '@/lib/tenant';
import { invalidateCache, withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

let schemaPromise: Promise<void> | null = null;

async function ensureInstallmentSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await query(`
    CREATE TABLE IF NOT EXISTS institutional_fee_installment_plans (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      class_id UUID NOT NULL REFERENCES institutional_classes(id) ON DELETE CASCADE,
      class_grade VARCHAR(64) NOT NULL,
      class_label VARCHAR(120),
      academic_year VARCHAR(32) NOT NULL,
      billing_cycle VARCHAR(24) NOT NULL DEFAULT 'QUARTERLY',
      grace_days INTEGER NOT NULL DEFAULT 10,
      late_fee_type VARCHAR(16) NOT NULL DEFAULT 'FIXED',
      late_fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
      late_fee_cap NUMERIC(10, 2) NOT NULL DEFAULT 1000,
      auto_apply_late_fee BOOLEAN NOT NULL DEFAULT TRUE,
      installments JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (institution_id, class_id, academic_year)
    );
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_fee_late_fee_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
      plan_id UUID REFERENCES institutional_fee_installment_plans(id) ON DELETE SET NULL,
      student_id UUID NOT NULL REFERENCES institutional_students(id) ON DELETE CASCADE,
      student_code VARCHAR(80) NOT NULL,
      student_name VARCHAR(180) NOT NULL,
      installment_code VARCHAR(64) NOT NULL,
      installment_label VARCHAR(120) NOT NULL,
      due_date DATE NOT NULL,
      days_overdue INTEGER NOT NULL DEFAULT 0,
      late_fee_applied NUMERIC(10, 2) NOT NULL DEFAULT 0,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (institution_id, student_id, installment_code)
    );
  `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

interface InstallmentItem {
  code: string;
  label: string;
  due_date: string;
  amount: number;
}

function computeEligibleOverdueItems(params: {
  plans: any[];
  students: any[];
  existingLogs: any[];
  todayStr: string;
}) {
  const { plans, students, existingLogs, todayStr } = params;
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const appliedSet = new Set(existingLogs.map((l: any) => `${l.student_id}::${l.installment_code}`));

  const planByClassId = new Map<string, any>();
  const planByGrade = new Map<string, any>();
  for (const p of plans) {
    if (p.class_id && !planByClassId.has(p.class_id)) planByClassId.set(p.class_id, p);
    const gKey = String(p.class_grade || '').trim().toLowerCase();
    if (gKey && !planByGrade.has(gKey)) planByGrade.set(gKey, p);
  }

  const eligible: Array<{
    plan_id: string;
    student_id: string;
    student_code: string;
    student_name: string;
    class_label: string;
    installment_code: string;
    installment_label: string;
    due_date: string;
    days_overdue: number;
    late_fee: number;
  }> = [];

  for (const stu of students) {
    const plan =
      (stu.class_id && planByClassId.get(stu.class_id)) ||
      planByGrade.get(String(stu.class_grade || '').trim().toLowerCase());
    if (!plan || !plan.auto_apply_late_fee) continue;
    const lateBase = Number(plan.late_fee_amount || 0);
    if (lateBase <= 0) continue;

    const installments: InstallmentItem[] = Array.isArray(plan.installments) ? plan.installments : [];
    const sorted = [...installments].sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
    const graceDays = Math.max(0, Number(plan.grace_days || 0));
    const cap = Math.max(lateBase, Number(plan.late_fee_cap || 1000));
    const paidTotal = Number(stu.fee_amount_paid || 0);

    let cumulativeRequired = 0;
    for (const inst of sorted) {
      const amt = Math.max(0, Number(inst.amount || 0));
      cumulativeRequired += amt;
      if (!inst.due_date || !inst.code) continue;

      const dueMs = new Date(`${String(inst.due_date).slice(0, 10)}T00:00:00Z`).getTime();
      if (Number.isNaN(dueMs)) continue;
      const daysPastDue = Math.floor((todayMs - dueMs) / 86400000);
      if (daysPastDue <= graceDays) continue;

      // Student already paid enough to cover up to this installment
      if (paidTotal >= cumulativeRequired) continue;
      if (appliedSet.has(`${stu.id}::${inst.code}`)) continue;

      const overdueAfterGrace = daysPastDue - graceDays;
      const rawFee =
        String(plan.late_fee_type || 'FIXED').toUpperCase() === 'PER_DAY'
          ? lateBase * overdueAfterGrace
          : lateBase;
      const lateFee = Math.min(cap, Math.round(rawFee));
      if (lateFee <= 0) continue;

      eligible.push({
        plan_id: plan.id,
        student_id: stu.id,
        student_code: stu.student_code,
        student_name: stu.full_name,
        class_label: plan.class_label || `${stu.class_grade || ''}${stu.section ? `-${stu.section}` : ''}`,
        installment_code: inst.code,
        installment_label: inst.label,
        due_date: String(inst.due_date).slice(0, 10),
        days_overdue: daysPastDue,
        late_fee: lateFee,
      });
    }
  }

  return eligible;
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureInstallmentSchema();

    const cacheKey = `api_institution_installments_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
    const [plans, students, lateFeeLogs] = await Promise.all([
      query(
        `SELECT * FROM institutional_fee_installment_plans
         WHERE institution_id = $1
         ORDER BY class_grade ASC, academic_year DESC;`,
        [instId]
      ),
      query(
        `SELECT id, student_code, full_name, class_id, class_grade, section,
                COALESCE(fee_amount_paid, 0) AS fee_amount_paid,
                COALESCE(fee_amount_due, 0) AS fee_amount_due
         FROM institutional_students
         WHERE institution_id = $1 AND deleted_at IS NULL AND LOWER(COALESCE(status, 'active')) = 'active';`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT * FROM institutional_fee_late_fee_logs
         WHERE institution_id = $1
         ORDER BY applied_at DESC
         LIMIT 100;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const eligibleOverdue = computeEligibleOverdueItems({
      plans,
      students,
      existingLogs: lateFeeLogs,
      todayStr,
    });

    return {
      success: true,
      plans,
      lateFeeLogs,
      eligibleOverdue,
    };
    });

    return NextResponse.json(payload, { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load installment plans.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    await ensureInstallmentSchema();
    invalidateCache(`api_institution_installments_${instId}`);
    const body = await request.json();
    const action = String(body?.action || '');

    if (action === 'save_plan') {
      const classId = String(body.class_id || '').trim();
      if (!isValidUUID(classId)) {
        return NextResponse.json({ success: false, error: 'Valid class is required.' }, { status: 400 });
      }
      const clsRows = await query(
        `SELECT id, class_grade, section, class_label, academic_year FROM institutional_classes
         WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
        [classId, instId]
      );
      if (!clsRows.length) {
        return NextResponse.json({ success: false, error: 'Class not found.' }, { status: 404 });
      }
      const cls = clsRows[0];
      const academicYear = String(body.academic_year || cls.academic_year || '2026-2027').trim();
      const billingCycle = ['QUARTERLY', 'TERM', 'MONTHLY'].includes(String(body.billing_cycle || '').toUpperCase())
        ? String(body.billing_cycle).toUpperCase()
        : 'QUARTERLY';
      const graceDays = Math.max(0, Math.min(60, Number(body.grace_days) || 0));
      const lateFeeType = String(body.late_fee_type || 'FIXED').toUpperCase() === 'PER_DAY' ? 'PER_DAY' : 'FIXED';
      const lateFeeAmount = Math.max(0, Number(body.late_fee_amount) || 0);
      const lateFeeCap = Math.max(lateFeeAmount, Number(body.late_fee_cap) || 1000);
      const autoApply = body.auto_apply_late_fee !== false;
      const installments = Array.isArray(body.installments) ? body.installments : [];

      if (installments.length === 0) {
        return NextResponse.json({ success: false, error: 'At least one installment due date is required.' }, { status: 400 });
      }

      const saved = await query(
        `INSERT INTO institutional_fee_installment_plans (
           institution_id, class_id, class_grade, class_label, academic_year,
           billing_cycle, grace_days, late_fee_type, late_fee_amount, late_fee_cap,
           auto_apply_late_fee, installments, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, NOW())
         ON CONFLICT (institution_id, class_id, academic_year)
         DO UPDATE SET
           class_grade = EXCLUDED.class_grade,
           class_label = EXCLUDED.class_label,
           billing_cycle = EXCLUDED.billing_cycle,
           grace_days = EXCLUDED.grace_days,
           late_fee_type = EXCLUDED.late_fee_type,
           late_fee_amount = EXCLUDED.late_fee_amount,
           late_fee_cap = EXCLUDED.late_fee_cap,
           auto_apply_late_fee = EXCLUDED.auto_apply_late_fee,
           installments = EXCLUDED.installments,
           updated_at = NOW()
         RETURNING *;`,
        [
          instId,
          classId,
          cls.class_grade,
          cls.class_label || `${cls.class_grade}${cls.section ? `-${cls.section}` : ''}`,
          academicYear,
          billingCycle,
          graceDays,
          lateFeeType,
          lateFeeAmount,
          lateFeeCap,
          autoApply,
          JSON.stringify(installments),
        ]
      );

      return NextResponse.json({ success: true, plan: saved[0], message: 'Installment plan saved.' });
    }

    if (action === 'apply_overdue_late_fees') {
      const [plans, students, existingLogs] = await Promise.all([
        query(`SELECT * FROM institutional_fee_installment_plans WHERE institution_id = $1;`, [instId]),
        query(
          `SELECT id, student_code, full_name, class_id, class_grade, section,
                  COALESCE(fee_amount_paid, 0) AS fee_amount_paid,
                  COALESCE(fee_amount_due, 0) AS fee_amount_due
           FROM institutional_students
           WHERE institution_id = $1 AND deleted_at IS NULL AND LOWER(COALESCE(status, 'active')) = 'active';`,
          [instId]
        ),
        query(`SELECT student_id, installment_code FROM institutional_fee_late_fee_logs WHERE institution_id = $1;`, [instId]),
      ]);

      const todayStr = new Date().toISOString().slice(0, 10);
      const eligible = computeEligibleOverdueItems({ plans, students, existingLogs, todayStr });

      let appliedCount = 0;
      let totalFineAmount = 0;

      if (eligible.length > 0) {
        const insertedLogs = await query<{ student_id: string; late_fee_applied: string | number }>(
          `INSERT INTO institutional_fee_late_fee_logs (
             institution_id, plan_id, student_id, student_code, student_name,
             installment_code, installment_label, due_date, days_overdue, late_fee_applied
           )
           SELECT
             $1::uuid,
             t.plan_id,
             t.student_id,
             t.student_code,
             t.student_name,
             t.installment_code,
             t.installment_label,
             t.due_date,
             t.days_overdue,
             t.late_fee_applied
           FROM unnest(
             $2::uuid[],
             $3::uuid[],
             $4::text[],
             $5::text[],
             $6::text[],
             $7::text[],
             $8::date[],
             $9::int[],
             $10::numeric[]
           ) AS t(
             plan_id, student_id, student_code, student_name,
             installment_code, installment_label, due_date, days_overdue, late_fee_applied
           )
           ON CONFLICT (institution_id, student_id, installment_code) DO NOTHING
           RETURNING student_id, late_fee_applied;`,
          [
            instId,
            eligible.map((item) => item.plan_id),
            eligible.map((item) => item.student_id),
            eligible.map((item) => item.student_code),
            eligible.map((item) => item.student_name),
            eligible.map((item) => item.installment_code),
            eligible.map((item) => item.installment_label),
            eligible.map((item) => item.due_date),
            eligible.map((item) => item.days_overdue),
            eligible.map((item) => item.late_fee),
          ]
        );

        if (insertedLogs.length > 0) {
          const fineByStudent = new Map<string, number>();
          for (const row of insertedLogs) {
            const fine = Number(row.late_fee_applied || 0);
            appliedCount++;
            totalFineAmount += fine;
            fineByStudent.set(row.student_id, (fineByStudent.get(row.student_id) || 0) + fine);
          }

          const studentIds = Array.from(fineByStudent.keys());
          const fines = studentIds.map((id) => fineByStudent.get(id) || 0);

          await query(
            `UPDATE institutional_students s
             SET fee_amount_due = COALESCE(s.fee_amount_due, 0) + v.fine,
                 fee_status = CASE WHEN COALESCE(s.fee_amount_paid, 0) > 0 THEN 'partial' ELSE 'due' END,
                 updated_at = NOW()
             FROM unnest($2::uuid[], $3::numeric[]) AS v(student_id, fine)
             WHERE s.id = v.student_id AND s.institution_id = $1::uuid;`,
            [instId, studentIds, fines]
          );
        }
      }

      invalidateCache(`api_institution_fees_${instId}`);
      invalidateCache(`api_institution_fees_installments_${instId}`);
      invalidateCache(`api_institution_students_${instId}`);
      invalidateCache(`api_institution_classes_${instId}`);
      invalidateCache(`api_institution_data_${instId}`);
      invalidateCache(`api_mobile_student_fees_${instId}`);

      return NextResponse.json({
        success: true,
        appliedCount,
        totalFineAmount,
        message:
          appliedCount > 0
            ? `Applied ₹${totalFineAmount.toLocaleString('en-IN')} in late fees across ${appliedCount} overdue installment(s).`
            : 'No new overdue installments past grace period.',
      });
    }

    if (action === 'delete_plan') {
      const id = String(body.id || '').trim();
      if (!isValidUUID(id)) return NextResponse.json({ success: false, error: 'Valid plan ID required.' }, { status: 400 });
      await query(`DELETE FROM institutional_fee_installment_plans WHERE id = $1 AND institution_id = $2;`, [id, instId]);
      return NextResponse.json({ success: true, message: 'Installment plan deleted.' });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Installment operation failed.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
