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

    let personalDetails = {};
    try {
      personalDetails = typeof teacher.personal_details === 'string'
        ? JSON.parse(teacher.personal_details)
        : (teacher.personal_details || {});
    } catch {}

    return NextResponse.json({
      success: true,
      teacher: {
        ...teacher,
        personal_details: personalDetails,
      },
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

    const mergedPersonal = {
      ...existingPersonal,
      ...(typeof personal_details === 'object' && personal_details !== null ? personal_details : {}),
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

    return NextResponse.json({
      success: true,
      teacher: {
        ...updated[0],
        personal_details: mergedPersonal,
      },
    });
  } catch (error: any) {
    console.error('Error updating teacher profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update teacher profile.' },
      { status: 500 }
    );
  }
}
