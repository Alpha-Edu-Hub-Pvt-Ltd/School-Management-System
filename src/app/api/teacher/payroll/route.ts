import { getPayrollMonth } from '@/lib/payroll-month';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');

    const auth = await resolveAuthorizedTeacher(
      request,
      staffId,
      'id, institution_id, staff_code, full_name, designation, department, email, phone, monthly_salary, salary_payroll'
    );
    if (!auth.ok) return auth.response;
    const teacher: any = auth.teacher;

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    const cacheKey = `api_teacher_payroll_${teacher.institution_id}_${teacher.id}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 60, async () => {
    // 1. Fetch recorded salary slips
    const slips = await query(
      `SELECT id, institution_id, staff_id, billing_month, billing_year,
              basic_pay, hra, special_allowance, pf_deduction, tax_deduction,
              other_deductions, net_salary, payment_status, transaction_ref,
              disbursed_at, created_at
       FROM institutional_salary_slips
       WHERE staff_id = $1
       ORDER BY billing_year DESC, created_at DESC;`,
      [teacher.id]
    );

    const formattedSlips = slips.map((s: any) => ({
      id: s.id,
      billingMonth: getPayrollMonth(s.billing_month)?.name ?? s.billing_month,
      billingYear: s.billing_year,
      cycle: `${getPayrollMonth(s.billing_month)?.name ?? s.billing_month} ${s.billing_year}`,
      basicPay: Number(s.basic_pay),
      hra: Number(s.hra),
      specialAllowance: Number(s.special_allowance),
      grossSalary: Number(s.basic_pay) + Number(s.hra) + Number(s.special_allowance),
      pfDeduction: Number(s.pf_deduction),
      taxDeduction: Number(s.tax_deduction),
      otherDeductions: Number(s.other_deductions),
      totalDeductions: Number(s.pf_deduction) + Number(s.tax_deduction) + Number(s.other_deductions),
      netSalary: Number(s.net_salary),
      paymentStatus: s.payment_status || 'PENDING',
      transactionRef: s.transaction_ref || null,
      disbursedAt: s.disbursed_at || null,
    }));

    const rawSalary = teacher.monthly_salary ? parseFloat(teacher.monthly_salary) : null;
    const monthlySalary = rawSalary !== null && Number.isFinite(rawSalary) && rawSalary > 0 ? rawSalary : null;
    const latestSlip = formattedSlips.length > 0 ? formattedSlips[0] : null;

    return {
      success: true,
      teacher: {
        id: teacher.id,
        staff_code: teacher.staff_code,
        full_name: teacher.full_name,
        designation: teacher.designation,
        department: teacher.department,
        monthly_salary: monthlySalary,
      },
      salary_net: latestSlip?.netSalary ?? monthlySalary,
      latestSlip,
      salarySlips: formattedSlips,
      standardBreakdown: null,
    };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    console.error('Error fetching teacher payroll:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch payroll records.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
