import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { resolveAuthorizedTeacher } from '@/lib/auth/guards';
import {
  getTeacherSubjectQualifications,
  syncTeacherSubjectQualifications,
} from '@/lib/teacherSubjects';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const teacherId = searchParams.get('id') || searchParams.get('staff_id');

    const selectCols = `*, to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'YYYY-MM-DD') AS date_joined_iso, to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'FMDD Mon YYYY') AS date_joined_formatted`;
    const auth = await resolveAuthorizedTeacher(request, teacherId, selectCols);
    if (!auth.ok) return auth.response;
    const teacher: any = auth.teacher;

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    const cacheKey = `api_teacher_profile_${teacher.institution_id}_${teacher.id}`;
    const { data: payload, hit } = await withCachedQuery(cacheKey, 30, async () => {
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

    let academicDuties: any = {};
    try {
      academicDuties = typeof teacher.academic_duties === 'string'
        ? JSON.parse(teacher.academic_duties)
        : (teacher.academic_duties || {});
    } catch {}

    const [qual, subjectsCatalog, classesCatalog] = await Promise.all([
      getTeacherSubjectQualifications(teacher.institution_id, teacher.id, academicDuties),
      query(
        `SELECT id, name, code, category FROM institutional_subjects WHERE institution_id = $1 AND is_active = true ORDER BY name ASC;`,
        [teacher.institution_id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, class_grade, section, class_label FROM institutional_classes WHERE institution_id = $1 AND is_active = true ORDER BY class_grade ASC, section ASC;`,
        [teacher.institution_id]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const enrichedTeacher = {
      ...teacher,
      date_joined: teacher.date_joined_iso || teacher.date_joined || null,
      date_joined_formatted: teacher.date_joined_formatted || null,
      personal_details: personalDetails,
      leave_details: leaveDetails,
      academic_duties: {
        ...academicDuties,
        primary_subjects: qual.primary_subjects,
        secondary_subjects: qual.secondary_subjects,
        subjectsTaught: Array.from(new Set([...qual.primary_subjects, ...qual.secondary_subjects])),
        max_periods_per_week: qual.max_periods_per_week,
      },
      primary_subjects: qual.primary_subjects,
      secondary_subjects: qual.secondary_subjects,
      max_periods_per_week: qual.max_periods_per_week,
      address: personalDetails.address || personalDetails.residential_address || null,
      emergency_contact: personalDetails.emergency_contact?.phone || personalDetails.emergency_contact?.name || (typeof personalDetails.emergency_contact === 'string' ? personalDetails.emergency_contact : null),
      date_of_birth: personalDetails.dob || personalDetails.date_of_birth || null,
      academic_qualifications: personalDetails.qualifications || personalDetails.academic_qualifications || null,
      blood_group: personalDetails.blood_group || null,
      gender: personalDetails.gender || null,
      languages: Array.isArray(personalDetails.languages) ? personalDetails.languages : [],
      alt_phone: personalDetails.alt_phone || null,
      bio: personalDetails.bio || null,
      teaching_philosophy: personalDetails.teaching_philosophy || null,
      leave_balance: leaveDetails.casual_leave_balance !== undefined ? leaveDetails.casual_leave_balance : null,
      salary_net: teacher.monthly_salary ? parseFloat(teacher.monthly_salary) : null,
    };

    return {
      success: true,
      teacher: enrichedTeacher,
      subjectsCatalog,
      classesCatalog,
    };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    console.error('Error fetching teacher profile:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch teacher profile.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const {
      id,
      staff_id,
      staff_code,
      full_name,
      phone,
      email,
      designation,
      department,
      personal_details,
      academic_duties,
      primary_subjects,
      secondary_subjects,
      max_periods_per_week,
      notes,
      address,
      emergency_contact,
      date_of_birth,
      dob,
      gender,
      languages,
      academic_qualifications,
      qualifications,
      blood_group,
      alt_phone,
      bio,
      teaching_philosophy,
    } = body;

    const targetId = id || staff_id || staff_code;
    const auth = await resolveAuthorizedTeacher(request, targetId);
    if (!auth.ok) return auth.response;

    const existingTeacher: any = auth.teacher;
    if (!existingTeacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher not found.' },
        { status: 404 }
      );
    }

    const existing = [existingTeacher];

    let existingPersonal: any = {};
    try {
      existingPersonal = typeof existing[0].personal_details === 'string'
        ? JSON.parse(existing[0].personal_details)
        : (existing[0].personal_details || {});
    } catch {}

    let existingDuties: any = {};
    try {
      existingDuties = typeof existing[0].academic_duties === 'string'
        ? JSON.parse(existing[0].academic_duties)
        : (existing[0].academic_duties || {});
    } catch {}

    const isPrivilegedEditor = Boolean(auth.actor.isInstitutionAdmin || auth.actor.isSuperAdmin);
    const SAFE_PERSONAL_KEYS = new Set([
      'address',
      'residential_address',
      'emergency_contact',
      'dob',
      'date_of_birth',
      'gender',
      'languages',
      'qualifications',
      'academic_qualifications',
      'blood_group',
      'alt_phone',
      'bio',
      'teaching_philosophy',
      'city',
      'state',
      'pincode',
    ]);

    const filteredIncomingPersonal: Record<string, any> = {};
    if (typeof personal_details === 'object' && personal_details !== null && !Array.isArray(personal_details)) {
      for (const [k, v] of Object.entries(personal_details)) {
        if (isPrivilegedEditor || SAFE_PERSONAL_KEYS.has(k)) {
          filteredIncomingPersonal[k] = v;
        }
      }
    }

    const directPersonalUpdates: any = {};
    if (address !== undefined) directPersonalUpdates.address = address;
    if (emergency_contact !== undefined) directPersonalUpdates.emergency_contact = emergency_contact;
    if (date_of_birth !== undefined || dob !== undefined) directPersonalUpdates.dob = date_of_birth || dob;
    if (gender !== undefined) directPersonalUpdates.gender = gender;
    if (languages !== undefined) directPersonalUpdates.languages = Array.isArray(languages) ? languages : [];
    if (academic_qualifications !== undefined || qualifications !== undefined) directPersonalUpdates.qualifications = academic_qualifications || qualifications;
    if (blood_group !== undefined) directPersonalUpdates.blood_group = blood_group;
    if (alt_phone !== undefined) directPersonalUpdates.alt_phone = alt_phone;
    if (bio !== undefined) directPersonalUpdates.bio = bio;
    if (teaching_philosophy !== undefined) directPersonalUpdates.teaching_philosophy = teaching_philosophy;

    const mergedPersonal = {
      ...existingPersonal,
      ...filteredIncomingPersonal,
      ...directPersonalUpdates,
    };

    let mergedDuties = {
      ...existingDuties,
      ...(isPrivilegedEditor && typeof academic_duties === 'object' && academic_duties !== null && !Array.isArray(academic_duties)
        ? academic_duties
        : {}),
      ...(notes !== undefined ? { notes } : {}),
    };

    const canEditMaxPeriods = isPrivilegedEditor;
    if (
      isPrivilegedEditor &&
      (primary_subjects !== undefined ||
        secondary_subjects !== undefined ||
        max_periods_per_week !== undefined ||
        academic_duties?.primary_subjects !== undefined ||
        academic_duties?.secondary_subjects !== undefined)
    ) {
      const resolvedMaxPeriods = canEditMaxPeriods
        ? (max_periods_per_week ?? academic_duties?.max_periods_per_week ?? mergedDuties.max_periods_per_week ?? 30)
        : (mergedDuties.max_periods_per_week ?? existingDuties.max_periods_per_week ?? 30);
      const synced = await syncTeacherSubjectQualifications(existing[0].institution_id, existing[0].id, {
        primary_subjects: primary_subjects ?? academic_duties?.primary_subjects ?? mergedDuties.primary_subjects ?? [],
        secondary_subjects: secondary_subjects ?? academic_duties?.secondary_subjects ?? mergedDuties.secondary_subjects ?? [],
        max_periods_per_week: resolvedMaxPeriods,
      });
      const combined = Array.from(new Set([...synced.primary_subjects, ...synced.secondary_subjects]));
      mergedDuties = {
        ...mergedDuties,
        primary_subjects: synced.primary_subjects,
        secondary_subjects: synced.secondary_subjects,
        subjectsTaught: combined,
        subjects: combined,
        max_periods_per_week: synced.max_periods_per_week,
      };
    }

    const updated = await query(
      `
      UPDATE institutional_staff
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        email = COALESCE($3, email),
        designation = COALESCE($4, designation),
        department = COALESCE($5, department),
        personal_details = $6::jsonb,
        academic_duties = $7::jsonb,
        updated_at = NOW()
      WHERE id::text = $8 AND institution_id = $9::uuid
      RETURNING *,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'YYYY-MM-DD') AS date_joined_iso,
        to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'FMDD Mon YYYY') AS date_joined_formatted;
      `,
      [
        isPrivilegedEditor ? (full_name ?? null) : null,
        phone ?? null,
        isPrivilegedEditor ? (email ?? null) : null,
        isPrivilegedEditor ? (designation ?? null) : null,
        isPrivilegedEditor ? (department ?? null) : null,
        JSON.stringify(mergedPersonal),
        JSON.stringify(mergedDuties),
        existing[0].id,
        existing[0].institution_id,
      ]
    );

    invalidateCache('api_teacher_');
    invalidateCache('api_institution_staff_');
    invalidateCache('api_institution_timetable_');

    try {
      await query(
        `INSERT INTO audit_logs (id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at)
         VALUES (gen_random_uuid(), $1, $2, 'FACULTY_PROFILE_UPDATED', $3, $4, $5, 'info', NOW());`,
        [
          updated[0].full_name,
          updated[0].email,
          `Faculty: ${updated[0].full_name}`,
          updated[0].id,
          `Faculty personal & subject profile updated for ${updated[0].full_name}`,
        ]
      );
    } catch {}

    let updatedLeaveDetails: any = {};
    try {
      updatedLeaveDetails = typeof updated[0].leave_details === 'string'
        ? JSON.parse(updated[0].leave_details)
        : (updated[0].leave_details || {});
    } catch {}

    const qual = await getTeacherSubjectQualifications(updated[0].institution_id, updated[0].id, mergedDuties);

    const enrichedUpdatedTeacher = {
      ...updated[0],
      date_joined: updated[0].date_joined_iso || updated[0].date_joined || null,
      date_joined_formatted: updated[0].date_joined_formatted || null,
      personal_details: mergedPersonal,
      leave_details: updatedLeaveDetails,
      academic_duties: mergedDuties,
      primary_subjects: qual.primary_subjects,
      secondary_subjects: qual.secondary_subjects,
      max_periods_per_week: qual.max_periods_per_week,
      address: mergedPersonal.address || mergedPersonal.residential_address || null,
      emergency_contact: mergedPersonal.emergency_contact?.phone || mergedPersonal.emergency_contact?.name || (typeof mergedPersonal.emergency_contact === 'string' ? mergedPersonal.emergency_contact : null),
      date_of_birth: mergedPersonal.dob || mergedPersonal.date_of_birth || null,
      academic_qualifications: mergedPersonal.qualifications || mergedPersonal.academic_qualifications || null,
      blood_group: mergedPersonal.blood_group || null,
      gender: mergedPersonal.gender || null,
      languages: Array.isArray(mergedPersonal.languages) ? mergedPersonal.languages : [],
      alt_phone: mergedPersonal.alt_phone || null,
      bio: mergedPersonal.bio || null,
      teaching_philosophy: mergedPersonal.teaching_philosophy || null,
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
      { status: getHttpErrorStatus(error) }
    );
  }
}
