import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { isValidUUID } from '@/lib/tenant';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  formatTeacherUsername,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';
import { normalizeStaffPortalRole } from '@/lib/auth/portal-roles';
import { formatStaffCode, getNextGlobalStaffSequence } from '@/lib/staffCodes';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const rl = await rateLimit({
      prefix: 'rl:staff-bulk-upload',
      key: `${instId}:${extractClientIp(request)}`,
      maxRequests: 10,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: `Too many bulk import requests. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { staffMembers } = body;

    if (!Array.isArray(staffMembers) || staffMembers.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No faculty records provided for import.' },
        { status: 400 }
      );
    }

    // Pre-generate & hash temporary onboarding passwords in bounded parallel batches (cost 10)
    // to prevent sequential bcryptjs CPU stalls across large staff imports.
    const rawPasswords = staffMembers.map((row: any) => row.password || generateRandomPassword(10));
    const passwordHashes: string[] = new Array(staffMembers.length);
    const BCRYPT_BATCH_SIZE = 5;
    for (let start = 0; start < rawPasswords.length; start += BCRYPT_BATCH_SIZE) {
      const slice = rawPasswords.slice(start, start + BCRYPT_BATCH_SIZE);
      const hashedSlice = await Promise.all(slice.map((pw: string) => bcrypt.hash(pw, 10)));
      hashedSlice.forEach((h, offset) => {
        passwordHashes[start + offset] = h;
      });
    }

    // Allocate globally unique sequential registration numbers if missing
    let nextSeq = await getNextGlobalStaffSequence();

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
      )
        .trim()
        .toLowerCase();

      if (!fullName) {
        errors.push(`Row ${i + 1}: Missing faculty full name.`);
        continue;
      }
      if (!personalEmail) {
        errors.push(`Row ${i + 1} (${fullName}): Missing personal email / Gmail address.`);
        continue;
      }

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

      const isManualCode = Boolean(providedRegNo);
      let staffCode = providedRegNo || formatStaffCode(nextSeq++);
      let loginUsername = formatTeacherUsername(staffCode, tenant);
      const rawPassword = rawPasswords[i];
      const passwordHash = passwordHashes[i];

      const phone = String(row.phone || row['Phone'] || row.contact || '').trim();
      if (!phone) {
        errors.push(`Row ${i + 1} (${fullName}): Missing phone number.`);
        continue;
      }
      const designation =
        String(row.designation || row['Designation'] || '').trim() || 'Teacher';
      const staffType =
        String(row.staff_type || row['Staff Type'] || '').trim() || 'Teacher';
      const resolvedPortalRole = normalizeStaffPortalRole(
        row.portal_role || row['Portal Role'],
        staffType,
        designation
      );
      const department =
        String(row.department || row['Department'] || '').trim() || 'General';
      const employmentType =
        String(row.employment_type || row['Employment Type'] || 'Full-time').trim();
      const monthlySalary =
        parseFloat(row.monthly_salary || row['Monthly Salary'] || row.salary || '0') || 0;
      const reportingTo =
        String(row.reporting_to || row['Reporting To'] || '').trim();
      const dob = row.dob || row['DOB'] || row['Date of Birth'] || null;
      const gender = row.gender || row['Gender'] || null;
      const homeroomClassId =
        row.homeroom_class_id && isValidUUID(String(row.homeroom_class_id))
          ? String(row.homeroom_class_id)
          : null;

      let homeroomClass: { id: string; class_grade: string; section: string; class_label: string | null; room_number: string | null; homeroom_teacher_id: string | null } | null = null;
      if (homeroomClassId) {
        const clsRows = await query(
          `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
           FROM institutional_classes
           WHERE id = $1 AND institution_id = $2
           LIMIT 1;`,
          [homeroomClassId, instId]
        );
        if (clsRows[0] && !clsRows[0].homeroom_teacher_id) {
          homeroomClass = clsRows[0];
        }
      }

      const personalDetails: Record<string, any> = {
        ...(dob ? { dob } : {}),
        ...(gender ? { gender } : {}),
      };
      const academicDuties: Record<string, any> = homeroomClass
        ? {
            homeroomClassId: homeroomClass.id,
            homeroomClass: homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
            roomNumber: homeroomClass.room_number || null,
          }
        : {};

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
        let insertRes: any[] = [];
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            insertRes = await query(
              `
              INSERT INTO institutional_staff (
                institution_id, staff_code, full_name, email, phone, designation,
                staff_type, portal_role, department, employment_type, reporting_to, monthly_salary,
                personal_details, academic_duties, account_access, status
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15, 'active')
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
                resolvedPortalRole,
                department,
                employmentType,
                reportingTo,
                monthlySalary,
                JSON.stringify(personalDetails),
                JSON.stringify(academicDuties),
                JSON.stringify(accountAccess),
              ]
            );
            break;
          } catch (insErr: any) {
            if (insErr?.code === '23505' && !isManualCode && attempt < 4) {
              nextSeq = Math.max(nextSeq, await getNextGlobalStaffSequence());
              staffCode = formatStaffCode(nextSeq++);
              loginUsername = formatTeacherUsername(staffCode, tenant);
              accountAccess.login_username = loginUsername;
              continue;
            }
            throw insErr;
          }
        }

        const insertedId = insertRes[0].id;
        insertedCount++;

        if (homeroomClass) {
          await query(
            `UPDATE institutional_classes
             SET homeroom_teacher_id = $1, updated_at = NOW()
             WHERE id = $2 AND institution_id = $3 AND homeroom_teacher_id IS NULL;`,
            [insertedId, homeroomClass.id, instId]
          );
          invalidateCache(`api_institution_classes_${instId}`);
        }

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
          portalRole: resolvedPortalRole,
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

    invalidateCache(`api_institution_staff_${instId}`);
    invalidateCache(`api_institution_classes_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache(`api_teacher_dashboard_${instId}`);
    invalidateCache(`api_mobile_bundle_faculty_${instId}`);

    if (insertedCount === 0 && errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: errors[0],
          errors,
          totalProcessed: staffMembers.length,
          insertedCount: 0,
          results: [],
        },
        { status: 400 }
      );
    }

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
