import { query, getDbPool, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { ensureCanonicalSubject } from '@/lib/subjects';
import { parseTimeToMinutes } from '@/lib/examUtils';
import {
  ALL_WEEKDAYS,
  FixedSlotDirective,
  generateMasterTimetable,
  LabRoomMapping,
  SubjectRule,
  TeacherConstraintRule,
  TIMETABLE_PERIODS,
  TimetableSlot,
} from '@/lib/timetableGenerator';
import {
  evaluateTimetablePreflight,
  TimetablePreflightReport,
} from '@/lib/timetablePreflight';

let timetableAuxEnsured = false;

export async function ensureTimetableAuxTables(): Promise<void> {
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

export function calcRealWeeklyHours(slotsList: any[]): string {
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

export function validateSlotsNoClashes(slotsToCheck: any[]): string | null {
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

export async function syncTeachersAcademicDuties(instId: string): Promise<number> {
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
    const existingDuties =
      typeof t.academic_duties === 'string'
        ? JSON.parse(t.academic_duties || '{}')
        : t.academic_duties || {};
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

export interface GenerateDraftParams {
  curriculumRules?: Record<string, SubjectRule[]>;
  workingDays?: string[];
  saturdayPeriodsLimit?: number | null;
  maxConsecutivePeriods?: number;
  labRooms?: LabRoomMapping[];
  targetClassIds?: string[];
  targetClasses?: string[];
  teacherConstraints?: TeacherConstraintRule[];
  fixedSlots?: FixedSlotDirective[];
  persistConfig?: boolean;
}

function normGradeToken(raw?: string | null): string {
  return String(raw || '')
    .replace(/^Class\s*/i, '')
    .trim()
    .toLowerCase();
}

export async function generateAndStageDraftTimetable(instId: string, params: GenerateDraftParams = {}) {
  await ensureTimetableAuxTables();

  const [configRows, classesRows, draftRows, liveRows] = await Promise.all([
    query(
      `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
       FROM institutional_timetable_configs WHERE institution_id = $1 LIMIT 1;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, class_grade, section, class_label
       FROM institutional_classes
       WHERE institution_id = $1 AND is_active = true;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT class_id, class_name, grade, section, room_number, day_of_week, period_number,
              time_slot, start_time, end_time, subject, subject_id, teacher_id, teacher_name, is_break
       FROM institutional_timetable_master
       WHERE institution_id = $1 AND is_break = false;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const cfg = configRows[0] || {};
  const workingDays =
    Array.isArray(params.workingDays) && params.workingDays.length > 0
      ? params.workingDays.filter((d) => (ALL_WEEKDAYS as readonly string[]).includes(d))
      : Array.isArray(cfg.working_days) && cfg.working_days.length > 0
      ? cfg.working_days
      : [...ALL_WEEKDAYS];

  const saturdayLimit =
    params.saturdayPeriodsLimit !== undefined
      ? params.saturdayPeriodsLimit
      : cfg.saturday_periods_limit !== undefined
      ? cfg.saturday_periods_limit
      : 4;
  const maxConsecutive = Math.max(
    1,
    Number(params.maxConsecutivePeriods ?? cfg.max_consecutive_periods ?? 3)
  );
  const labRooms: LabRoomMapping[] = Array.isArray(params.labRooms)
    ? params.labRooms
    : Array.isArray(cfg.lab_rooms)
    ? cfg.lab_rooms
    : [];

  if (params.persistConfig) {
    await query(
      `INSERT INTO institutional_timetable_configs (
         institution_id, working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms, updated_at
       )
       VALUES ($1, $2::jsonb, $3, $4, $5::jsonb, NOW())
       ON CONFLICT (institution_id) DO UPDATE SET
         working_days = EXCLUDED.working_days,
         saturday_periods_limit = EXCLUDED.saturday_periods_limit,
         max_consecutive_periods = EXCLUDED.max_consecutive_periods,
         lab_rooms = EXCLUDED.lab_rooms,
         updated_at = NOW();`,
      [
        instId,
        JSON.stringify(workingDays),
        saturdayLimit === null ? null : Number(saturdayLimit),
        maxConsecutive,
        JSON.stringify(labRooms),
      ]
    );
  }

  // Resolve scoped targetClassIds from explicit class IDs or labels like "Class 10-A" / "10 A"
  let resolvedTargetClassIds: string[] | undefined =
    Array.isArray(params.targetClassIds) && params.targetClassIds.length > 0 ? [...params.targetClassIds] : undefined;

  if ((!resolvedTargetClassIds || resolvedTargetClassIds.length === 0) && Array.isArray(params.targetClasses) && params.targetClasses.length > 0) {
    const matchedIds: string[] = [];
    for (const rawLabel of params.targetClasses) {
      const cleaned = String(rawLabel || '').trim().toLowerCase();
      const match = classesRows.find((c: any) => {
        const label = String(c.class_label || '').toLowerCase();
        const g = normGradeToken(c.class_grade);
        const s = String(c.section || '').trim().toLowerCase();
        return (
          label === cleaned ||
          `${g}-${s}` === cleaned ||
          `${g} ${s}` === cleaned ||
          `class ${g}-${s}` === cleaned ||
          `class ${g} - ${s}` === cleaned ||
          g === normGradeToken(cleaned)
        );
      });
      if (match) matchedIds.push(match.id);
    }
    if (matchedIds.length > 0) resolvedTargetClassIds = matchedIds;
  }

  const baseSlots: TimetableSlot[] = Array.isArray(draftRows[0]?.payload?.slots)
    ? draftRows[0].payload.slots
    : liveRows || [];

  const preservedSlots =
    resolvedTargetClassIds && resolvedTargetClassIds.length > 0
      ? baseSlots.filter((s) => {
          if (s.class_id && resolvedTargetClassIds!.includes(s.class_id)) return false;
          const sg = normGradeToken(s.grade);
          const ss = String(s.section || '').trim().toLowerCase();
          return !classesRows.some(
            (c: any) =>
              resolvedTargetClassIds!.includes(c.id) &&
              normGradeToken(c.class_grade) === sg &&
              String(c.section || '').trim().toLowerCase() === ss
          );
        })
      : undefined;

  const result = await generateMasterTimetable(params.curriculumRules, instId, {
    workingDays,
    saturdayPeriodsLimit: saturdayLimit,
    maxConsecutivePeriods: maxConsecutive,
    labRooms,
    targetClassIds: resolvedTargetClassIds,
    preservedSlots,
    teacherConstraints: params.teacherConstraints,
    fixedSlots: params.fixedSlots,
  });

  if (result.slots.length === 0) {
    return {
      success: false as const,
      error: result.conflictDetails[0] || 'Unable to generate schedule. Verify classrooms and teachers exist.',
      result,
    };
  }

  const mergedSlots = preservedSlots ? [...preservedSlots, ...result.slots] : result.slots;
  const stagedPayload = {
    ...result,
    slots: mergedSlots,
    totalPeriods: mergedSlots.length,
    classesCount: preservedSlots
      ? new Set(mergedSlots.map((s) => `${s.grade}-${s.section}`)).size
      : result.classesCount,
  };

  await query(
    `INSERT INTO institutional_timetable_drafts (institution_id, payload, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (institution_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`,
    [instId, JSON.stringify(stagedPayload)]
  );

  invalidateCache(`api_institution_timetable_${instId}`);

  return {
    success: true as const,
    payload: stagedPayload,
    generatedCount: result.slots.length,
    totalDraftSlots: mergedSlots.length,
    workingDays: result.workingDays,
    conflicts: result.conflicts,
    unqualifiedAssignments: result.unqualifiedAssignments,
    shortfalls: result.shortfalls,
    conflictDetails: result.conflictDetails,
    teacherWorkloads: result.teacherWorkloads,
  };
}

export interface DraftSlotEditOperation {
  op?: 'set' | 'clear' | 'swap';
  class_label?: string;
  grade?: string;
  section?: string;
  day_of_week: string;
  period_number: number;
  subject?: string;
  teacher_id?: string;
  teacher_name?: string;
  room_number?: string;
  swap_with?: { day_of_week: string; period_number: number };
}

export async function editStagedDraftTimetable(instId: string, operations: DraftSlotEditOperation[]) {
  await ensureTimetableAuxTables();
  if (!Array.isArray(operations) || operations.length === 0) {
    return { success: false as const, error: 'At least one slot edit operation is required.' };
  }

  const [draftRes, liveRows, classesRows, teachersRows, periodRows] = await Promise.all([
    query(`SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
    query(
      `SELECT class_id, class_name, grade, section, room_number, day_of_week, period_number,
              time_slot, start_time, end_time, subject, subject_id, teacher_id, teacher_name, is_break
       FROM institutional_timetable_master
       WHERE institution_id = $1 AND is_break = false;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, class_grade, section, class_label, room_number FROM institutional_classes WHERE institution_id = $1 AND is_active = true;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, full_name, department FROM institutional_staff WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active';`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT slot_order, label, start_time, end_time, is_break FROM institutional_period_slots WHERE institution_id = $1 ORDER BY slot_order ASC;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const draftPayload = draftRes[0]?.payload || {};
  let workingSlots: TimetableSlot[] = Array.isArray(draftPayload.slots)
    ? [...draftPayload.slots]
    : [...(liveRows || [])];

  if (workingSlots.length === 0 && classesRows.length === 0) {
    return { success: false as const, error: 'No draft or active timetable found to edit.' };
  }

  const periodLookup = new Map<number, { startTime: string; endTime: string }>();
  const periodsSource =
    periodRows.length > 0
      ? periodRows.filter((p: any) => !p.is_break).map((p: any) => ({ number: Number(p.slot_order), startTime: p.start_time, endTime: p.end_time }))
      : TIMETABLE_PERIODS;
  periodsSource.forEach((p: any) => periodLookup.set(p.number, { startTime: p.startTime, endTime: p.endTime }));

  const findClass = (op: DraftSlotEditOperation) => {
    const labelLower = String(op.class_label || '').trim().toLowerCase();
    const gToken = normGradeToken(op.grade);
    const secToken = String(op.section || '').trim().toUpperCase();
    return classesRows.find((c: any) => {
      const cg = normGradeToken(c.class_grade);
      const cs = String(c.section || '').trim().toUpperCase();
      if (labelLower) {
        const cl = String(c.class_label || '').toLowerCase();
        if (
          cl === labelLower ||
          `${cg}-${cs.toLowerCase()}` === labelLower ||
          `class ${cg}-${cs.toLowerCase()}` === labelLower ||
          `class ${cg} - ${cs.toLowerCase()}` === labelLower
        ) {
          return true;
        }
      }
      return gToken && cg === gToken && (!secToken || cs === secToken);
    });
  };

  const appliedSummaries: string[] = [];

  for (const op of operations) {
    const cls = findClass(op);
    if (!cls) {
      return {
        success: false as const,
        error: `Class "${op.class_label || `${op.grade || ''}-${op.section || ''}`}" not found in campus directory.`,
      };
    }
    const normGrade = String(cls.class_grade).replace(/^Class\s*/i, '').trim();
    const section = String(cls.section || 'A').trim().toUpperCase();
    const className = cls.class_label || `Class ${normGrade} - ${section}`;
    const mode = op.op || 'set';

    if (mode === 'clear') {
      const before = workingSlots.length;
      workingSlots = workingSlots.filter(
        (s) =>
          !(
            normGradeToken(s.grade) === normGradeToken(normGrade) &&
            String(s.section).toUpperCase() === section &&
            s.day_of_week === op.day_of_week &&
            Number(s.period_number) === Number(op.period_number)
          )
      );
      if (workingSlots.length < before) {
        appliedSummaries.push(`Cleared ${className} • ${op.day_of_week} P${op.period_number}`);
      }
      continue;
    }

    if (mode === 'swap' && op.swap_with) {
      const slotAIdx = workingSlots.findIndex(
        (s) =>
          normGradeToken(s.grade) === normGradeToken(normGrade) &&
          String(s.section).toUpperCase() === section &&
          s.day_of_week === op.day_of_week &&
          Number(s.period_number) === Number(op.period_number)
      );
      const slotBIdx = workingSlots.findIndex(
        (s) =>
          normGradeToken(s.grade) === normGradeToken(normGrade) &&
          String(s.section).toUpperCase() === section &&
          s.day_of_week === op.swap_with!.day_of_week &&
          Number(s.period_number) === Number(op.swap_with!.period_number)
      );
      if (slotAIdx === -1 || slotBIdx === -1) {
        return {
          success: false as const,
          error: `Both slots must exist in ${className} to swap (${op.day_of_week} P${op.period_number} <-> ${op.swap_with.day_of_week} P${op.swap_with.period_number}).`,
        };
      }
      const a = { ...workingSlots[slotAIdx] };
      const b = { ...workingSlots[slotBIdx] };
      workingSlots[slotAIdx] = {
        ...b,
        day_of_week: a.day_of_week,
        period_number: a.period_number,
        start_time: a.start_time,
        end_time: a.end_time,
        time_slot: a.time_slot,
      };
      workingSlots[slotBIdx] = {
        ...a,
        day_of_week: b.day_of_week,
        period_number: b.period_number,
        start_time: b.start_time,
        end_time: b.end_time,
        time_slot: b.time_slot,
      };
      appliedSummaries.push(
        `Swapped ${className}: ${op.day_of_week} P${op.period_number} (${a.subject}) <-> ${op.swap_with.day_of_week} P${op.swap_with.period_number} (${b.subject})`
      );
      continue;
    }

    // SET mode
    if (!op.subject) {
      return { success: false as const, error: `Subject is required to set ${className} • ${op.day_of_week} P${op.period_number}.` };
    }
    const existingIdx = workingSlots.findIndex(
      (s) =>
        normGradeToken(s.grade) === normGradeToken(normGrade) &&
        String(s.section).toUpperCase() === section &&
        s.day_of_week === op.day_of_week &&
        Number(s.period_number) === Number(op.period_number)
    );
    const existingSlot = existingIdx >= 0 ? workingSlots[existingIdx] : null;

    const matchedTeacher =
      (op.teacher_id && teachersRows.find((t: any) => t.id === op.teacher_id)) ||
      (op.teacher_name && teachersRows.find((t: any) => String(t.full_name).toLowerCase().includes(op.teacher_name!.toLowerCase()))) ||
      (existingSlot?.teacher_id ? teachersRows.find((t: any) => t.id === existingSlot.teacher_id) : null);

    if (!matchedTeacher) {
      return {
        success: false as const,
        error: `Could not resolve a faculty member for ${className} • ${op.day_of_week} P${op.period_number}. Specify a valid teacher name.`,
      };
    }

    const sub = await ensureCanonicalSubject(instId, { name: op.subject });
    const pTimes = periodLookup.get(Number(op.period_number)) || {
      startTime: existingSlot?.start_time || '08:30 AM',
      endTime: existingSlot?.end_time || '09:15 AM',
    };

    const nextSlot: TimetableSlot = {
      class_id: cls.id,
      class_name: className,
      grade: normGrade,
      section,
      room_number: (op.room_number || existingSlot?.room_number || cls.room_number || 'TBD').trim(),
      day_of_week: op.day_of_week,
      period_number: Number(op.period_number),
      time_slot: `${pTimes.startTime} - ${pTimes.endTime}`,
      start_time: pTimes.startTime,
      end_time: pTimes.endTime,
      subject: sub?.name || op.subject,
      subject_id: sub?.id || null,
      teacher_id: matchedTeacher.id,
      teacher_name: matchedTeacher.full_name,
      is_break: false,
    };

    if (existingIdx >= 0) workingSlots[existingIdx] = nextSlot;
    else workingSlots.push(nextSlot);

    appliedSummaries.push(
      `Set ${className} • ${op.day_of_week} P${op.period_number} -> ${nextSlot.subject} (${nextSlot.teacher_name})`
    );
  }

  const clashMsg = validateSlotsNoClashes(workingSlots);
  if (clashMsg) {
    return { success: false as const, error: `Draft edit rejected due to clash — ${clashMsg}` };
  }

  await query(
    `INSERT INTO institutional_timetable_drafts (institution_id, payload, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (institution_id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();`,
    [
      instId,
      JSON.stringify({
        ...draftPayload,
        slots: workingSlots,
        totalPeriods: workingSlots.length,
        generatedAt: new Date().toISOString(),
      }),
    ]
  );

  invalidateCache(`api_institution_timetable_${instId}`);

  return {
    success: true as const,
    applied: appliedSummaries,
    totalDraftSlots: workingSlots.length,
    message: `Updated staged draft timetable (${appliedSummaries.join('; ')}).`,
  };
}

export async function publishStagedDraftTimetable(instId: string, overrideSlots?: any[]) {
  await ensureTimetableAuxTables();

  const [draftRows, instRow] = await Promise.all([
    query(`SELECT payload FROM institutional_timetable_drafts WHERE institution_id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
    query(`SELECT current_academic_year FROM institutions WHERE id = $1 LIMIT 1;`, [instId]).catch(fallbackOnOptionalError([])),
  ]);

  const academicYear = instRow[0]?.current_academic_year || '2026 - 27';
  const draftSlots: any[] = Array.isArray(overrideSlots) && overrideSlots.length > 0
    ? overrideSlots
    : Array.isArray(draftRows[0]?.payload?.slots)
    ? draftRows[0].payload.slots
    : [];

  if (draftSlots.length > 0) {
    const clashMsg = validateSlotsNoClashes(draftSlots);
    if (clashMsg) {
      return { success: false as const, status: 409, error: `Cannot publish — ${clashMsg}` };
    }

    const pool = getDbPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM institutional_timetable_master WHERE institution_id = $1;`, [instId]);
      for (const slot of draftSlots) {
        const rawRoom = String(slot.room_number || '').trim();
        const safeRoom =
          rawRoom && rawRoom.toUpperCase() !== 'TBD'
            ? rawRoom.slice(0, 50)
            : (slot.class_name ? `TBD (${slot.class_name})` : 'TBD').slice(0, 50);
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
            safeRoom,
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

    // Automatically broadcast a campus-wide notice when the timetable is published
    await query(
      `INSERT INTO institutional_notices (
         institution_id, title, content, target_audience, priority, category, author
       ) VALUES ($1, $2, $3, 'all', 'normal', 'Academic', 'Campus Administration');`,
      [
        instId,
        'Timetable Updated',
        'The class timetable has been updated. Please take a look at the latest schedule.',
      ]
    ).catch((err) => console.warn('Auto-notice on timetable publish skipped:', err?.message));

    invalidateCache(`api_institution_timetable_${instId}`);
    invalidateCache(`api_institution_notices_${instId}`);
    invalidateCache(`api_institution_data_${instId}`);
    invalidateCache('api_teacher_');
    invalidateCache('api_student_');

    return {
      success: true as const,
      publishedCount: draftSlots.length,
      updatedTeachersCount,
      message: `Published ${draftSlots.length} periods & notified everyone.`,
    };
  }

  // Fallback: promote existing non-published rows in master table
  const allSlots = await query(
    `SELECT * FROM institutional_timetable_master WHERE institution_id = $1 AND is_break = false;`,
    [instId]
  );
  if (allSlots.length === 0) {
    return { success: false as const, status: 400, error: 'No draft or timetable slots exist to publish.' };
  }
  const clashMsg = validateSlotsNoClashes(allSlots);
  if (clashMsg) {
    return { success: false as const, status: 409, error: `Cannot publish — ${clashMsg}` };
  }

  await query(
    `UPDATE institutional_timetable_master SET status = 'published', updated_at = NOW() WHERE institution_id = $1;`,
    [instId]
  );
  const updatedTeachersCount = await syncTeachersAcademicDuties(instId);
  invalidateCache(`api_institution_timetable_${instId}`);
  invalidateCache('api_teacher_');

  return {
    success: true as const,
    publishedCount: allSlots.length,
    updatedTeachersCount,
    message: `Published ${allSlots.length} periods across ${updatedTeachersCount} faculty members.`,
  };
}

export async function computeTimetablePreflight(instId: string): Promise<TimetablePreflightReport> {
  await ensureTimetableAuxTables();

  const [
    classesRows,
    studentsRows,
    staffRows,
    staffSubjectRows,
    classSubjectRows,
    periodRows,
    configRows,
  ] = await Promise.all([
    query(
      `SELECT id, class_grade, section, class_label, room_number, homeroom_teacher_id, subjects
       FROM institutional_classes
       WHERE institution_id = $1 AND is_active = true
       ORDER BY class_grade ASC, section ASC;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, full_name, student_code, class_id, class_grade, section
       FROM institutional_students
       WHERE institution_id = $1 AND status = 'active';`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT id, staff_code, full_name, designation, department, academic_duties
       FROM institutional_staff
       WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active'
       ORDER BY full_name ASC;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT ss.staff_id, ss.subject_id, ss.is_primary, ss.max_periods_per_week, s.name as subject_name
       FROM institutional_staff_subjects ss
       LEFT JOIN institutional_subjects s ON s.id = ss.subject_id
       WHERE ss.institution_id = $1;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT cs.class_id, cs.subject_id, cs.teacher_id, cs.periods_per_week,
              s.name as subject_name, s.category as subject_category
       FROM institutional_class_subjects cs
       JOIN institutional_subjects s ON s.id = cs.subject_id
       WHERE cs.institution_id = $1;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT slot_order, label, is_break
       FROM institutional_period_slots
       WHERE institution_id = $1
       ORDER BY slot_order ASC;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
    query(
      `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
       FROM institutional_timetable_configs
       WHERE institution_id = $1
       LIMIT 1;`,
      [instId]
    ).catch(fallbackOnOptionalError([])),
  ]);

  const staffSubIdsMap = new Map<string, string[]>();
  const staffPrimaryMap = new Map<string, string[]>();
  const staffSecondaryMap = new Map<string, string[]>();
  const staffMaxMap = new Map<string, number>();

  for (const row of staffSubjectRows) {
    if (!staffSubIdsMap.has(row.staff_id)) staffSubIdsMap.set(row.staff_id, []);
    if (row.subject_id) staffSubIdsMap.get(row.staff_id)!.push(row.subject_id);
    if (row.subject_name) {
      if (row.is_primary === false) {
        if (!staffSecondaryMap.has(row.staff_id)) staffSecondaryMap.set(row.staff_id, []);
        staffSecondaryMap.get(row.staff_id)!.push(row.subject_name);
      } else {
        if (!staffPrimaryMap.has(row.staff_id)) staffPrimaryMap.set(row.staff_id, []);
        staffPrimaryMap.get(row.staff_id)!.push(row.subject_name);
      }
    }
    if (row.max_periods_per_week) {
      staffMaxMap.set(row.staff_id, Number(row.max_periods_per_week));
    }
  }

  const parsedTeachers = staffRows.map((t: any) => {
    const duties =
      typeof t.academic_duties === 'string'
        ? (() => {
            try {
              return JSON.parse(t.academic_duties);
            } catch {
              return {};
            }
          })()
        : t.academic_duties || {};

    const dbPrimary = staffPrimaryMap.get(t.id) || [];
    const dbSecondary = staffSecondaryMap.get(t.id) || [];
    const fallbackPrimary: string[] = Array.isArray(duties.primary_subjects)
      ? duties.primary_subjects
      : Array.isArray(duties.subjectsTaught)
      ? duties.subjectsTaught
      : Array.isArray(duties.subjects)
      ? duties.subjects
      : [];
    const fallbackSecondary: string[] = Array.isArray(duties.secondary_subjects)
      ? duties.secondary_subjects
      : [];

    return {
      id: t.id,
      full_name: t.full_name,
      staff_code: t.staff_code,
      department: t.department,
      designation: t.designation,
      primary_subjects: dbPrimary.length > 0 ? dbPrimary : fallbackPrimary,
      secondary_subjects: dbSecondary.length > 0 ? dbSecondary : fallbackSecondary,
      subject_ids: staffSubIdsMap.get(t.id) || [],
      max_periods_per_week: staffMaxMap.get(t.id) || Number(duties.max_periods_per_week) || 30,
    };
  });

  const cfg = configRows[0] || {};
  return evaluateTimetablePreflight({
    classes: classesRows,
    students: studentsRows,
    teachers: parsedTeachers,
    classSubjects: classSubjectRows,
    periodSlots: periodRows,
    config: {
      working_days: Array.isArray(cfg.working_days) ? cfg.working_days : undefined,
      saturday_periods_limit: cfg.saturday_periods_limit,
      max_consecutive_periods: cfg.max_consecutive_periods,
      lab_rooms: Array.isArray(cfg.lab_rooms) ? cfg.lab_rooms : [],
    },
  });
}
