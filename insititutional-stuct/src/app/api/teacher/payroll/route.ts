import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');

    let teacher: any = null;
    if (staffId) {
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, monthly_salary, salary_payroll
         FROM institutional_staff
         WHERE id::text = $1 OR staff_code = $1
         LIMIT 1;`,
        [staffId]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      const tenant = await resolveTenant(request);
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, monthly_salary, salary_payroll
         FROM institutional_staff
         WHERE ($1::uuid IS NULL OR institution_id = $1) AND staff_type = 'Teacher'
         ORDER BY full_name ASC
         LIMIT 1;`,
        [tenant.id || null]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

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
      billingMonth: s.billing_month,
      billingYear: s.billing_year,
      cycle: `${s.billing_month} ${s.billing_year}`,
      basicPay: Number(s.basic_pay),
      hra: Number(s.hra),
      specialAllowance: Number(s.special_allowance),
      grossSalary: Number(s.basic_pay) + Number(s.hra) + Number(s.special_allowance),
      pfDeduction: Number(s.pf_deduction),
      taxDeduction: Number(s.tax_deduction),
      otherDeductions: Number(s.other_deductions),
      totalDeductions: Number(s.pf_deduction) + Number(s.tax_deduction) + Number(s.other_deductions),
      netSalary: Number(s.net_salary),
      paymentStatus: s.payment_status || 'PAID',
      transactionRef: s.transaction_ref || `TXN-${s.billing_year}-${s.id.substring(0, 8).toUpperCase()}`,
      disbursedAt: s.disbursed_at,
    }));

    // If teacher has a recorded monthly_salary, provide breakdown even if slips haven't been generated
    const rawSalary = teacher.monthly_salary ? parseFloat(teacher.monthly_salary) : null;
    let standardBreakdown = null;

    if (rawSalary && !isNaN(rawSalary) && rawSalary > 0) {
      const basic = Math.round(rawSalary * 0.55);
      const hra = Math.round(rawSalary * 0.25);
      const allowance = Math.round(rawSalary * 0.20);
      const pf = Math.round(basic * 0.12);
      const tax = Math.round(rawSalary * 0.05);
      const net = rawSalary - pf - tax;

      standardBreakdown = {
        monthlyGross: rawSalary,
        basicPay: basic,
        hra,
        specialAllowance: allowance,
        pfDeduction: pf,
        taxDeduction: tax,
        estimatedNetSalary: net,
      };
    }

    const latestSlip = formattedSlips.length > 0 ? formattedSlips[0] : (standardBreakdown ? {
      id: `slip-est-${teacher.id.substring(0, 6)}`,
      billingMonth: new Date().toLocaleString('en-US', { month: 'long' }),
      billingYear: new Date().getFullYear(),
      cycle: `${new Date().toLocaleString('en-US', { month: 'long' })} ${new Date().getFullYear()}`,
      basicPay: standardBreakdown.basicPay,
      hra: standardBreakdown.hra,
      specialAllowance: standardBreakdown.specialAllowance,
      grossSalary: standardBreakdown.monthlyGross,
      pfDeduction: standardBreakdown.pfDeduction,
      taxDeduction: standardBreakdown.taxDeduction,
      otherDeductions: 0,
      totalDeductions: standardBreakdown.pfDeduction + standardBreakdown.taxDeduction,
      netSalary: standardBreakdown.estimatedNetSalary,
      paymentStatus: 'PROCESSED',
      transactionRef: `REC-${new Date().getFullYear()}-FAC-${teacher.staff_code || '101'}`,
      disbursedAt: new Date().toISOString(),
    } : null);

    return NextResponse.json({
      success: true,
      teacher: {
        id: teacher.id,
        staff_code: teacher.staff_code,
        full_name: teacher.full_name,
        designation: teacher.designation,
        department: teacher.department,
        monthly_salary: rawSalary,
      },
      salary_net: latestSlip?.netSalary || rawSalary || null,
      latestSlip,
      salarySlips: formattedSlips,
      standardBreakdown,
    });
  } catch (error: any) {
    console.error('Error fetching teacher payroll:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch payroll records.' },
      { status: 500 }
    );
  }
}
