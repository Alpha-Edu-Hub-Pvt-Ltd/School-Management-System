import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  formatTeacherUsername,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const body = await request.json();
    const { staffMembers } = body;

    if (!Array.isArray(staffMembers) || staffMembers.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No faculty records provided for import.' },
        { status: 400 }
      );
    }

    // Get current count to generate sequential registration numbers if missing
    const countRes = await query(
      'SELECT COUNT(*)::int as count FROM institutional_staff WHERE institution_id = $1;',
      [instId]
    );
    let currentNum = parseInt(countRes[0]?.count || 0, 10);

    let insertedCount = 0;
    let emailsSentCount = 0;
    const errors: string[] = [];
    const results: any[] = [];

    for (let i = 0; i < staffMembers.length; i++) {
      const row = staffMembers[i];
      const fullName = String(
        row.full_name || row['Full Name'] || row.name || ''
      ).trim();
      const personalEmail = String(
        row.email ||
          row['Gmail'] ||
          row['Personal Email'] ||
          row['Email'] ||
          row.gmail ||
          ''
      ).trim();

      if (!fullName) {
        errors.push(`Row ${i + 1}: Missing faculty full name.`);
        continue;
      }
      if (!personalEmail) {
        errors.push(`Row ${i + 1} (${fullName}): Missing personal email / Gmail address.`);
        continue;
      }

      currentNum++;
      const providedRegNo = (
        row.registration_number ||
        row['Registration Number'] ||
        row.staff_code ||
        row['Staff Code'] ||
        row.employee_id ||
        ''
      )
        .toString()
        .trim();

      const staffCode = providedRegNo || `FAC-2026-${String(currentNum).padStart(3, '0')}`;
      const loginUsername = formatTeacherUsername(staffCode);
      const rawPassword = row.password || generateRandomPassword(10);
      const passwordHash = await bcrypt.hash(rawPassword, 12);

      const phone = String(row.phone || row['Phone'] || row.contact || '').trim();
      if (!phone) {
        errors.push(`Row ${i + 1} (${fullName}): Missing phone number.`);
        continue;
      }
      const designation =
        String(row.designation || row['Designation'] || 'Teacher').trim();
      const staffType =
        String(row.staff_type || row['Staff Type'] || 'Teacher').trim();
      const department =
        String(row.department || row['Department'] || 'General').trim();
      const employmentType =
        String(row.employment_type || row['Employment Type'] || 'Full-time').trim();
      const monthlySalary =
        parseFloat(row.monthly_salary || row['Monthly Salary'] || row.salary || '0') || 0;
      const reportingTo =
        String(row.reporting_to || row['Reporting To'] || '').trim();

      const accountAccess: Record<string, any> = {
        login_username: loginUsername,
        password_hash: passwordHash,
        must_change_password: true,
        credentials_dispatched: false,
        email_dispatched: false,
        email_dispatched_at: null,
        created_at: new Date().toISOString(),
      };

      try {
        const insertRes = await query(
          `
          INSERT INTO institutional_staff (
            institution_id, staff_code, full_name, email, phone, designation,
            staff_type, department, employment_type, reporting_to, monthly_salary,
            account_access, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'active')
          RETURNING id;
          `,
          [
            instId,
            staffCode,
            fullName,
            personalEmail,
            phone,
            designation,
            staffType,
            department,
            employmentType,
            reportingTo,
            monthlySalary,
            JSON.stringify(accountAccess),
          ]
        );

        const insertedId = insertRes[0].id;
        insertedCount++;

        // Dispatch onboarding email via direct SMTP
        const emailRes = await sendFacultyOnboardingEmail({
          toName: fullName,
          toEmail: personalEmail,
          username: loginUsername,
          password: rawPassword,
          registrationNumber: staffCode,
          institutionName: tenant.name,
          designation,
          department,
        });

        if (emailRes.success) {
          emailsSentCount++;
          accountAccess.credentials_dispatched = true;
          accountAccess.email_dispatched = true;
          accountAccess.email_dispatched_at = new Date().toISOString();
          await query(
            `UPDATE institutional_staff SET account_access = $1 WHERE id = $2;`,
            [JSON.stringify(accountAccess), insertedId]
          );
        }

        results.push({
          full_name: fullName,
          email: personalEmail,
          username: loginUsername,
          registration_number: staffCode,
          temporary_password: rawPassword,
          email_dispatched: emailRes.success,
          email_message: emailRes.message,
        });
      } catch (err: any) {
        errors.push(`Row ${i + 1} (${fullName}): ${err.message}`);
      }
    }

    // Refresh institutional staff count
    await query(
      `UPDATE institutions 
       SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
       WHERE id = $1;`,
      [instId]
    );

    return NextResponse.json({
      success: true,
      totalProcessed: staffMembers.length,
      insertedCount,
      emailsSentCount,
      errors: errors.length > 0 ? errors : undefined,
      results,
    });
  } catch (error: any) {
    console.error('Error during bulk staff onboarding:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Bulk onboarding failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
