import { NextResponse } from 'next/server';
import { query, getDbPool, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import {
  ALL_WEEKDAYS,
  generateMasterTimetable,
  TIMETABLE_DAYS,
  TimetableSlot,
} from '@/lib/timetableGenerator';
import { ensureCanonicalSubject } from '@/lib/subjects';
import { parseTimeToMinutes } from '@/lib/examUtils';

export const dynamic = 'force-dynamic';

let timetableAuxEnsured = false;

async function ensureTimetableAuxTables() {
  if (timetableAuxEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS institutional_timetable_configs (
      institution_id UUID PRIMARY KEY,
      working_days JSONB NOT NULL DEFAULT '["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]'::jsonb,
      saturday_periods_limit INTEGER DEFAULT 4,
      max_consecutive_periods INTEGER DEFAULT 3,
      lab_rooms JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS institutional_timetable_drafts (
      institution_id UUID PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  timetableAuxEnsured = true;
}

function calcRealWeeklyHours(slotsList: any[]): string {
  let totalMinutes = 0;
  for (const s of slotsList) {
    const startM = parseTimeToMinutes(s.start_time || s.time);
    const endM = parseTimeToMinutes(s.end_time);
    if (startM !== null && endM !== null && endM > startM) {
      totalMinutes += endM - startM;
    } else {
      totalMinutes += 45;
    }
  }
  return `${(totalMinutes / 60).toFixed(1)} Hours`;
}

function validateSlotsNoClashes(slotsToCheck: any[]): string | null {
  const teacherSeen = new Map<string, string>();
  const roomSeen = new Map<string, string>();
  const classSeen = new Map<string, string>();

  for (const s of slotsToCheck) {
    if (s.is_break) continue;
    const slotTimeKey = `${s.day_of_week}-${s.period_number}`;
    if (s.teacher_id) {
      const tKey = `${s.teacher_id}::${slotTimeKey}`;
      if (teacherSeen.has(tKey)) {
        return `Faculty clash: ${s.teacher_name} is assigned to both ${teacherSeen.get(tKey)} and ${s.class_name} on ${s.day_of_week} Period ${s.period_number}.`;
      }
      teacherSeen.set(tKey, s.class_name);
    }
    if (s.room_number && s.room_number !== 'TBD') {
      const rKey = `${s.room_number}::${slotTimeKey}`;
      if (roomSeen.has(rKey)) {
        return `Room clash: Room ${s.room_number} is double-booked (${roomSeen.get(rKey)} & ${s.class_name}) on ${s.day_of_week} Period ${s.period_number}.`;
      }
      roomSeen.set(rKey, s.class_name);
    }
    const normGrade = String(s.grade || '').replace(/^Class\s*/i, '').trim();
    const cKey = `${normGrade}-${s.section}::${slotTimeKey}`;
    if (classSeen.has(cKey)) {
      return `Class double-booking for ${s.class_name} on ${s.day_of_week} Period ${s.period_number}.`;
    }
    classSeen.set(cKey, s.subject);
  }
  return null;
}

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

    const nextDuties = {
      ...existingDuties,
      timetable: slotsList,
      classes_taught: uniqueClasses,
      periods_per_week: slotsList.length,
      weekly_workload_hours: calcRealWeeklyHours(slotsList),
    };

    await query(
      `UPDATE institutional_staff SET academic_duties = $1::jsonb, updated_at = NOW() WHERE id = $2 AND institution_id = $3;`,
      [JSON.stringify(nextDuties), t.id, instId]
    ).catch(fallbackOnOptionalError([]));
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
        hasDrafts: false,
        slots: [],
        liveSlotsCount: 0,
        classrooms: [],
        teachers: [],
        timetablePeriods: [],
        timetableDays: [...ALL_WEEKDAYS],
        timetableConfig: {
          working_days: [...ALL_WEEKDAYS],
          saturday_periods_limit: 4,
          max_consecutive_periods: 3,
          lab_rooms: [],
        },
        stats: { totalClasses: 0, totalFaculty: 0, totalPeriods: 0, conflicts: 0, draftCount: 0, publishedCount: 0 },
      });
    }

    await ensureTimetableAuxTables();

    const url = new URL(request.url);
    const viewParam = url.searchParams.get('view') || 'auto'; // 'auto' | 'draft' | 'live'

    const cacheKey = `api_institution_timetable_${instId}_${viewParam}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const [liveSlots, draftRows, configRows, classrooms, teachers, customPeriods, subjectsCatalog, classSubjects, staffSubjectsRows] = await Promise.all([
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
        `SELECT payload, updated_at FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
         FROM institutional_timetable_configs WHERE institution_id = $1 LIMIT 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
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

    const configRow = configRows[0] || {
      working_days: [...ALL_WEEKDAYS],
      saturday_periods_limit: 4,
      max_consecutive_periods: 3,
      lab_rooms: [],
    };
    const workingDays: string[] = Array.isArray(configRow.working_days) && configRow.working_days.length > 0
      ? configRow.working_days
      : [...ALL_WEEKDAYS];

    const draftPayload = draftRows[0]?.payload || null;
    const draftSlots: any[] = Array.isArray(draftPayload?.slots)
      ? draftPayload.slots.map((s: any, idx: number) => ({
          ...s,
          id: s.id || `draft-${idx}-${s.day_of_week}-${s.period_number}`,
          status: 'draft',
        }))
      : [];

    const hasStagedDraft = draftSlots.length > 0;
    const showingDraft = viewParam === 'draft' || (viewParam !== 'live' && hasStagedDraft);
    const activeSlots = showingDraft ? draftSlots : liveSlots;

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

    const publishedCount = liveSlots.filter((s: any) => s.status === 'published').length;
    const draftCount = hasStagedDraft
      ? draftSlots.length
      : liveSlots.filter((s: any) => s.status !== 'published').length;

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
      isPublished: publishedCount > 0 && !showingDraft,
      hasDrafts: draftCount > 0,
      hasStagedDraft,
      showingDraft,
      liveSlotsCount: liveSlots.length,
      slots: activeSlots,
      draftMeta: draftPayload
        ? {
            conflicts: draftPayload.conflicts || 0,
            conflictDetails: draftPayload.conflictDetails || [],
            shortfalls: draftPayload.shortfalls || [],
            unqualifiedAssignments: draftPayload.unqualifiedAssignments || 0,
            generatedAt: draftPayload.generatedAt || draftRows[0]?.updated_at,
          }
        : null,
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
          periodsPerWeek: activeSlots.filter((s: any) => s.teacher_id === t.id && !s.is_break).length,
        };
      }),
      stats: {
        totalClasses: mappedClassrooms.length,
        totalFaculty: teachers.length,
        totalPeriods: activeSlots.length,
        publishedCount,
        draftCount,
        conflicts: draftPayload?.conflicts || 0,
      },
      timetableConfig: {
        working_days: workingDays,
        saturday_periods_limit: configRow.saturday_periods_limit ?? 4,
        max_consecutive_periods: configRow.max_consecutive_periods ?? 3,
        lab_rooms: Array.isArray(configRow.lab_rooms) ? configRow.lab_rooms : [],
      },
      timetableDays: workingDays.length > 0 ? workingDays : TIMETABLE_DAYS,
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

    await ensureTimetableAuxTables();

    const body = await request.json();
    const { action } = body;

    // 0. SAVE TIMETABLE CONFIGURATION (Working Days, Half-Day Saturday, Consecutive Cap, Lab Rooms)
    if (action === 'save_config') {
      const workingDays = Array.isArray(body.working_days) && body.working_days.length > 0
        ? body.working_days.filter((d: string) => (ALL_WEEKDAYS as readonly string[]).includes(d))
        : [...ALL_WEEKDAYS];
      const satLimit = body.saturday_periods_limit === null || body.saturday_periods_limit === ''
        ? null
        : Math.max(1, Number(body.saturday_periods_limit) || 4);
      const maxCons = Math.max(1, Number(body.max_consecutive_periods) || 3);
      const labRooms = Array.isArray(body.lab_rooms) ? body.lab_rooms : [];

      await query(
        `INSERT INTO institutional_timetable_configs (
           institution_id, working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms, updated_at
         ) VALUES ($1, $2::jsonb, $3, $4, $5::jsonb, NOW())
         ON CONFLICT (institution_id) DO UPDATE SET
           working_days = EXCLUDED.working_days,
           saturday_periods_limit = EXCLUDED.saturday_periods_limit,
           max_consecutive_periods = EXCLUDED.max_consecutive_periods,
           lab_rooms = EXCLUDED.lab_rooms,
           updated_at = NOW();`,
        [instId, JSON.stringify(workingDays), satLimit, maxCons, JSON.stringify(labRooms)]
      );

      invalidateCache(`api_institution_timetable_${instId}`);
      return NextResponse.json({
        success: true,
        message: 'Timetable working days & scheduler rules saved.',
      });
    }

    // 0b. DISCARD STAGED DRAFT (without touching live published timetable)
    if (action === 'discard_draft') {
      await query(`DELETE FROM institutional_timetable_drafts WHERE institution_id = $1;`, [instId]);
      invalidateCache(`api_institution_timetable_${instId}`);
      return NextResponse.json({ success: true, message: 'Staged draft discarded. Live schedule preserved.' });
    }

    // 1. SAVE SINGLE SLOT (updates staged draft when editing draft, or live master when in live mode)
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
        target = 'auto', // 'draft' | 'live' | 'auto'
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
      const cleanRoom = (room_number || 'TBD').trim();
      const timeRange = `${start_time || '08:30 AM'} - ${end_time || '09:15 AM'}`;

      const [draftRowRes, classRow, instRow] = await Promise.all([
        query(`SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
        query(
          `SELECT id FROM institutional_classes
           WHERE institution_id = $1
             AND (LOWER(TRIM(class_grade)) = LOWER($2) OR LOWER(TRIM(class_grade)) = LOWER($3))
             AND UPPER(TRIM(section)) = UPPER(TRIM($4))
           LIMIT 1;`,
          [instId, normGrade, `Class ${normGrade}`, section]
        ).catch(fallbackOnOptionalError([])),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
      ]);

      const resolvedClassId = classRow[0]?.id || null;
      const academicYear = instRow[0]?.current_academic_year || '2026 - 27';
      const hasDraft = Boolean(draftRowRes[0]?.payload?.slots);

      if (target === 'draft' || (target === 'auto' && hasDraft)) {
        const draftPayload = draftRowRes[0]?.payload || { slots: [] };
        const existingSlots: TimetableSlot[] = Array.isArray(draftPayload.slots) ? [...draftPayload.slots] : [];

        const teacherClash = existingSlots.find(
          (s) =>
            !s.is_break &&
            s.teacher_id === teacher_id &&
            s.day_of_week === day_of_week &&
            Number(s.period_number) === Number(period_number) &&
            !(String(s.grade).replace(/^Class\s*/i, '').trim() === normGrade && s.section === section)
        );
        if (teacherClash) {
          return NextResponse.json(
            {
              success: false,
              error: `Faculty clash in draft: ${teacher_name || 'Selected teacher'} is already teaching ${teacherClash.subject} in ${teacherClash.class_name} on ${day_of_week} Period ${period_number}.`,
            },
            { status: 409 }
          );
        }

        if (cleanRoom && cleanRoom !== 'TBD') {
          const roomClash = existingSlots.find(
            (s) =>
              !s.is_break &&
              s.room_number === cleanRoom &&
              s.day_of_week === day_of_week &&
              Number(s.period_number) === Number(period_number) &&
              !(String(s.grade).replace(/^Class\s*/i, '').trim() === normGrade && s.section === section)
          );
          if (roomClash) {
            return NextResponse.json(
              {
                success: false,
                error: `Room clash in draft: Room ${cleanRoom} is already booked by ${roomClash.class_name} (${roomClash.subject}) on ${day_of_week} Period ${period_number}.`,
              },
              { status: 409 }
            );
          }
        }

        const filtered = existingSlots.filter(
          (s) =>
            !(
              String(s.grade).replace(/^Class\s*/i, '').trim() === normGrade &&
              s.section === section &&
              s.day_of_week === day_of_week &&
              Number(s.period_number) === Number(period_number)
            )
        );

        const newSlot: TimetableSlot = {
          class_id: resolvedClassId,
          class_name: normClassName,
          grade: normGrade,
          section,
          room_number: cleanRoom,
          day_of_week,
          period_number: Number(period_number),
          time_slot: timeRange,
          start_time: start_time || '08:30 AM',
          end_time: end_time || '09:15 AM',
          subject: canonicalSubjectName,
          subject_id: canonicalSubjectId,
          teacher_id,
          teacher_name: teacher_name || 'Faculty',
          is_break: false,
        };
        filtered.push(newSlot);

        await query(
          `INSERT INTO institutional_timetable_drafts (institution_id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (institution_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`,
          [instId, JSON.stringify({ ...draftPayload, slots: filtered, totalPeriods: filtered.length })]
        );

        invalidateCache(`api_institution_timetable_${instId}`);
        return NextResponse.json({
          success: true,
          slot: newSlot,
          message: `Updated draft slot ${canonicalSubjectName} (${teacher_name}) for ${normClassName} • ${day_of_week} P${period_number}.`,
        });
      }

      // Live table save path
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

      if (cleanRoom && cleanRoom !== 'TBD') {
        const roomClash = await query(
          `SELECT class_name, subject FROM institutional_timetable_master
           WHERE institution_id = $1 AND room_number = $2 AND day_of_week = $3 AND period_number = $4
             AND is_break = false AND NOT (grade = $5 AND section = $6)
           LIMIT 1;`,
          [instId, cleanRoom, day_of_week, Number(period_number), normGrade, section]
        );

        if (roomClash.length > 0) {
          return NextResponse.json(
            {
              success: false,
              error: `Room clash: Room ${cleanRoom} is already booked by ${roomClash[0].class_name} (${roomClash[0].subject}) on ${day_of_week} Period ${period_number}.`,
            },
            { status: 409 }
          );
        }
      }

      await query(
        `DELETE FROM institutional_timetable_master
         WHERE institution_id = $1 AND grade = $2 AND section = $3 AND day_of_week = $4 AND period_number = $5;`,
        [instId, normGrade, section, day_of_week, Number(period_number)]
      );

      let inserted;
      try {
        inserted = await query(
          `INSERT INTO institutional_timetable_master (
            institution_id, class_id, academic_year, status, class_name, grade, section,
            room_number, day_of_week, period_number, time_slot, start_time, end_time,
            subject, subject_id, teacher_id, teacher_name, is_break
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, false)
          RETURNING *;`,
          [
            instId,
            resolvedClassId,
            academicYear,
            status,
            normClassName,
            normGrade,
            section,
            cleanRoom,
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
        message: `Assigned ${canonicalSubjectName} (${teacher_name}) to ${normClassName} • ${day_of_week} P${period_number}.`,
      });
    }

    // 2. DELETE SINGLE SLOT (supports both staged draft & live master)
    if (action === 'delete_slot') {
      const { id, grade, section, day_of_week, period_number, target = 'auto' } = body;
      const normGrade = String(grade || '').replace(/^Class\s*/i, '').trim();

      const draftRowRes = await query(
        `SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([]));
      const hasDraft = Boolean(draftRowRes[0]?.payload?.slots);

      if (target === 'draft' || (target === 'auto' && hasDraft)) {
        const draftPayload = draftRowRes[0]?.payload || { slots: [] };
        const filtered = (draftPayload.slots || []).filter(
          (s: any) =>
            !(
              String(s.grade || '').replace(/^Class\s*/i, '').trim() === normGrade &&
              s.section === section &&
              s.day_of_week === day_of_week &&
              Number(s.period_number) === Number(period_number)
            )
        );
        await query(
          `INSERT INTO institutional_timetable_drafts (institution_id, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (institution_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`,
          [instId, JSON.stringify({ ...draftPayload, slots: filtered, totalPeriods: filtered.length })]
        );
        invalidateCache(`api_institution_timetable_${instId}`);
        return NextResponse.json({ success: true, message: 'Draft slot cleared.' });
      }

      if (id) {
        await query(`DELETE FROM institutional_timetable_master WHERE id = $1 AND institution_id = $2;`, [id, instId]);
      } else {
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

    // 3. GENERATE DRAFT SCHEDULE (Staged separately in institutional_timetable_drafts — NEVER wipes live schedule!)
    if (action === 'generate_draft') {
      const configRows = await query(
        `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
         FROM institutional_timetable_configs WHERE institution_id = $1 LIMIT 1;`,
        [instId]
      ).catch(fallbackOnOptionalError([]));
      const cfg = configRows[0] || {};

      const result = await generateMasterTimetable(body.curriculumRules, instId, {
        workingDays: body.workingDays || cfg.working_days,
        saturdayPeriodsLimit:
          body.saturdayPeriodsLimit !== undefined ? body.saturdayPeriodsLimit : cfg.saturday_periods_limit,
        maxConsecutivePeriods: cfg.max_consecutive_periods || 3,
        labRooms: Array.isArray(cfg.lab_rooms) ? cfg.lab_rooms : [],
      });

      if (result.slots.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: result.conflictDetails[0] || 'Unable to generate schedule. Verify classrooms and teachers exist.',
          },
          { status: 400 }
        );
      }

      await query(
        `INSERT INTO institutional_timetable_drafts (institution_id, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (institution_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`,
        [instId, JSON.stringify(result)]
      );

      invalidateCache(`api_institution_timetable_${instId}`);

      const notes: string[] = [];
      if (result.shortfalls.length > 0) notes.push(`${result.shortfalls.length} capacity notice(s)`);
      if (result.unqualifiedAssignments > 0) notes.push(`${result.unqualifiedAssignments} fallback assignment(s)`);
      const extra = notes.length > 0 ? ` (${notes.join(', ')})` : '';

      return NextResponse.json({
        success: true,
        message: `Staged ${result.slots.length} draft slots across ${result.workingDays.length} days${extra}. Live published schedule remains active until you Publish.`,
        totalPeriods: result.totalPeriods,
        conflicts: result.conflicts,
        shortfalls: result.shortfalls,
        conflictDetails: result.conflictDetails,
        unqualifiedAssignments: result.unqualifiedAssignments,
      });
    }

    // 4. PUBLISH SCHEDULE (Validates 0 clashes and swaps staged draft into institutional_timetable_master atomically)
    if (action === 'publish') {
      const [draftRows, instRow] = await Promise.all([
        query(`SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
      ]);

      const academicYear = instRow[0]?.current_academic_year || '2026 - 27';
      const draftSlots: any[] = Array.isArray(draftRows[0]?.payload?.slots) ? draftRows[0].payload.slots : [];

      if (draftSlots.length > 0) {
        const clashMsg = validateSlotsNoClashes(draftSlots);
        if (clashMsg) {
          return NextResponse.json({ success: false, error: `Cannot publish — ${clashMsg}` }, { status: 409 });
        }

        const pool = getDbPool();
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query(`DELETE FROM institutional_timetable_master WHERE institution_id = $1;`, [instId]);
          for (const slot of draftSlots) {
            await client.query(
              `INSERT INTO institutional_timetable_master (
                institution_id, class_id, academic_year, status, class_name, grade, section,
                room_number, day_of_week, period_number, time_slot, start_time, end_time,
                subject, subject_id, teacher_id, teacher_name, is_break
              ) VALUES ($1, $2, $3, 'published', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17);`,
              [
                instId,
                slot.class_id || null,
                academicYear,
                slot.class_name,
                String(slot.grade || '').replace(/^Class\s*/i, '').trim(),
                slot.section,
                slot.room_number || 'TBD',
                slot.day_of_week,
                Number(slot.period_number),
                slot.time_slot,
                slot.start_time,
                slot.end_time,
                slot.subject,
                slot.subject_id || null,
                slot.teacher_id || null,
                slot.teacher_name || 'Faculty',
                Boolean(slot.is_break),
              ]
            );
          }
          await client.query(`DELETE FROM institutional_timetable_drafts WHERE institution_id = $1;`, [instId]);
          await client.query('COMMIT');
        } catch (txErr) {
          await client.query('ROLLBACK');
          throw txErr;
        } finally {
          client.release();
        }

        const updatedTeachersCount = await syncTeachersAcademicDuties(instId);
        invalidateCache(`api_institution_timetable_${instId}`);
        invalidateCache('api_teacher_');

        return NextResponse.json({
          success: true,
          message: `Published ${draftSlots.length} periods atomically across ${updatedTeachersCount} faculty members.`,
          publishedCount: draftSlots.length,
          updatedTeachersCount,
        });
      }

      // Legacy fallback: promote existing non-published rows in master table
      const allSlots = await query(
        `SELECT * FROM institutional_timetable_master WHERE institution_id = $1 AND is_break = false;`,
        [instId]
      );
      if (allSlots.length === 0) {
        return NextResponse.json({ success: false, error: 'No timetable slots exist to publish.' }, { status: 400 });
      }
      const clashMsg = validateSlotsNoClashes(allSlots);
      if (clashMsg) {
        return NextResponse.json({ success: false, error: `Cannot publish — ${clashMsg}` }, { status: 409 });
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
