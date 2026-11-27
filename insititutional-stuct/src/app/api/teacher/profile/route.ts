import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const teacherId = searchParams.get('id') || searchParams.get('staff_id');

    let teacher: any = null;
    if (teacherId) {
      const res = await query(
        `SELECT * FROM institutional_staff WHERE id::text = $1 OR staff_code = $1 LIMIT 1;`,
        [teacherId]
      );
      if (res.length > 0) teacher = res[0];
    } else {
      const allTeachers = await query(
        `SELECT * FROM institutional_staff ORDER BY full_name ASC LIMIT 1;`
      );
      if (allTeachers.length > 0) teacher = allTeachers[0];
    }

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    let personalDetails: any = {};
    try {
      personalDetails = typeof teacher.personal_details === 'string'
        ? JSON.parse(teacher.personal_details)
        : (teacher.personal_details || {});
    } catch {}

    let leaveDetails: any = {};
    try {
      leaveDetails = typeof teacher.leave_details === 'string'
        ? JSON.parse(teacher.leave_details)
        : (teacher.leave_details || {});
    } catch {}

    const enrichedTeacher = {
      ...teacher,
      personal_details: personalDetails,
      leave_details: leaveDetails,
      address: personalDetails.address || personalDetails.residential_address || null,
      emergency_contact: personalDetails.emergency_contact?.phone || personalDetails.emergency_contact?.name || (typeof personalDetails.emergency_contact === 'string' ? personalDetails.emergency_contact : null),
      date_of_birth: personalDetails.dob || personalDetails.date_of_birth || null,
      academic_qualifications: personalDetails.qualifications || personalDetails.academic_qualifications || null,
      blood_group: personalDetails.blood_group || null,
      alt_phone: personalDetails.alt_phone || null,
      bio: personalDetails.bio || null,
      leave_balance: leaveDetails.casual_leave_balance !== undefined ? leaveDetails.casual_leave_balance : null,
      salary_net: teacher.monthly_salary ? parseFloat(teacher.monthly_salary) : null,
    };

    return NextResponse.json({
      success: true,
      teacher: enrichedTeacher,
    });
  } catch (error: any) {
    console.error('Error fetching teacher profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch teacher profile.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const {
      id,
      staff_code,
      full_name,
      phone,
      email,
      designation,
      department,
      personal_details,
      address,
      emergency_contact,
      date_of_birth,
      dob,
      academic_qualifications,
      qualifications,
      blood_group,
      alt_phone,
      bio,
    } = body;

    const targetId = id || staff_code;
    if (!targetId) {
      return NextResponse.json(
        { success: false, error: 'Staff ID or code is required.' },
        { status: 400 }
      );
    }

    // Fetch existing teacher
    const existing = await query(
      'SELECT * FROM institutional_staff WHERE id::text = $1 OR staff_code = $1 LIMIT 1;',
      [targetId]
    );

    if (!existing.length) {
      return NextResponse.json(
        { success: false, error: 'Teacher not found.' },
        { status: 404 }
      );
    }

    let existingPersonal: any = {};
    try {
      existingPersonal = typeof existing[0].personal_details === 'string'
        ? JSON.parse(existing[0].personal_details)
        : (existing[0].personal_details || {});
    } catch {}

    const directPersonalUpdates: any = {};
    if (address !== undefined) directPersonalUpdates.address = address;
    if (emergency_contact !== undefined) directPersonalUpdates.emergency_contact = emergency_contact;
    if (date_of_birth !== undefined || dob !== undefined) directPersonalUpdates.dob = date_of_birth || dob;
    if (academic_qualifications !== undefined || qualifications !== undefined) directPersonalUpdates.qualifications = academic_qualifications || qualifications;
    if (blood_group !== undefined) directPersonalUpdates.blood_group = blood_group;
    if (alt_phone !== undefined) directPersonalUpdates.alt_phone = alt_phone;
    if (bio !== undefined) directPersonalUpdates.bio = bio;

    const mergedPersonal = {
      ...existingPersonal,
      ...(typeof personal_details === 'object' && personal_details !== null ? personal_details : {}),
      ...directPersonalUpdates,
    };

    const updated = await query(
      `
      UPDATE institutional_staff
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        email = COALESCE($3, email),
        designation = COALESCE($4, designation),
        department = COALESCE($5, department),
        personal_details = $6,
        updated_at = NOW()
      WHERE id::text = $7 OR staff_code = $7
      RETURNING *;
      `,
      [
        full_name ?? null,
        phone ?? null,
        email ?? null,
        designation ?? null,
        department ?? null,
        JSON.stringify(mergedPersonal),
        targetId,
      ]
    );

    // Record audit event
    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'FACULTY_PROFILE_UPDATED', $3, $4, $5, 'info', NOW());`,
        [
          updated[0].full_name,
          updated[0].email,
          `Faculty: ${updated[0].full_name}`,
          updated[0].id,
          `Faculty personal dossier updated for ${updated[0].full_name}`,
        ]
      );
    } catch {}

    let updatedLeaveDetails: any = {};
    try {
      updatedLeaveDetails = typeof updated[0].leave_details === 'string'
        ? JSON.parse(updated[0].leave_details)
        : (updated[0].leave_details || {});
    } catch {}

    const enrichedUpdatedTeacher = {
      ...updated[0],
      personal_details: mergedPersonal,
      leave_details: updatedLeaveDetails,
      address: mergedPersonal.address || mergedPersonal.residential_address || null,
      emergency_contact: mergedPersonal.emergency_contact?.phone || mergedPersonal.emergency_contact?.name || (typeof mergedPersonal.emergency_contact === 'string' ? mergedPersonal.emergency_contact : null),
      date_of_birth: mergedPersonal.dob || mergedPersonal.date_of_birth || null,
      academic_qualifications: mergedPersonal.qualifications || mergedPersonal.academic_qualifications || null,
      blood_group: mergedPersonal.blood_group || null,
      alt_phone: mergedPersonal.alt_phone || null,
      bio: mergedPersonal.bio || null,
      leave_balance: updatedLeaveDetails.casual_leave_balance !== undefined ? updatedLeaveDetails.casual_leave_balance : null,
      salary_net: updated[0].monthly_salary ? parseFloat(updated[0].monthly_salary) : null,
    };

    return NextResponse.json({
      success: true,
      teacher: enrichedUpdatedTeacher,
    });
  } catch (error: any) {
    console.error('Error updating teacher profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update teacher profile.' },
      { status: 500 }
    );
  }
}
