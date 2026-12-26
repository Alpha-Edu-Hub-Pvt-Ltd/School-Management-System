import { getPayrollMonth } from '@/lib/payroll-month';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { authenticateRequest } from '@/lib/auth/guards';
import { authorizeRequest } from '@/lib/auth/permissions';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { dispatchInstitutionalPush } from '@/lib/pushNotifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const auth = await authorizeRequest(request, {
      actor,
      module: 'payroll',
      permission: 'payroll:view',
    });
    if (!auth.ok) return auth.response;
    const instId = auth.tenantId;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'A valid institution context is required.' }, { status: 400 });
    }

    const cacheKey = `api_institution_payroll_${instId}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
      const [payslips, staff] = await Promise.all([
        query(
          `SELECT p.*, s.full_name as staff_name, s.staff_code, s.designation, s.department
           FROM institutional_salary_slips p
           JOIN institutional_staff s ON s.id = p.staff_id
           WHERE p.institution_id = $1
           ORDER BY p.billing_year DESC, p.created_at DESC;`,
          [instId]
        ),
        query(
          `SELECT id, staff_code, full_name, designation, department, monthly_salary
           FROM institutional_staff
           WHERE institution_id = $1 AND status = 'active'
           ORDER BY full_name ASC;`,
          [instId]
        ),
      ]);

      return {
        success: true,
        payslips: payslips.map((slip) => ({ ...slip, billing_month: getPayrollMonth(slip.billing_month)?.name ?? slip.billing_month })),
        staff,
      };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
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
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const auth = await authorizeRequest(request, {
      actor,
      module: 'payroll',
      permission: 'payroll:create',
    });
    if (!auth.ok) return auth.response;
    const instId = auth.tenantId;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const action = body.action || 'generate_single';
    const month = getPayrollMonth(body.billing_month);
    const billingYear = String(body.billing_year ?? '').trim();

    if (!month || !/^\d{4}$/.test(billingYear)) {
      return NextResponse.json({ success: false, error: 'A valid payroll month and year are required' }, { status: 400 });
    }

    if (action === 'generate_batch') {
      return NextResponse.json(
        { success: false, error: 'Batch payroll generation requires salary components and payroll rules stored for each staff member. No default salary formulas are applied.' },
        { status: 409 }
      );
    }

    // Single payslip
    const {
      staff_id,
      basic_pay,
      hra,
      special_allowance,
      pf_deduction,
      tax_deduction,
      other_deductions,
      payment_status,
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

    const salaryComponents = [basic_pay, hra, special_allowance, pf_deduction, tax_deduction, other_deductions];
    if (salaryComponents.some((value) => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0)) {
      return NextResponse.json({ success: false, error: 'All salary components must be explicitly supplied as valid non-negative amounts.' }, { status: 400 });
    }
    if (!['PENDING', 'DISBURSED'].includes(String(payment_status || '').toUpperCase())) {
      return NextResponse.json({ success: false, error: 'A valid payment status is required.' }, { status: 400 });
    }
    const basic = Number(basic_pay);
    const h = Number(hra);
    const sp = Number(special_allowance);
    const pf = Number(pf_deduction);
    const tax = Number(tax_deduction);
    const other = Number(other_deductions);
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

    await dispatchInstitutionalPush({
      institutionId: instId,
      targetRoles: ['TEACHER'],
      targetUserIds: [staff_id],
      category: 'circular',
      title: statusNorm === 'DISBURSED' ? 'Salary Disbursed' : 'Salary Slip Ready',
      body: `${month.name} ${billingYear} payslip (₹${net.toLocaleString('en-IN')}) ${statusNorm === 'DISBURSED' ? 'has been disbursed' : 'is ready'}.`,
      route: '/(teacher)/payroll',
    }).catch(() => {});

    invalidateCache('api_institution_payroll');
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
    const actor = await authenticateRequest(request);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (actor.role === 'student' || actor.role === 'parent') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    const auth = await authorizeRequest(request, {
      actor,
      module: 'payroll',
      permission: ['payroll:edit', 'payroll:approve'],
      mode: 'any',
    });
    if (!auth.ok) return auth.response;
    const instId = auth.tenantId;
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
        body: `${mLabel} ${updated[0].billing_year} payslip (₹${Number(updated[0].net_salary || 0).toLocaleString('en-IN')}) has been disbursed.`,
        route: '/(teacher)/payroll',
      }).catch(() => {});
    }

    invalidateCache('api_institution_payroll');
    invalidateCache('api_teacher_');
    return NextResponse.json({ success: true, payslip: updated[0], message: 'Payslip updated' });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to update payslip' },
      { status: getHttpErrorStatus(err) }
    );
  }
}
