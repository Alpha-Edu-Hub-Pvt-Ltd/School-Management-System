import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant, isValidUUID } from '@/lib/tenant';
import { getCached, setCached, invalidateCache } from '@/lib/cache';
import {
  generateMasterTimetable,
  DEFAULT_GRADE_CURRICULUM,
  TIMETABLE_DAYS,
  TIMETABLE_PERIODS,
  TimetableSlot,
} from '@/lib/timetableGenerator';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    if (!instId || !isValidUUID(instId)) {
      return NextResponse.json({
        success: true,
        isGenerated: false,
        academicYear: '2026-2027',
        status: 'draft',
        schedule: {},
        classrooms: [],
        breakTimes: [],
        unassignedSubjects: [],
        facultyWorkload: {},
        periodsCount: 8,
        totalSlots: 0,
        message: 'No active institution found.',
      }, {
        headers: {
          'X-Cache': 'EMPTY-TENANT',
        },
      });
    }

    const cacheKey = `api_institution_timetable_${instId}`;
    const cached = getCached<any>(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache': 'HIT',
          'Server-Timing': 'cache;desc="In-Memory Cache Hit"',
        },
      });
    }

    // 1. Fetch published slots from institutional_timetable_master
    const slots = await query(
      `SELECT id, institution_id, academic_year, status, class_name, grade, section,
              room_number, day_of_week, period_number, time_slot, start_time, end_time,
              subject, teacher_id, teacher_name, is_break, created_at, updated_at
       FROM institutional_timetable_master
       WHERE institution_id = $1
       ORDER BY day_of_week, period_number, class_name;`,
      [instId]
    );

    // 2. Fetch all classrooms for this tenant
    const classrooms = await query(
      `SELECT id, room_number, name, assigned_grade, assigned_section, building_block, standard_capacity
       FROM institutional_infrastructure
       WHERE institution_id = $1 AND space_type = 'classroom'
       ORDER BY assigned_grade DESC, assigned_section ASC;`,
      [instId]
    );

    // 3. Fetch all teaching staff for this tenant
    const teachers = await query(
      `SELECT id, staff_code, full_name, designation, department, email, phone, academic_duties
       FROM institutional_staff
       WHERE institution_id = $1 AND staff_type = 'Teacher'
       ORDER BY full_name ASC;`,
      [instId]
    );

    // 4. Fetch custom period timings for this institution
    const customPeriods = await query(
      `SELECT id, slot_order, label, start_time, end_time, is_break, break_name
       FROM institutional_period_slots
       WHERE institution_id = $1
       ORDER BY slot_order ASC;`,
      [instId]
    ).catch(() => []);

    // 5. Compute stats
    const totalPeriods = slots.length;
    const isPublished = totalPeriods > 0;
    const lastUpdated = slots.length > 0 ? slots[0].updated_at : null;

    const classesScheduled = Array.from(new Set(slots.map((s: any) => s.class_name)));
    const teachersScheduled = Array.from(new Set(slots.map((s: any) => s.teacher_name)));

    const activePeriods = customPeriods && customPeriods.length > 0
      ? customPeriods.map((p: any) => ({
          number: p.slot_order,
          startTime: p.start_time,
          endTime: p.end_time,
          label: p.label,
          isBreak: Boolean(p.is_break),
        }))
      : [];

    const shiftText = activePeriods.length > 0
      ? `Shift (${activePeriods[0].startTime} – ${activePeriods[activePeriods.length - 1].endTime})`
      : 'Schedule Not Configured';

    const payload = {
      success: true,
      institution: tenant,
      isPublished,
      lastUpdated,
      slots,
      classrooms,
      teachers: teachers.map((t: any) => ({
        id: t.id,
        name: t.full_name,
        code: t.staff_code,
        designation: t.designation,
        department: t.department,
        email: t.email,
        phone: t.phone,
        subjects: Array.isArray(t.academic_duties?.subjects) ? t.academic_duties.subjects : [],
        assignedClasses: Array.isArray(t.academic_duties?.classes_taught) ? t.academic_duties.classes_taught : [],
        periodsPerWeek: t.academic_duties?.periods_per_week || 0,
        weeklyWorkloadHours: t.academic_duties?.weekly_workload_hours || '0 Hours',
      })),
      stats: {
        totalClasses: classrooms.length,
        classesScheduledCount: classesScheduled.length,
        totalFaculty: teachers.length,
        facultyAllocatedCount: teachersScheduled.length,
        totalPeriods,
        conflicts: 0,
        workingShift: shiftText,
      },
      curriculumRules: DEFAULT_GRADE_CURRICULUM,
      timetableDays: TIMETABLE_DAYS,
      timetablePeriods: activePeriods,
    };

    setCached(cacheKey, payload, 30);

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error fetching timetable:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch timetable' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const tenant = await resolveTenant(request);
    const instId = tenant.id;

    const body = await request.json();
    const { action, curriculumRules, generatedSlots } = body;

    // ACTION 1: GENERATE PREVIEW
    if (action === 'generate') {
      const result = await generateMasterTimetable(curriculumRules, instId);
      return NextResponse.json({
        success: true,
        preview: result,
      });
    }

    // ACTION 2: ONE-CLICK PUBLISH TO ALL TEACHERS & SUPABASE
    if (action === 'publish') {
      let slotsToPublish: TimetableSlot[] = generatedSlots;

      // If client didn't supply generated slots, generate them fresh now
      if (!slotsToPublish || slotsToPublish.length === 0) {
        const result = await generateMasterTimetable(curriculumRules, instId);
        slotsToPublish = result.slots;
      }

      if (!slotsToPublish || slotsToPublish.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              'No slots could be generated. Please ensure campus classrooms and faculty members are provisioned first.',
          },
          { status: 400 }
        );
      }

      // Step A: Clear existing timetable slots for this institution
      await query(`DELETE FROM institutional_timetable_master WHERE institution_id = $1;`, [instId]);

      // Step B: Bulk insert all new slots into institutional_timetable_master using multi-row VALUES
      if (slotsToPublish.length > 0) {
        const valuePlaceholders: string[] = [];
        const queryParams: any[] = [];
        let pIndex = 1;

        for (const slot of slotsToPublish) {
          valuePlaceholders.push(
            `($${pIndex}, '2026 - 27', 'published', $${pIndex + 1}, $${pIndex + 2}, $${pIndex + 3}, $${pIndex + 4}, $${pIndex + 5}, $${pIndex + 6}, $${pIndex + 7}, $${pIndex + 8}, $${pIndex + 9}, $${pIndex + 10}, $${pIndex + 11}, $${pIndex + 12}, $${pIndex + 13})`
          );
          queryParams.push(
            instId,
            slot.class_name,
            slot.grade,
            slot.section,
            slot.room_number,
            slot.day_of_week,
            slot.period_number,
            slot.time_slot,
            slot.start_time,
            slot.end_time,
            slot.subject,
            slot.teacher_id,
            slot.teacher_name,
            slot.is_break || false
          );
          pIndex += 14;
        }

        const bulkQuery = `
          INSERT INTO institutional_timetable_master (
            institution_id, academic_year, status, class_name, grade, section,
            room_number, day_of_week, period_number, time_slot, start_time, end_time,
            subject, teacher_id, teacher_name, is_break
          ) VALUES ${valuePlaceholders.join(', ')};
        `;
        await query(bulkQuery, queryParams);
      }

      // Step C: Partition slots by teacher_id and update each teacher's institutional_staff record
      const teacherSlotsMap = new Map<string, any[]>();
      slotsToPublish.forEach((s) => {
        if (!s.teacher_id) return;
        if (!teacherSlotsMap.has(s.teacher_id)) {
          teacherSlotsMap.set(s.teacher_id, []);
        }
        teacherSlotsMap.get(s.teacher_id)!.push({
          day: s.day_of_week,
          time: s.start_time,
          period_number: s.period_number,
          subject: s.subject,
          class: s.class_name,
          room: s.room_number,
        });
      });

      let updatedTeachersCount = 0;
      for (const [teacherId, slotsList] of Array.from(teacherSlotsMap.entries())) {
        const uniqueClasses = Array.from(new Set(slotsList.map((s: any) => s.class)));
        const weeklyWorkloadHours = `${(slotsList.length * 0.75).toFixed(1)} Hours`;

        await query(
          `UPDATE institutional_staff
           SET academic_duties = jsonb_set(
             jsonb_set(
               jsonb_set(
                 jsonb_set(
                   COALESCE(academic_duties, '{}'::jsonb),
                   '{timetable}', $1::jsonb
                 ),
                 '{classes_taught}', $2::jsonb
               ),
               '{periods_per_week}', $3::jsonb
             ),
             '{weekly_workload_hours}', $4::jsonb
           ),
           updated_at = NOW()
           WHERE id = $5 AND institution_id = $6;`,
          [
            JSON.stringify(slotsList),
            JSON.stringify(uniqueClasses),
            JSON.stringify(slotsList.length),
            JSON.stringify(weeklyWorkloadHours),
            teacherId,
            instId,
          ]
        );
        updatedTeachersCount++;
      }

      // Step D: Sync institutional_schedules for master overview
      await query(`DELETE FROM institutional_schedules WHERE institution_id = $1;`, [instId]);
      for (const slot of slotsToPublish.slice(0, 14)) {
        await query(
          `INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type)
           VALUES ($1, $2, $3, $4, 'class');`,
          [
            instId,
            slot.start_time,
            slot.subject,
            `${slot.class_name} • Room ${slot.room_number} • ${slot.teacher_name}`,
          ]
        );
      }

      // Step E: Insert platform audit activity
      try {
        await query(
          `INSERT INTO platform_activities (institution_id, type, title, description, color, metadata)
           VALUES ($1, 'TIMETABLE_PUBLISHED', 'Master Timetable Published', $2, 'indigo', $3);`,
          [
            instId,
            `Master Timetable published with ${slotsToPublish.length} periods across ${teacherSlotsMap.size} teachers.`,
            JSON.stringify({
              totalSlots: slotsToPublish.length,
              teachersUpdated: updatedTeachersCount,
              academicYear: '2026 - 27',
            }),
          ]
        );
      } catch (actErr) {
        console.warn('Activity log skipped:', actErr);
      }

      // Step F: Broadcast official notice to all teachers
      try {
        await query(
          `INSERT INTO institutional_notices (institution_id, title, content, target_audience, priority)
           VALUES ($1, 'Master Academic Timetable Published (2026-27)',
                   'The master schedule for Academic Year 2026-27 has been finalized and published. All faculty members can now view their assigned periods and classrooms directly in their Teacher Timetable.',
                   'Teachers', 'High');`,
          [instId]
        );
      } catch (notErr) {
        console.warn('Notice broadcast skipped:', notErr);
      }

      return NextResponse.json({
        success: true,
        message: 'Timetable published successfully across all teachers and classes',
        publishedCount: slotsToPublish.length,
        updatedTeachersCount,
        publishedAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action specified' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in timetable POST:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Timetable operation failed' },
      { status: 500 }
    );
  }
}
