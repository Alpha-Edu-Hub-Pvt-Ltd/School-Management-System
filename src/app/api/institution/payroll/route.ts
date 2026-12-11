import { getPayrollMonth } from '@/lib/payroll-month';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { invalidateCache } from '@/lib/cache';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: true, payslips: [], staff: [] });
    }

    const [payslips, staff] = await Promise.all([
      query(
        `SELECT p.*, s.full_name as staff_name, s.staff_code, s.designation, s.department
         FROM institutional_salary_slips p
         JOIN institutional_staff s ON s.id = p.staff_id
         WHERE p.institution_id = $1
         ORDER BY p.billing_year DESC, p.created_at DESC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, staff_code, full_name, designation, department, monthly_salary
         FROM institutional_staff
         WHERE institution_id = $1 AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    return NextResponse.json({
      success: true,
      payslips: payslips.map((slip) => ({ ...slip, billing_month: getPayrollMonth(slip.billing_month)?.name ?? slip.billing_month })),
      staff,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to load payroll' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const action = body.action || 'generate_single';
    const month = getPayrollMonth(body.billing_month);
    const billingYear = String(body.billing_year || new Date().getFullYear()).trim();

    if (!month || !/^\d{4}$/.test(billingYear)) {
      return NextResponse.json({ success: false, error: 'A valid payroll month and year are required' }, { status: 400 });
    }

    if (action === 'generate_batch') {
      const staffRows = await query(
        `SELECT id, full_name, monthly_salary FROM institutional_staff WHERE institution_id = $1 AND status = 'active';`,
        [instId]
      );
      let createdCount = 0;

      for (const st of staffRows) {
        const dup = await query(
          `SELECT id FROM institutional_salary_slips
           WHERE institution_id = $1 AND staff_id = $2
             AND LOWER(billing_month::text) = ANY($3::text[]) AND billing_year = $4 LIMIT 1;`,
          [instId, st.id, [String(month.number), String(month.number).padStart(2, '0'), month.name.toLowerCase()], billingYear]
        );
        if (dup.length > 0) continue;

        const monthly = Math.max(0, Number(st.monthly_salary || 0));
        const basicPay = Math.round(monthly * 0.6);
        const hra = Math.round(monthly * 0.25);
        const specialAllowance = Math.max(0, monthly - basicPay - hra);
        const pfDeduction = Math.round(basicPay * 0.12);
        const taxDeduction = monthly > 50000 ? Math.round(monthly * 0.05) : 0;
        const netSalary = Math.max(0, basicPay + hra + specialAllowance - pfDeduction - taxDeduction);
        const ref = `PAY-${billingYear}-${Date.now().toString().slice(-5)}-${createdCount + 1}`;

        await query(
          `INSERT INTO institutional_salary_slips (
             institution_id, staff_id, billing_month, billing_year,
             basic_pay, hra, special_allowance, pf_deduction, tax_deduction,
             other_deductions, net_salary, payment_status, transaction_ref, disbursed_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, 'DISBURSED', $11, NOW());`,
          [instId, st.id, month.number, billingYear, basicPay, hra, specialAllowance, pfDeduction, taxDeduction, netSalary, ref]
        );
        await dispatchInstitutionalPush({
          institutionId: instId,
          targetRoles: ['TEACHER'],
          targetUserIds: [st.id],
          category: 'circular',
          title: 'Salary Slip Published',
          body: `Your payslip for ${month.name} ${billingYear} (₹${netSalary.toLocaleString('en-IN')}) is ready.`,
          route: '/(teacher)/payroll',
        }).catch(() => {});
        createdCount++;
      }

      invalidateCache('api_teacher_');
      return NextResponse.json({ success: true, createdCount, message: `Generated ${createdCount} payslip(s)` });
    }

    // Single payslip
    const {
      staff_id,
      basic_pay = 0,
      hra = 0,
      special_allowance = 0,
      pf_deduction = 0,
      tax_deduction = 0,
      other_deductions = 0,
      payment_status = 'DISBURSED',
      transaction_ref = '',
    } = body;

    if (!staff_id || !isValidUUID(staff_id)) {
      return NextResponse.json({ success: false, error: 'Valid staff member required' }, { status: 400 });
    }

    const staffCheck = await query(
      `SELECT id FROM institutional_staff WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
      [staff_id, instId]
    );
    if (staffCheck.length === 0) {
      return NextResponse.json({ success: false, error: 'Staff member not found' }, { status: 404 });
    }

    const basic = Math.max(0, Number(basic_pay) || 0);
    const h = Math.max(0, Number(hra) || 0);
    const sp = Math.max(0, Number(special_allowance) || 0);
    const pf = Math.max(0, Number(pf_deduction) || 0);
    const tax = Math.max(0, Number(tax_deduction) || 0);
    const other = Math.max(0, Number(other_deductions) || 0);
    const net = Math.max(0, basic + h + sp - pf - tax - other);
    const statusNorm = String(payment_status).toUpperCase();
    const ref = String(transaction_ref || '').trim() || `PAY-${billingYear}-${Date.now().toString().slice(-6)}`;

    const inserted = await query(
      `INSERT INTO institutional_salary_slips (
         institution_id, staff_id, billing_month, billing_year,
         basic_pay, hra, special_allowance, pf_deduction, tax_deduction,
         other_deductions, net_salary, payment_status, transaction_ref, disbursed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *;`,
      [
        instId,
        staff_id,
        month.number,
        billingYear,
        basic,
        h,
        sp,
        pf,
        tax,
        other,
        net,
        statusNorm,
        ref,
        statusNorm === 'DISBURSED' ? new Date().toISOString() : null,
      ]
    );

    if (statusNorm === 'DISBURSED') {
      await dispatchInstitutionalPush({
        institutionId: instId,
        targetRoles: ['TEACHER'],
        targetUserIds: [staff_id],
        category: 'circular',
        title: 'Salary Slip Published',
        body: `Your payslip for ${month.name} ${billingYear} (₹${net.toLocaleString('en-IN')}) has been disbursed.`,
        route: '/(teacher)/payroll',
      }).catch(() => {});
    }

    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, payslip: inserted[0], message: 'Payslip created' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Payroll generation failed' },
      { status: getHttpErrorStatus(err) }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAccountant: true });
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, payment_status = 'DISBURSED' } = body;
    if (!id || !isValidUUID(id)) {
      return NextResponse.json({ success: false, error: 'Payslip ID required' }, { status: 400 });
    }

    const norm = String(payment_status).toUpperCase();
    const updated = await query(
      `UPDATE institutional_salary_slips
       SET payment_status = $1,
           disbursed_at = CASE WHEN $1 = 'DISBURSED' THEN COALESCE(disbursed_at, NOW()) ELSE disbursed_at END
       WHERE id = $2 AND institution_id = $3
       RETURNING *;`,
      [norm, id, instId]
    );

    if (!updated.length) {
      return NextResponse.json({ success: false, error: 'Payslip not found' }, { status: 404 });
    }

    if (norm === 'DISBURSED' && updated[0]?.staff_id) {
      const mLabel = getPayrollMonth(updated[0].billing_month)?.name || updated[0].billing_month;
      await dispatchInstitutionalPush({
        institutionId: instId,
        targetRoles: ['TEACHER'],
        targetUserIds: [String(updated[0].staff_id)],
        category: 'circular',
        title: 'Salary Disbursed',
        body: `Your salary slip for ${mLabel} ${updated[0].billing_year} (₹${Number(updated[0].net_salary || 0).toLocaleString('en-IN')}) has been marked disbursed.`,
        route: '/(teacher)/payroll',
      }).catch(() => {});
    }

    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, payslip: updated[0], message: 'Payslip updated' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to update payslip' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
