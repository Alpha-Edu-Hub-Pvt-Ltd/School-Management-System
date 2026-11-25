import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { logSecurityEvent } from '@/lib/security/audit';
import { resolveTenant } from '@/lib/tenant';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  sendStudentOnboardingEmail,
} from '@/lib/emailjs';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const body = await request.json();
    const { students } = body;

    if (!Array.isArray(students) || students.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No student records provided for import' },
        { status: 400 }
      );
    }

    // Get current count for this specific institution to generate sequential student codes if missing
    const countRes = await query(
      "SELECT COUNT(*) FROM institutional_students WHERE institution_id = $1;",
      [instId]
    );
    let currentNum = parseInt(countRes[0].count, 10) + 100;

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

      currentNum++;
      const studentCode = s.student_code || s.registration_id || `STU-2026-${String(currentNum).padStart(3, '0')}`;
      const fullName = String(s.full_name || s.name || '').trim();
      const rawCandidateEmail = String(s.student_email || s.email || s.gmail || '').trim();
      const studentEmail = rawCandidateEmail || `${fullName.toLowerCase().replace(/[^a-z0-9]/g, '.')}@student.alphaeduhub.com`;
      const classGrade = s.class_grade || s.class || 'Class 10';
      const section = s.section || 'A';
      const rollNumber = s.roll_number || s.roll_no || String(currentNum % 50 || 1);
      const dob = s.dob || s.date_of_birth || '2011-05-10';
      const gender = s.gender || 'Male';
      const bloodGroup = s.blood_group || 'O+';
      const parentName = s.parent_name || s.guardian_name || `${fullName.split(' ').slice(-1)[0]} Guardian`;
      const parentPhone = s.parent_phone || s.phone || '+91 98123 45678';
      const parentEmail = s.parent_email || 'parent@example.com';
      const emergencyContact = s.emergency_contact || parentPhone;
      const address = s.address || 'Ludhiana, Punjab';
      const feeStatus = String(s.fee_status || 'paid').toLowerCase().includes('due') ? 'due' : 'paid';
      const feeAmountDue = parseFloat(s.fee_amount_due || (feeStatus === 'due' ? 12500 : 0)) || 0;
      const feeAmountPaid = parseFloat(s.fee_amount_paid || (feeStatus === 'paid' ? 45000 : 32500)) || 0;
      const attendance = parseFloat(s.attendance_percentage || s.attendance || 96.5) || 96.5;

      // Generate credentials
      const rawPassword = s.password || generateRandomPassword(10);
      const passwordHash = await bcrypt.hash(rawPassword, 12);
      const loginUsername = `${studentCode.replace(/\s+/g, '')}@alphaeduhub.in`.toLowerCase();

      const account_access: Record<string, any> = {
        login_username: loginUsername,
        password_hash: passwordHash,
        temporary_password: rawPassword,
        must_change_password: true,
        email_dispatched: false,
        email_dispatched_at: null,
        email_status: 'pending',
        created_at: new Date().toISOString(),
      };

      try {
        const insertRes = await query(
          `
          INSERT INTO institutional_students (
            institution_id, student_code, full_name, student_email, class_grade, section,
            roll_number, dob, gender, blood_group, parent_name, parent_phone, parent_email,
            emergency_contact, address, fee_status, fee_amount_due, fee_amount_paid,
            fee_history, grievances, remarks, attendance_percentage, status, account_access, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11, $12, $13,
            $14, $15, $16, $17, $18,
            '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $19, 'active', $20, NOW(), NOW()
          ) RETURNING id;
          `,
          [
            instId, studentCode, fullName, studentEmail, classGrade, section,
            rollNumber, dob, gender, bloodGroup, parentName, parentPhone, parentEmail,
            emergencyContact, address, feeStatus, feeAmountDue, feeAmountPaid,
            attendance, JSON.stringify(account_access),
          ]
        );
        const insertedId = insertRes[0]?.id;
        insertedCount++;

        // Determine candidate email for credentials
        const deliveryTarget = rawCandidateEmail || (parentEmail !== 'parent@example.com' ? parentEmail : '');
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
       SET student_count = (SELECT COUNT(*) FROM institutional_students WHERE institution_id = $1)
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
      { status: 500 }
    );
  }
}
