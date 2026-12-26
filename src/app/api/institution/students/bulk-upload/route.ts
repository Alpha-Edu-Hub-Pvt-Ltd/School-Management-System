import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { isValidUUID } from '@/lib/tenant';
import { computeFeeStatus, resolveClassFeeAmount } from '@/lib/feeSync';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  sendStudentOnboardingEmail,
} from '@/lib/emailjs';
import { buildCampusLoginId } from '@/lib/campus-login-id';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, { allowAdmissions: true });
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const rl = await rateLimit({
      prefix: 'rl:students-bulk-upload',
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
    const { students } = body;

    if (!Array.isArray(students) || students.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No student records provided for import' },
        { status: 400 }
      );
    }

    // Get current max sequence & count for this specific institution so deleted codes never collide
    const yearPrefix = new Date().getFullYear().toString().slice(-2);
    const countRes = await query(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(
                MAX(
                  CASE
                    WHEN student_code ~ $2 THEN SUBSTRING(student_code FROM LENGTH($3) + 1)::int
                    ELSE NULL
                  END
                ),
                100
              ) AS max_num
       FROM institutional_students
       WHERE institution_id = $1;`,
      [instId, `^${yearPrefix}[0-9]+$`, yearPrefix]
    );
    let currentNum = Math.max(
      parseInt(String(countRes[0]?.cnt || 0), 10) + 100,
      parseInt(String(countRes[0]?.max_num || 100), 10)
    );

    let insertedCount = 0;
    let emailsSentCount = 0;
    const errors: string[] = [];
    const results: any[] = [];

    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      if (!s.full_name && !s.name) {
        errors.push(`Row ${i + 1}: Missing student name`);
        continue;
      }

      const fullName = String(s.full_name || s.name || '').trim();
      const studentEmail = String(s.student_email || s.email || s.gmail || '').trim().toLowerCase();
      const parentName = String(s.parent_name || s.guardian_name || '').trim();
      const parentPhone = String(s.parent_phone || s.phone || '').trim();

      if (!fullName || !studentEmail || !parentName || !parentPhone) {
        errors.push(`Row ${i + 1}: Missing required permanent fields (full_name, student_email, parent_name, parent_phone)`);
        continue;
      }

      currentNum++;
      const studentCode = String(s.student_code || s.registration_id || `${yearPrefix}${currentNum}`).trim();
      let resolvedClassId: string | null = s.class_id && isValidUUID(String(s.class_id)) ? String(s.class_id) : null;
      let classGrade = s.class_grade || s.class || '';
      let section = s.section || '';
      if (resolvedClassId) {
        const clsRows = await query(
          `SELECT id, class_grade, section FROM institutional_classes WHERE id = $1 AND institution_id = $2 LIMIT 1;`,
          [resolvedClassId, instId]
        );
        if (clsRows[0]) {
          classGrade = clsRows[0].class_grade;
          section = clsRows[0].section;
        } else {
          resolvedClassId = null;
        }
      }
      const rollNumber = s.roll_number || s.roll_no || null;
      const dob = s.dob || s.date_of_birth || null;
      const gender = s.gender || null;
      const bloodGroup = s.blood_group || null;
      const parentEmail = s.parent_email || null;
      const emergencyContact = s.emergency_contact || parentPhone;
      const address = s.address || null;
      const feeAmountPaid = Math.max(0, parseFloat(s.fee_amount_paid || 0) || 0);
      let feeAmountDue = Math.max(0, parseFloat(s.fee_amount_due || 0) || 0);
      if (feeAmountDue === 0 && feeAmountPaid === 0 && (resolvedClassId || classGrade)) {
        const classFee = await resolveClassFeeAmount({
          instId,
          classId: resolvedClassId,
          classGrade,
        });
        if (classFee && classFee > 0) {
          feeAmountDue = classFee;
        }
      }
      const feeStatus = s.fee_status
        ? String(s.fee_status).toLowerCase()
        : computeFeeStatus({ feeAmountDue, feeAmountPaid });
      const attendance = parseFloat(s.attendance_percentage || s.attendance || 100) || 100;

      // Generate credentials
      const rawPassword = s.password || generateRandomPassword(10);
      const passwordHash = await bcrypt.hash(rawPassword, 12);
      const loginUsername = buildCampusLoginId(studentCode, tenant);

      const account_access: Record<string, any> = {
        login_username: loginUsername,
        password_hash: passwordHash,
        must_change_password: true,
        credentials_dispatched: false,
        email_dispatched: false,
        email_dispatched_at: null,
        email_status: 'pending',
        created_at: new Date().toISOString(),
      };

      try {
        const insertRes = await query(
          `
          INSERT INTO institutional_students (
            institution_id, student_code, full_name, student_email, class_id, class_grade, section,
            roll_number, dob, gender, blood_group, parent_name, parent_phone, parent_email,
            emergency_contact, address, fee_status, fee_amount_due, fee_amount_paid,
            fee_history, grievances, remarks, attendance_percentage, status, account_access, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19,
            '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $20, 'active', $21, NOW(), NOW()
          ) RETURNING id;
          `,
          [
            instId, studentCode, fullName, studentEmail, resolvedClassId, classGrade, section,
            rollNumber, dob, gender, bloodGroup, parentName, parentPhone, parentEmail,
            emergencyContact, address, feeStatus, feeAmountDue, feeAmountPaid,
            attendance, JSON.stringify(account_access),
          ]
        );
        if (resolvedClassId) {
          invalidateCache('api_institution_classes_');
        }
        const insertedId = insertRes[0]?.id;
        insertedCount++;

        // Determine candidate email for credentials
        const deliveryTarget = studentEmail || parentEmail || '';
        if (deliveryTarget && deliveryTarget.includes('@') && !deliveryTarget.endsWith('@student.alphaeduhub.com')) {
          try {
            const emailRes = await sendStudentOnboardingEmail({
              toName: fullName,
              toEmail: deliveryTarget,
              username: loginUsername,
              password: rawPassword,
              registrationNumber: studentCode,
              institutionName: tenant.name,
              classGrade,
              section,
              rollNumber,
              parentName,
            });

            if (emailRes.success) {
              emailsSentCount++;
              account_access.credentials_dispatched = true;
              account_access.email_dispatched = true;
              account_access.email_dispatched_at = new Date().toISOString();
              account_access.email_status = 'delivered';
            } else {
              account_access.email_status = emailRes.message;
            }

            if (insertedId) {
              await query(
                `UPDATE institutional_students SET account_access = $1 WHERE id = $2;`,
                [JSON.stringify(account_access), insertedId]
              );
            }
          } catch (e: any) {
            console.error(`Email dispatch error for student ${fullName}:`, e);
          }
        }

        results.push({
          full_name: fullName,
          student_code: studentCode,
          username: loginUsername,
          temporary_password: rawPassword,
          delivery_target: deliveryTarget || 'Saved in Database',
          email_dispatched: account_access.email_dispatched,
        });
      } catch (err: any) {
        errors.push(`Row ${i + 1} (${fullName}): ${err.message}`);
      }
    }

    // Update student_count in institutions
    await query(
      `UPDATE institutions 
       SET student_count = (SELECT COUNT(*) FROM institutional_students WHERE institution_id = $1 AND deleted_at IS NULL)
       WHERE id = $1;`,
      [instId]
    );

    // Invalidate affected caches immediately
    invalidateCache(`api_institution_students_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache('api_institution_students');
    invalidateCache('api_institution_data');
    invalidateCache('api_dashboard');

    await logSecurityEvent({
      actorName: 'Institutional Administrator',
      actorEmail: tenant.domain || 'admin@institution.edu.in',
      action: 'BULK_IMPORT_STUDENTS',
      entity: 'institutional_students',
      details: `Bulk imported ${insertedCount} students into ${tenant.name} via spreadsheet ingestion`,
      ciaPillar: 'INTEGRITY',
      institutionId: instId,
    });

    return NextResponse.json({
      success: true,
      importedCount: insertedCount,
      emailsSentCount,
      results: results.slice(0, 50),
      totalReceived: students.length,
      errors: errors.slice(0, 5),
      message: `Successfully enrolled ${insertedCount} students into the institutional directory (${emailsSentCount} credentials dispatched via Gmail).`,
    });
  } catch (error: any) {
    console.error('Error in bulk student upload:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to process bulk student upload' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
