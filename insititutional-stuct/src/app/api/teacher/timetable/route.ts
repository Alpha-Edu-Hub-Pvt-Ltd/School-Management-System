import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { resolveTenant } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');
    const requestedDay = searchParams.get('day'); // Optional filter e.g. 'Monday'

    // 1. Fetch teacher record
    let teacher: any = null;
    if (staffId) {
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, academic_duties
         FROM institutional_staff
         WHERE id::text = $1 OR staff_code = $1
         LIMIT 1;`,
        [staffId]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      // Fallback: resolve tenant and find first teacher
      const tenant = await resolveTenant(request);
      const res = await query(
        `SELECT id, institution_id, staff_code, full_name, designation, department, email, phone, academic_duties
         FROM institutional_staff
         WHERE ($1::uuid IS NULL OR institution_id = $1) AND staff_type = 'Teacher'
         ORDER BY full_name ASC
         LIMIT 1;`,
        [tenant.id || null]
      );
      if (res.length > 0) teacher = res[0];
    }

    if (!teacher) {
      return NextResponse.json(
        { success: false, error: 'Teacher record not found.' },
        { status: 404 }
      );
    }

    const institutionId = teacher.institution_id;

    // 2. Fetch master timetable slots and classrooms
    const [slotsRes, infraRes, customPeriods] = await Promise.all([
      query(
        `SELECT id, institution_id, academic_year, status, class_name, grade, section,
                room_number, day_of_week, period_number, time_slot, start_time, end_time,
                subject, teacher_id, teacher_name, is_break, created_at, updated_at
         FROM institutional_timetable_master
         WHERE institution_id = $1
           AND (teacher_id = $2 OR teacher_name ILIKE $3)
         ORDER BY day_of_week, period_number ASC;`,
        [institutionId, teacher.id, `%${teacher.full_name}%`]
      ),
      query(
        `SELECT id, room_number, class_label as name, academic_year as building_block,
                '' as floor_number, REGEXP_REPLACE(class_grade, '^Class\\s*', '', 'i') as assigned_grade, section as assigned_section
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY room_number ASC;`,
        [institutionId]
      ),
      query(
        `SELECT id, slot_order, label, start_time, end_time, is_break, break_name
         FROM institutional_period_slots
         WHERE institution_id = $1
         ORDER BY slot_order ASC;`,
        [institutionId]
      ).catch(() => []),
    ]);

    const duties = typeof teacher.academic_duties === 'string'
      ? JSON.parse(teacher.academic_duties)
      : (teacher.academic_duties || {});

    // Map existing slots by day and period
    const existingSlotMap = new Map<string, any>();
    if (slotsRes.length > 0) {
      slotsRes.forEach((slot: any) => {
        const key = `${slot.day_of_week}-${slot.period_number}`;
        existingSlotMap.set(key, {
          id: slot.id,
          subject: slot.subject,
          class: slot.class_name,
          grade: slot.grade,
          section: slot.section,
          room: slot.room_number,
          timeRange: slot.time_slot || `${slot.start_time} - ${slot.end_time}`,
          startTime: slot.start_time,
          endTime: slot.end_time,
          isBreak: Boolean(slot.is_break),
        });
      });
    } else if (Array.isArray(duties.timetable) && duties.timetable.length > 0) {
      duties.timetable.forEach((slot: any, idx: number) => {
        const slotDay = slot.day || 'Monday';
        const pNum = slot.period_number || (idx + 1);
        existingSlotMap.set(`${slotDay}-${pNum}`, slot);
      });
    }

    const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const weeklySchedule: Record<string, any[]> = {};

    DAYS.forEach((dayKey) => {
      const daySlots: any[] = [];

      if (customPeriods.length > 0) {
        customPeriods.forEach((p: any) => {
          if (p.is_break) {
            daySlots.push({
              id: `tt-break-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: `${p.start_time} - ${p.end_time}`,
              startTime: p.start_time,
              endTime: p.end_time,
              subject: p.break_name || p.label || 'Break',
              classTitle: 'Campus Recess',
              room: 'Staff Room',
              building: 'Campus',
              isBreak: true,
              isFreePeriod: false,
              status: 'break',
            });
            return;
          }

          const key = `${dayKey}-${p.slot_order}`;
          const found = existingSlotMap.get(key);

          if (found) {
            const roomMatch = infraRes.find((r: any) => r.room_number === found.room);
            daySlots.push({
              id: found.id || `tt-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: found.timeRange || `${p.start_time} - ${p.end_time}`,
              startTime: found.startTime || p.start_time,
              endTime: found.endTime || p.end_time,
              subject: found.subject || teacher.department || 'Subject Instruction',
              classTitle: found.class || 'Assigned Class',
              room: found.room ? `Room ${found.room}` : (roomMatch ? `Room ${roomMatch.room_number}` : 'Room TBA'),
              building: roomMatch?.building_block || 'Academic Block',
              isBreak: false,
              isFreePeriod: false,
              status: 'upcoming',
            });
          } else {
            daySlots.push({
              id: `tt-free-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: `${p.start_time} - ${p.end_time}`,
              startTime: p.start_time,
              endTime: p.end_time,
              subject: 'No Class Scheduled',
              classTitle: 'Free Period / Planning',
              room: 'Staff Room',
              building: 'Academic Block',
              isBreak: false,
              isFreePeriod: true,
              status: 'free',
            });
          }
        });
      } else {
        // Fallback: check slots from master directly
        const daySpecificSlots = slotsRes.filter((s: any) => s.day_of_week === dayKey);
        daySpecificSlots.forEach((slot: any) => {
          daySlots.push({
            id: slot.id,
            day: slot.day_of_week,
            periodNumber: slot.period_number,
            timeRange: slot.time_slot || `${slot.start_time} - ${slot.end_time}`,
            startTime: slot.start_time,
            endTime: slot.end_time,
            subject: slot.subject,
            classTitle: slot.class_name,
            room: slot.room_number ? `Room ${slot.room_number}` : 'Classroom',
            building: 'Academic Block',
            isBreak: Boolean(slot.is_break),
            isFreePeriod: false,
            status: 'upcoming',
          });
        });
      }

      weeklySchedule[dayKey] = daySlots;
    });

    const activeDay = requestedDay && DAYS.includes(requestedDay) ? requestedDay : 'Monday';
    const activeDaySchedule = weeklySchedule[activeDay] || [];

    return NextResponse.json({
      success: true,
      teacher: {
        id: teacher.id,
        staff_code: teacher.staff_code,
        full_name: teacher.full_name,
        designation: teacher.designation,
        department: teacher.department,
      },
      day: activeDay,
      daySchedule: activeDaySchedule,
      weeklySchedule,
      totalWeeklyClasses: Object.values(weeklySchedule).flat().filter((s: any) => !s.isBreak && !s.isFreePeriod).length,
    });
  } catch (error: any) {
    console.error('Error fetching teacher timetable:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch timetable.' },
      { status: 500 }
    );
  }
}
