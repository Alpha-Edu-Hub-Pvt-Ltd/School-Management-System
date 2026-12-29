import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getCachedAsync, setCached, invalidateCache } from '@/lib/cache';
import {
  ALL_WEEKDAYS,
  TIMETABLE_DAYS,
  TimetableSlot,
} from '@/lib/timetableGenerator';
import {
  ensureTimetableAuxTables,
  syncTeachersAcademicDuties,
  generateAndStageDraftTimetable,
  publishStagedDraftTimetable,
  computeTimetablePreflight,
} from '@/lib/timetableService';
import { ensureCanonicalSubject } from '@/lib/subjects';

export const dynamic = 'force-dynamic';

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
        preflight: null,
        stats: { totalClasses: 0, totalFaculty: 0, totalPeriods: 0, conflicts: 0, draftCount: 0, publishedCount: 0 },
      });
    }

    await ensureTimetableAuxTables();

    const url = new URL(request.url);
    const preflightOnly = url.searchParams.get('preflightOnly') === '1' || url.searchParams.get('preflightOnly') === 'true';
    if (preflightOnly) {
      const preflight = await computeTimetablePreflight(instId);
      return NextResponse.json({ success: true, preflight });
    }

    const viewParam = url.searchParams.get('view') || 'auto'; // 'auto' | 'draft' | 'live'

    const cacheKey = `api_institution_timetable_${instId}_${viewParam}`;
    const cached = await getCachedAsync<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'X-Cache': 'HIT' } });
    }

    const [liveSlots, draftRows, configRows, classrooms, teachers, customPeriods, subjectsCatalog, classSubjects, staffSubjectsRows, preflight] = await Promise.all([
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
      ),
      query(
        `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
         FROM institutional_timetable_configs WHERE institution_id = $1 LIMIT 1;`,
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
      ),
      query(
        `SELECT id, name, code, category, default_max_marks, default_passing_marks
         FROM institutional_subjects
         WHERE institution_id = $1 AND is_active = true
         ORDER BY name ASC;`,
        [instId]
      ),
      query(
        `SELECT cs.*, s.name as subject_name, s.code as subject_code,
                st.full_name as resolved_teacher_name
         FROM institutional_class_subjects cs
         JOIN institutional_subjects s ON s.id = cs.subject_id
         LEFT JOIN institutional_staff st ON st.id = cs.teacher_id
         WHERE cs.institution_id = $1
         ORDER BY s.name ASC;`,
        [instId]
      ),
      query(
        `SELECT staff_id, subject_id, max_periods_per_week
         FROM institutional_staff_subjects
         WHERE institution_id = $1;`,
        [instId]
      ),
      computeTimetablePreflight(instId),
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
      preflight,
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
      const timeRange = `${start_time || '08:30 AM'} - ${end_time || '09:15 AM'}`;

      const [draftRowRes, classRow, instRow] = await Promise.all([
        query(`SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`, [instId]),
        query(
          `SELECT id, room_number FROM institutional_classes
           WHERE institution_id = $1
             AND (LOWER(TRIM(class_grade)) = LOWER($2) OR LOWER(TRIM(class_grade)) = LOWER($3))
             AND UPPER(TRIM(section)) = UPPER(TRIM($4))
           LIMIT 1;`,
          [instId, normGrade, `Class ${normGrade}`, section]
        ),
        query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]),
      ]);

      const resolvedClassId = classRow[0]?.id || null;
      const canonicalClassRoom = classRow[0]?.room_number ? String(classRow[0].room_number).trim() : '';
      const cleanRoom =
        canonicalClassRoom && canonicalClassRoom.toUpperCase() !== 'TBD'
          ? canonicalClassRoom
          : String(room_number || 'TBD').trim() || 'TBD';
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
      invalidateCache(`api_student_timetable_${instId}`);
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      invalidateCache(`api_mobile_bundle_faculty_${instId}`);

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
      );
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
      invalidateCache(`api_student_timetable_${instId}`);
      invalidateCache(`api_mobile_bundle_student_${instId}`);
      invalidateCache(`api_mobile_bundle_faculty_${instId}`);
      return NextResponse.json({ success: true, message: 'Slot cleared.' });
    }

    // 3. GENERATE DRAFT SCHEDULE (Staged separately in institutional_timetable_drafts — NEVER wipes live schedule!)
    if (action === 'generate_draft') {
      const staged = await generateAndStageDraftTimetable(instId, {
        curriculumRules: body.curriculumRules,
        workingDays: body.workingDays,
        saturdayPeriodsLimit: body.saturdayPeriodsLimit,
        maxConsecutivePeriods: body.maxConsecutivePeriods,
        labRooms: body.labRooms,
        targetClassIds: body.targetClassIds,
        teacherConstraints: body.teacherConstraints,
        fixedSlots: body.fixedSlots,
      });

      if (!staged.success) {
        return NextResponse.json({ success: false, error: staged.error }, { status: 400 });
      }

      const notes: string[] = [];
      if (staged.shortfalls.length > 0) notes.push(`${staged.shortfalls.length} capacity notice(s)`);
      if (staged.unqualifiedAssignments > 0) notes.push(`${staged.unqualifiedAssignments} fallback assignment(s)`);
      const extra = notes.length > 0 ? ` (${notes.join(', ')})` : '';

      return NextResponse.json({
        success: true,
        message: `Staged ${staged.totalDraftSlots} draft slots across ${staged.workingDays.length} days${extra}. Live published schedule remains active until you Publish.`,
        totalPeriods: staged.totalDraftSlots,
        conflicts: staged.conflicts,
        shortfalls: staged.shortfalls,
        conflictDetails: staged.conflictDetails,
        unqualifiedAssignments: staged.unqualifiedAssignments,
      });
    }

    // 4. PUBLISH SCHEDULE (Validates 0 clashes and swaps staged draft into institutional_timetable_master atomically)
    if (action === 'publish') {
      const pub = await publishStagedDraftTimetable(instId, Array.isArray(body.slots) ? body.slots : undefined);
      if (!pub.success) {
        return NextResponse.json({ success: false, error: pub.error }, { status: pub.status || 400 });
      }

      return NextResponse.json({
        success: true,
        message: pub.message,
        publishedCount: pub.publishedCount,
        updatedTeachersCount: pub.updatedTeachersCount,
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in timetable POST:', error);
    return NextResponse.json({ success: false, error: error.message || 'Timetable operation failed' }, { status: getHttpErrorStatus(error) });
  }
}
