import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import { sanitizeRecordAccountAccess } from '@/lib/security/sanitize';
import bcrypt from 'bcryptjs';
import {
  generateRandomPassword,
  formatTeacherUsername,
  sendFacultyOnboardingEmail,
} from '@/lib/emailjs';
import { syncTeacherSubjectQualifications } from '@/lib/teacherSubjects';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        institution: tenant,
        staff: [],
        stats: {
          totalFaculty: 0,
          teachingStaff: 0,
          adminSupport: 0,
          presentToday: 0,
          avgAttendance: '0.0%',
          monthlyPayroll: '₹0',
          onLeave: 0,
          pendingLeaveRequests: 0,
        },
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const cacheKey = `api_institution_staff_${instId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    const staffMembers = await query(
      `
      SELECT 
        s.id, s.staff_code, s.full_name, s.email, s.phone, s.designation,
        s.staff_type, s.department, s.employment_type, s.date_joined,
        s.reporting_to, s.status, s.avatar_url, s.monthly_salary,
        s.academic_duties, s.attendance_stats, s.leave_details, s.account_access,
        s.created_at
      FROM institutional_staff s
      WHERE s.institution_id = $1
      ORDER BY s.created_at ASC;
      `,
      [instId]
    );

    // Aggregate metrics
    const totalFaculty = staffMembers.length;
    const teachingStaff = staffMembers.filter((s: any) => s.staff_type === 'Teacher').length;
    const adminSupport = staffMembers.filter((s: any) => s.staff_type !== 'Teacher').length;
    const presentToday = staffMembers.filter((s: any) => s.status === 'active').length;

    const safeStaff = staffMembers.map(sanitizeRecordAccountAccess);

    const payload = {
      success: true,
      institution: tenant,
      staff: safeStaff,
      stats: {
        totalFaculty,
        teachingStaff,
        adminSupport,
        presentToday,
      },
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching staff list:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch staff' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { tenant, instId } = auth;

    const body = await request.json();
    const {
      full_name,
      email, // Personal Gmail
      phone,
      designation = 'Teacher',
      staff_type = 'Teacher',
      department = 'General',
      employment_type = 'Full-time',
      monthly_salary = 45000,
      reporting_to = 'Principal',
      registration_number,
      dob = null,
      gender = null,
      blood_group = null,
      emergency_contact = null,
      address = null,
      qualifications = null,
      experience_years = null,
      date_joined = null,
      homeroom_class_id = null,
      primary_subjects = [],
      secondary_subjects = [],
      max_periods_per_week = 30,
    } = body;

    if (!full_name?.trim() || !email?.trim() || !phone?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Full name, email, and phone are required.' },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    let homeroomClass: { id: string; class_grade: string; section: string; class_label: string | null; room_number: string | null; homeroom_teacher_id: string | null } | null = null;
    if (homeroom_class_id && isValidUUID(homeroom_class_id)) {
      const clsRows = await query(
        `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id
         FROM institutional_classes
         WHERE id = $1 AND institution_id = $2
         LIMIT 1;`,
        [homeroom_class_id, instId]
      );
      if (!clsRows[0]) {
        return NextResponse.json(
          { success: false, error: 'Selected homeroom class was not found for this institution.' },
          { status: 400 }
        );
      }
      if (clsRows[0].homeroom_teacher_id) {
        return NextResponse.json(
          { success: false, error: `${clsRows[0].class_label || `${clsRows[0].class_grade} - ${clsRows[0].section}`} already has a homeroom teacher assigned.` },
          { status: 409 }
        );
      }
      homeroomClass = clsRows[0];
    }

    // Determine registration number (staff_code)
    let staff_code = (registration_number || '').trim();
    if (!staff_code) {
      const countRes = await query(
        "SELECT COUNT(*)::int as count FROM institutional_staff WHERE institution_id = $1;",
        [instId]
      );
      const nextNum = parseInt(countRes[0]?.count || 0, 10) + 1;
      staff_code = `FAC-2026-${String(nextNum).padStart(3, '0')}`;
    }

    // Format login username: registration number + @alphaeduhub.in
    const login_username = formatTeacherUsername(staff_code);

    // Generate secure random password
    const rawPassword = body.password || generateRandomPassword(10);
    const passwordHash = await bcrypt.hash(rawPassword, 12);

    const account_access: Record<string, any> = {
      login_username,
      password_hash: passwordHash,
      must_change_password: true,
      credentials_dispatched: false,
      email_dispatched: false,
      email_dispatched_at: null,
      email_status: 'pending',
      created_at: new Date().toISOString(),
    };

    const personalDetails: Record<string, any> = {
      ...(dob ? { dob } : {}),
      ...(gender ? { gender } : {}),
      ...(blood_group ? { blood_group } : {}),
      ...(emergency_contact ? { emergency_contact } : {}),
      ...(address ? { address } : {}),
    };

    const employmentDetails: Record<string, any> = {
      ...(qualifications ? { qualifications } : {}),
      ...(experience_years ? { experience_years } : {}),
    };

    const academicDuties: Record<string, any> = {
      ...(homeroomClass
        ? {
            homeroomClassId: homeroomClass.id,
            homeroomClass: homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
            class_teacher_of: homeroomClass.class_label || `${homeroomClass.class_grade} - ${homeroomClass.section}`,
            roomNumber: homeroomClass.room_number || null,
          }
        : {}),
    };

    const res = await query(
      `
      INSERT INTO institutional_staff (
        institution_id, staff_code, full_name, email, phone, designation,
        staff_type, department, employment_type, reporting_to, monthly_salary,
        date_joined, personal_details, employment_details, academic_duties,
        account_access, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::date, CURRENT_DATE), $13::jsonb, $14::jsonb, $15::jsonb, $16, 'active')
      RETURNING *;
      `,
      [
        instId,
        staff_code,
        full_name,
        normalizedEmail,
        phone.trim(),
        designation,
        staff_type,
        department,
        employment_type,
        reporting_to,
        monthly_salary,
        date_joined || null,
        JSON.stringify(personalDetails),
        JSON.stringify(employmentDetails),
        JSON.stringify(academicDuties),
        JSON.stringify(account_access),
      ]
    );

    const insertedStaff = res[0];

    if ((Array.isArray(primary_subjects) && primary_subjects.length > 0) || (Array.isArray(secondary_subjects) && secondary_subjects.length > 0)) {
      const synced = await syncTeacherSubjectQualifications(instId, insertedStaff.id, {
        primary_subjects,
        secondary_subjects,
        max_periods_per_week,
      });
      const combinedSubjects = Array.from(new Set([...synced.primary_subjects, ...synced.secondary_subjects]));
      const nextDuties = {
        ...academicDuties,
        primary_subjects: synced.primary_subjects,
        secondary_subjects: synced.secondary_subjects,
        subjectsTaught: combinedSubjects,
        subjects: combinedSubjects,
        max_periods_per_week: synced.max_periods_per_week,
      };
      await query(
        `UPDATE institutional_staff SET academic_duties = $1::jsonb WHERE id = $2 AND institution_id = $3;`,
        [JSON.stringify(nextDuties), insertedStaff.id, instId]
      ).catch(() => {});
      insertedStaff.academic_duties = nextDuties;
    }

    if (homeroomClass) {
      await query(
        `UPDATE institutional_classes
         SET homeroom_teacher_id = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [insertedStaff.id, homeroomClass.id, instId]
      );
      invalidateCache('api_institution_classes_');
    }

    // Update staff_count in institutions
    await query(
      `UPDATE institutions 
       SET staff_count = (SELECT COUNT(*) FROM institutional_staff WHERE institution_id = $1)
       WHERE id = $1;`,
      [instId]
    );

    // Send credentials via SMTP directly to faculty's personal Gmail
    const emailResult = await sendFacultyOnboardingEmail({
      toName: full_name,
      toEmail: normalizedEmail,
      username: login_username,
      password: rawPassword,
      registrationNumber: staff_code,
      institutionName: tenant.name,
      designation,
      department,
    });

    if (emailResult.success) {
      account_access.credentials_dispatched = true;
      account_access.email_dispatched = true;
      account_access.email_dispatched_at = new Date().toISOString();
      account_access.email_status = 'delivered';
      await query(
        `UPDATE institutional_staff SET account_access = $1 WHERE id = $2;`,
        [JSON.stringify(account_access), insertedStaff.id]
      );
    } else {
      account_access.email_status = emailResult.message;
      await query(
        `UPDATE institutional_staff SET account_access = $1 WHERE id = $2;`,
        [JSON.stringify(account_access), insertedStaff.id]
      );
    }

    // Invalidate staff and institution caches
    invalidateCache('api_institution_staff_');
    invalidateCache('api_institution_data_');

    return NextResponse.json({
      success: true,
      staff: sanitizeRecordAccountAccess({ ...insertedStaff, account_access }),
      credentials: {
        username: login_username,
        temporary_password: rawPassword,
        registration_number: staff_code,
        email_dispatched: emailResult.success,
        email_status: emailResult.message,
      },
    });
  } catch (error: any) {
    console.error('Error creating staff:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
