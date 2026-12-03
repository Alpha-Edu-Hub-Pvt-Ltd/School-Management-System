import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import {
  generateMasterTimetable,
  TIMETABLE_DAYS,
  TimetableSlot,
} from '@/lib/timetableGenerator';
import { ensureCanonicalSubject } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

async function syncTeachersAcademicDuties(instId: string) {
  const publishedSlots = await query(
    `SELECT class_name, grade, section, room_number, day_of_week, period_number, start_time, end_time, subject, teacher_id
     FROM institutional_timetable_master
     WHERE institution_id = $1 AND status = 'published' AND is_break = false AND teacher_id IS NOT NULL
     ORDER BY day_of_week, period_number ASC;`,
    [instId]
  ).catch(fallbackOnOptionalError([]));

  const byTeacher = new Map<string, any[]>();
  publishedSlots.forEach((s: any) => {
    if (!byTeacher.has(s.teacher_id)) byTeacher.set(s.teacher_id, []);
    byTeacher.get(s.teacher_id)!.push({
      day: s.day_of_week,
      time: s.start_time,
      end_time: s.end_time,
      period_number: s.period_number,
      subject: s.subject,
      class: s.class_name,
      grade: s.grade,
      section: s.section,
      room: s.room_number,
    });
  });

  // Update all teachers in institution so removed teachers also get refreshed counts, while preserving homeroomClass & subjectsTaught
  const allTeachers = await query(
    `SELECT id, academic_duties FROM institutional_staff WHERE institution_id = $1 AND staff_type = 'Teacher';`,
    [instId]
  ).catch(fallbackOnOptionalError([]));

  for (const t of allTeachers) {
    const existingDuties = typeof t.academic_duties === 'string'
      ? JSON.parse(t.academic_duties || '{}')
      : (t.academic_duties || {});
    const slotsList = byTeacher.get(t.id) || [];
    const uniqueClasses = Array.from(new Set(slotsList.map((s: any) => s.class)));
    const weeklyHours = `${(slotsList.length * 0.75).toFixed(1)} Hours`;

    const nextDuties = {
      ...existingDuties,
      timetable: slotsList,
      classes_taught: uniqueClasses,
      periods_per_week: slotsList.length,
      weekly_workload_hours: weeklyHours,
    };

    await query(
      `UPDATE institutional_staff SET academic_duties = $1::jsonb, updated_at = NOW() WHERE id = $2 AND institution_id = $3;`,
      [JSON.stringify(nextDuties), t.id, instId]
    ).catch(() => {});
  }

  return byTeacher.size;
}

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId, tenant } = auth;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        isPublished: false,
        slots: [],
        classrooms: [],
        teachers: [],
        timetablePeriods: [],
        timetableDays: TIMETABLE_DAYS,
        stats: { totalClasses: 0, totalFaculty: 0, totalPeriods: 0, conflicts: 0, draftCount: 0, publishedCount: 0 },
      });
    }

    const cacheKey = `api_institution_timetable_${instId}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const [slots, classrooms, teachers, customPeriods, subjectsCatalog, classSubjects, staffSubjectsRows] = await Promise.all([
      query(
        `SELECT id, institution_id, academic_year, status, class_name, grade, section,
                room_number, day_of_week, period_number, time_slot, start_time, end_time,
                subject, subject_id, teacher_id, teacher_name, is_break, created_at, updated_at
         FROM institutional_timetable_master
         WHERE institution_id = $1
         ORDER BY day_of_week, period_number, class_name;`,
        [instId]
      ),
      query(
        `SELECT id, class_grade, section, class_label, room_number, academic_year, max_capacity, subjects
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY class_grade DESC, section ASC;`,
        [instId]
      ),
      query(
        `SELECT id, staff_code, full_name, designation, department, email, phone, academic_duties
         FROM institutional_staff
         WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active'
         ORDER BY full_name ASC;`,
        [instId]
      ),
      query(
        `SELECT id, slot_order, label, start_time, end_time, is_break, break_name
         FROM institutional_period_slots
         WHERE institution_id = $1
         ORDER BY slot_order ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, name, code, category, default_max_marks, default_passing_marks
         FROM institutional_subjects
         WHERE institution_id = $1 AND is_active = true
         ORDER BY name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT cs.*, s.name as subject_name, s.code as subject_code,
                st.full_name as resolved_teacher_name
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         LEFT JOIN institutional_staff st ON st.id = cs.teacher_id
         WHERE cs.institution_id = $1
         ORDER BY s.name ASC;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT staff_id, subject_id, max_periods_per_week
         FROM institutional_staff_subjects
         WHERE institution_id = $1;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const staffSubjectIdsMap = new Map<string, string[]>();
    const staffMaxPeriodsMap = new Map<string, number>();
    staffSubjectsRows.forEach((ss: any) => {
      if (!staffSubjectIdsMap.has(ss.staff_id)) staffSubjectIdsMap.set(ss.staff_id, []);
      if (ss.subject_id) staffSubjectIdsMap.get(ss.staff_id)!.push(ss.subject_id);
      if (ss.max_periods_per_week) staffMaxPeriodsMap.set(ss.staff_id, Number(ss.max_periods_per_week));
    });

    const mappedClassrooms = classrooms.map((c: any) => {
      const mapped = classSubjects.filter((cs: any) => cs.class_id === c.id);
      return {
        id: c.id,
        room_number: c.room_number || 'TBD',
        name: c.class_label || `${c.class_grade} - ${c.section}`,
        assigned_grade: String(c.class_grade || '').replace(/^Class\s*/i, '').trim(),
        assigned_section: c.section || 'A',
        building_block: c.academic_year || 'Campus',
        standard_capacity: c.max_capacity || 40,
        subjects: mapped.length > 0 ? mapped.map((m: any) => m.subject_name) : (Array.isArray(c.subjects) ? c.subjects : []),
        classSubjects: mapped,
      };
    });

    const publishedCount = slots.filter((s: any) => s.status === 'published').length;
    const draftCount = slots.filter((s: any) => s.status !== 'published').length;

    const activePeriods = (customPeriods || []).map((p: any) => ({
      id: p.id,
      number: p.slot_order,
      slot_order: p.slot_order,
      startTime: p.start_time,
      endTime: p.end_time,
      label: p.label,
      isBreak: Boolean(p.is_break),
      break_name: p.break_name,
    }));

    const payload = {
      success: true,
      institution: tenant,
      isPublished: publishedCount > 0 && draftCount === 0,
      hasDrafts: draftCount > 0,
      slots,
      classrooms: mappedClassrooms,
      subjectsCatalog,
      classSubjects,
      teachers: teachers.map((t: any) => {
        const duties = typeof t.academic_duties === 'string'
          ? JSON.parse(t.academic_duties || '{}')
          : (t.academic_duties || {});
        return {
          id: t.id,
          name: t.full_name,
          code: t.staff_code,
          designation: t.designation,
          department: t.department,
          email: t.email,
          homeroomClass: duties.homeroomClass || duties.class_teacher_of || null,
          subjects: Array.isArray(duties.subjectsTaught) ? duties.subjectsTaught : (Array.isArray(duties.subjects) ? duties.subjects : []),
          subjectIds: staffSubjectIdsMap.get(t.id) || (Array.isArray(duties.subjectIds) ? duties.subjectIds : []),
          maxPeriodsPerWeek: staffMaxPeriodsMap.get(t.id) || 30,
          assignedClasses: Array.isArray(duties.classes_taught) ? duties.classes_taught : [],
          periodsPerWeek: slots.filter((s: any) => s.teacher_id === t.id && !s.is_break).length,
        };
      }),
      stats: {
        totalClasses: mappedClassrooms.length,
        totalFaculty: teachers.length,
        totalPeriods: slots.length,
        publishedCount,
        draftCount,
        conflicts: 0,
      },
      timetableDays: TIMETABLE_DAYS,
      timetablePeriods: activePeriods,
    };

    setCached(cacheKey, payload, 20);
    return NextResponse.json(payload, { headers: { 'X-Cache': 'MISS' } });
  } catch (error: any) {
    console.error('Error fetching timetable:', error);
    return NextResponse.json({ success: false, error: error.message || 'Failed to fetch timetable' }, { status: getHttpErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;
    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({ success: false, error: 'Active institution required' }, { status: 400 });
    }

    const body = await request.json();
    const { action } = body;

    // 1. SAVE SINGLE SLOT (with strict Class, Faculty, and Room clash detection)
    if (action === 'save_slot') {
      const {
        grade,
        section,
        class_name,
        room_number,
        day_of_week,
        period_number,
        start_time,
        end_time,
        subject,
        subject_id = null,
        teacher_id,
        teacher_name,
        status = 'draft',
      } = body;

      if (!grade || !section || !day_of_week || !period_number || (!subject && !subject_id) || !teacher_id) {
        return NextResponse.json(
          { success: false, error: 'Class, section, day, period, subject, and faculty are required.' },
          { status: 400 }
        );
      }

      const resolvedSub = await ensureCanonicalSubject(instId, { subject_id, name: subject });
      const canonicalSubjectName = resolvedSub?.name || String(subject || '').trim();
      const canonicalSubjectId = resolvedSub?.id || null;

      if (!isValidUUID(teacher_id)) {
        return NextResponse.json({ success: false, error: 'Valid faculty member ID is required.' }, { status: 400 });
      }

      const normClassName = class_name || `Class ${String(grade).replace(/^Class\s*/i, '')} - ${section}`;
      const normGrade = String(grade).replace(/^Class\s*/i, '').trim();

      // Rule A: No Faculty Clash in same (day_of_week, period_number) across other classes
      const teacherClash = await query(
        `SELECT class_name, subject FROM institutional_timetable_master
         WHERE institution_id = $1 AND teacher_id = $2 AND day_of_week = $3 AND period_number = $4
           AND is_break = false AND NOT (grade = $5 AND section = $6)
         LIMIT 1;`,
        [instId, teacher_id, day_of_week, Number(period_number), normGrade, section]
      );

      if (teacherClash.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Faculty clash: ${teacher_name || 'Selected teacher'} is already teaching ${teacherClash[0].subject} in ${teacherClash[0].class_name} on ${day_of_week} Period ${period_number}.`,
          },
          { status: 409 }
        );
      }

      // Rule B: No Room Clash in same (day_of_week, period_number)
      if (room_number && room_number.trim()) {
        const roomClash = await query(
          `SELECT class_name, subject FROM institutional_timetable_master
           WHERE institution_id = $1 AND room_number = $2 AND day_of_week = $3 AND period_number = $4
             AND is_break = false AND NOT (grade = $5 AND section = $6)
           LIMIT 1;`,
          [instId, room_number.trim(), day_of_week, Number(period_number), normGrade, section]
        );

        if (roomClash.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `Room clash: Room ${room_number} is already booked by ${roomClash[0].class_name} (${roomClash[0].subject}) on ${day_of_week} Period ${period_number}.`,
            },
            { status: 409 }
          );
        }
      }

      // Rule C: No Class Double-Booking — replace any existing slot at (grade, section, day, period)
      await query(
        `DELETE FROM institutional_timetable_master
         WHERE institution_id = $1 AND grade = $2 AND section = $3 AND day_of_week = $4 AND period_number = $5;`,
        [instId, normGrade, section, day_of_week, Number(period_number)]
      );

      // Resolve canonical class_id from institutional_classes
      const classRow = await query(
        `SELECT id FROM institutional_classes
         WHERE institution_id = $1
           AND (LOWER(TRIM(class_grade)) = LOWER($2) OR LOWER(TRIM(class_grade)) = LOWER($3))
           AND UPPER(TRIM(section)) = UPPER(TRIM($4))
         LIMIT 1;`,
        [instId, normGrade, `Class ${normGrade}`, section]
      ).catch(fallbackOnOptionalError([]));
      const resolvedClassId = classRow[0]?.id || null;

      const timeRange = `${start_time || '08:30 AM'} - ${end_time || '09:15 AM'}`;
      let inserted;
      try {
        inserted = await query(
          `INSERT INTO institutional_timetable_master (
            institution_id, class_id, academic_year, status, class_name, grade, section,
            room_number, day_of_week, period_number, time_slot, start_time, end_time,
            subject, subject_id, teacher_id, teacher_name, is_break
          )
          VALUES ($1, $2, '2026 - 27', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, false)
          RETURNING *;`,
          [
            instId,
            resolvedClassId,
            status,
            normClassName,
            normGrade,
            section,
            (room_number || 'TBD').trim(),
            day_of_week,
            Number(period_number),
            timeRange,
            start_time || '08:30 AM',
            end_time || '09:15 AM',
            canonicalSubjectName,
            canonicalSubjectId,
            teacher_id,
            teacher_name || 'Faculty',
          ]
        );
      } catch (dbErr: any) {
        if (dbErr?.code === '23505') {
          return NextResponse.json(
            { success: false, error: 'Timetable slot conflict: class, teacher, or room already booked for this period.' },
            { status: 409 }
          );
        }
        throw dbErr;
      }

      if (status === 'published') {
        await syncTeachersAcademicDuties(instId);
      }

      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateCache('api_teacher_');

      return NextResponse.json({
        success: true,
        slot: inserted[0],
        message: `Assigned ${subject} (${teacher_name}) to ${normClassName} • ${day_of_week} P${period_number}.`,
      });
    }

    // 2. DELETE SINGLE SLOT
    if (action === 'delete_slot') {
      const { id, grade, section, day_of_week, period_number } = body;
      if (id) {
        await query(`DELETE FROM institutional_timetable_master WHERE id = $1 AND institution_id = $2;`, [id, instId]);
      } else {
        const normGrade = String(grade || '').replace(/^Class\s*/i, '').trim();
        await query(
          `DELETE FROM institutional_timetable_master
           WHERE institution_id = $1 AND grade = $2 AND section = $3 AND day_of_week = $4 AND period_number = $5;`,
          [instId, normGrade, section, day_of_week, Number(period_number)]
        );
      }
      await syncTeachersAcademicDuties(instId);
      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateCache('api_teacher_');
      return NextResponse.json({ success: true, message: 'Slot cleared.' });
    }

    // 3. GENERATE DRAFT SCHEDULE FROM BELL SLOTS + CLASSROOMS + TEACHERS
    if (action === 'generate_draft') {
      const result = await generateMasterTimetable(body.curriculumRules, instId);
      if (result.slots.length === 0) {
        return NextResponse.json({
          success: false,
          error: result.conflictDetails[0] || 'Unable to generate schedule. Verify classrooms and teachers exist.',
        }, { status: 400 });
      }

      // Save as draft
      await query(`DELETE FROM institutional_timetable_master WHERE institution_id = $1;`, [instId]);
      for (const slot of result.slots) {
        await query(
          `INSERT INTO institutional_timetable_master (
            institution_id, class_id, academic_year, status, class_name, grade, section,
            room_number, day_of_week, period_number, time_slot, start_time, end_time,
            subject, subject_id, teacher_id, teacher_name, is_break
          )
          VALUES ($1, $2, '2026 - 27', 'draft', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16);`,
          [
            instId,
            slot.class_id || null,
            slot.class_name,
            String(slot.grade).replace(/^Class\s*/i, '').trim(),
            slot.section,
            slot.room_number,
            slot.day_of_week,
            slot.period_number,
            slot.time_slot,
            slot.start_time,
            slot.end_time,
            slot.subject,
            slot.subject_id || null,
            slot.teacher_id,
            slot.teacher_name,
            Boolean(slot.is_break),
          ]
        );
      }

      invalidateCache(`api_institution_timetable_${instId}`);
      return NextResponse.json({
        success: true,
        message: `Generated ${result.slots.length} draft slots (${result.conflicts} conflicts). Review and publish when ready.`,
        totalPeriods: result.totalPeriods,
        conflicts: result.conflicts,
      });
    }

    // 4. PUBLISH SCHEDULE (Validates 0 clashes before flipping draft -> published)
    if (action === 'publish') {
      const allSlots = await query(
        `SELECT * FROM institutional_timetable_master WHERE institution_id = $1 AND is_break = false;`,
        [instId]
      );

      if (allSlots.length === 0) {
        return NextResponse.json({ success: false, error: 'No timetable slots exist to publish.' }, { status: 400 });
      }

      // Validate zero teacher/room/class conflicts across entire grid
      const teacherSeen = new Map<string, string>();
      const roomSeen = new Map<string, string>();
      const classSeen = new Map<string, string>();

      for (const s of allSlots) {
        const slotTimeKey = `${s.day_of_week}-${s.period_number}`;
        if (s.teacher_id) {
          const tKey = `${s.teacher_id}::${slotTimeKey}`;
          if (teacherSeen.has(tKey)) {
            return NextResponse.json(
              {
                success: false,
                error: `Cannot publish — Faculty clash: ${s.teacher_name} is assigned to both ${teacherSeen.get(tKey)} and ${s.class_name} on ${s.day_of_week} Period ${s.period_number}.`,
              },
              { status: 409 }
            );
          }
          teacherSeen.set(tKey, s.class_name);
        }

        if (s.room_number && s.room_number !== 'TBD') {
          const rKey = `${s.room_number}::${slotTimeKey}`;
          if (roomSeen.has(rKey)) {
            return NextResponse.json(
              {
                success: false,
                error: `Cannot publish — Room clash: Room ${s.room_number} is double-booked (${roomSeen.get(rKey)} & ${s.class_name}) on ${s.day_of_week} Period ${s.period_number}.`,
              },
              { status: 409 }
            );
          }
          roomSeen.set(rKey, s.class_name);
        }

        const cKey = `${s.grade}-${s.section}::${slotTimeKey}`;
        if (classSeen.has(cKey)) {
          return NextResponse.json(
            {
              success: false,
              error: `Cannot publish — Class double-booking for ${s.class_name} on ${s.day_of_week} Period ${s.period_number}.`,
            },
            { status: 409 }
          );
        }
        classSeen.set(cKey, s.subject);
      }

      await query(
        `UPDATE institutional_timetable_master SET status = 'published', updated_at = NOW() WHERE institution_id = $1;`,
        [instId]
      );

      const updatedTeachersCount = await syncTeachersAcademicDuties(instId);

      invalidateCache(`api_institution_timetable_${instId}`);
      invalidateCache('api_teacher_');

      return NextResponse.json({
        success: true,
        message: `Published ${allSlots.length} periods across ${updatedTeachersCount} faculty members.`,
        publishedCount: allSlots.length,
        updatedTeachersCount,
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in timetable POST:', error);
    return NextResponse.json({ success: false, error: error.message || 'Timetable operation failed' }, { status: getHttpErrorStatus(error) });
  }
}
