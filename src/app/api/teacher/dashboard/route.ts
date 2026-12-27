import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { invalidateCache, withCachedQuery } from '@/lib/cache';
import { resolveAuthorizedTeacher, requireTeacherAccess } from '@/lib/auth/guards';
import { requireInstitutionFeature } from '@/lib/auth/features';
import { isValidUUID } from '@/lib/tenant';
import { getTeacherSubjectQualifications } from '@/lib/teacherSubjects';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const staffId = searchParams.get('staff_id') || searchParams.get('teacher_id') || searchParams.get('id');

    const selectCols = `id, staff_code, full_name, email, phone, designation, department, staff_type, monthly_salary, personal_details, academic_duties, attendance_stats, leave_details, institution_id, to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'YYYY-MM-DD') AS date_joined_iso, to_char(COALESCE(NULLIF(date_joined, '2023-06-12'::date), created_at::date), 'FMDD Mon YYYY') AS date_joined_formatted`;
    const auth = await resolveAuthorizedTeacher<any>(request, staffId, selectCols);
    if (!auth.ok) return auth.response;

    const teacher = auth.teacher;
    if (!teacher) {
      return NextResponse.json({
        success: true,
        teacher: null,
        allTeachers: [],
        institution: null,
        classes: [],
        schedules: [],
        assignedHomeroom: null,
        students: [],
        notices: [],
        stats: {
          assignedClassesCount: 0,
          totalStudentsCount: 0,
          attendanceRate: '—',
          pendingEvaluationsCount: 0,
        },
      });
    }

    const institutionId = teacher.institution_id;
    const requestedDayParam = searchParams.get('day') || 'today';
    const cacheKey = `api_teacher_dashboard_${institutionId}_${teacher.id}_${auth.actor.role === 'faculty' ? 'self' : 'admin'}_${requestedDayParam}`;

    const { data: payload, hit } = await withCachedQuery(cacheKey, 20, async () => {
    const allTeachers = auth.actor.role === 'faculty'
      ? [teacher]
      : await query(
          `SELECT ${selectCols}
           FROM institutional_staff
           WHERE institution_id = $1
           ORDER BY full_name ASC;`,
          [institutionId]
        );

    // 2. Fetch institution, infrastructure, students, schedules, notices, calendar, leaves, payslips, and pending evaluations concurrently
    const [
      instRes,
      infraRes,
      studentsRes,
      schedulesRes,
      noticesRes,
      subjectsCatalog,
      qual,
      teacherClassSubjects,
      calendarEventsRes,
      pendingSubmissionsRes,
      teacherLeavesRes,
      homeroomLeavesRes,
      payslipsRes,
      masterSlotsRes,
    ] = await Promise.all([
      query(
        `SELECT id, name, slug, domain, contact_email, app_display_name,
                primary_color, teacher_primary_color, logo_url, tagline, features, current_academic_year
         FROM institutions WHERE id = $1 LIMIT 1;`,
        [institutionId]
      ),
      query(
        `SELECT id, room_number, class_label as name, 'classroom' as space_type, academic_year as building_block,
                '' as floor_number, REGEXP_REPLACE(class_grade, '^Class\\s*', '', 'i') as assigned_grade,
                section as assigned_section, max_capacity as standard_capacity, max_capacity as exam_capacity,
                homeroom_teacher_id
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY room_number ASC;`,
        [institutionId]
      ),
      query(
        `SELECT id, student_code, full_name, class_grade, section, roll_number, attendance_percentage, fee_status, status
         FROM institutional_students
         WHERE deleted_at IS NULL AND institution_id = $1
         ORDER BY roll_number ASC;`,
        [institutionId]
      ),
      query(
        `SELECT id, time_slot, title, subtitle, event_type, scheduled_date
         FROM institutional_schedules
         WHERE institution_id = $1
         ORDER BY time_slot ASC;`,
        [institutionId]
      ),
      query(
        `SELECT id, title, content, target_audience, priority, category,
                is_pinned, COALESCE(is_banner, false) AS is_banner,
                banner_title, banner_subtitle, banner_tag_1, banner_tag_2, banner_tag_3,
                created_at
         FROM institutional_notices
         WHERE institution_id = $1
           AND COALESCE(status, 'active') <> 'archived'
           AND LOWER(COALESCE(target_audience, 'all')) IN ('all', 'both', 'teachers', 'teacher', 'staff', 'faculty')
         ORDER BY COALESCE(is_banner, false) DESC, created_at DESC
         LIMIT 6;`,
        [institutionId]
      ),
      query(
        `SELECT id, name, code, category FROM institutional_subjects WHERE institution_id = $1 AND is_active = true ORDER BY name ASC;`,
        [institutionId]
      ),
      getTeacherSubjectQualifications(institutionId, teacher.id, teacher.academic_duties),
      query<{ class_id: string; subject_name: string }>(
        `SELECT cs.class_id::text, COALESCE(s.name, '') AS subject_name
         FROM institutional_class_subjects cs
         LEFT JOIN institutional_subjects s ON s.id = cs.subject_id
         WHERE cs.institution_id = $1 AND cs.teacher_id = $2;`,
        [institutionId, teacher.id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, title, description, event_type, target_audience
         FROM institutional_calendar_events
         WHERE institution_id = $1
           AND event_date >= CURRENT_DATE
           AND COALESCE(NULLIF(LOWER(TRIM(target_audience)), ''), 'all') IN ('all', 'teachers')
         ORDER BY event_date ASC
         LIMIT 6;`,
        [institutionId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT s.id, a.id AS assignment_id, a.title AS assignment_title, a.subject, a.class_target, s.submitted_at
         FROM institutional_assignment_submissions s
         JOIN institutional_assignments a ON a.id = s.assignment_id
         WHERE a.institution_id = $1 AND a.teacher_id = $2 AND UPPER(COALESCE(s.status, '')) = 'SUBMITTED'
         ORDER BY s.submitted_at DESC
         LIMIT 50;`,
        [institutionId, teacher.id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, leave_type, start_date, end_date, days_count, reason, status, applied_at, reviewed_by, remarks
         FROM institutional_leave_applications
         WHERE institution_id = $1 AND applicant_type = 'TEACHER' AND applicant_id = $2
         ORDER BY applied_at DESC
         LIMIT 30;`,
        [institutionId, teacher.id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT l.id, l.applicant_code, l.applicant_name, l.leave_type, l.start_date, l.end_date, l.days_count, l.reason, l.status, l.applied_at
         FROM institutional_leave_applications l
         WHERE l.institution_id = $1 AND l.applicant_type = 'STUDENT' AND l.status = 'PENDING'
         ORDER BY l.applied_at DESC
         LIMIT 30;`,
        [institutionId]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, billing_month, billing_year, basic_pay, hra, special_allowance, pf_deduction, tax_deduction, other_deductions, net_salary, payment_status, transaction_ref, disbursed_at
         FROM institutional_salary_slips
         WHERE institution_id = $1 AND staff_id = $2
         ORDER BY billing_year DESC, created_at DESC
         LIMIT 24;`,
        [institutionId, teacher.id]
      ).catch(fallbackOnOptionalError([])),
      query(
        `SELECT id, class_name, grade, section, room_number, day_of_week, period_number, time_slot, start_time, end_time, subject, is_break
         FROM institutional_timetable_master
         WHERE teacher_id = $1 AND status = 'published'
         ORDER BY day_of_week, period_number ASC;`,
        [teacher.id]
      ),
    ]);

    const institution = instRes[0] ?? null;

    // 3. Process teacher's classes dynamically from teacher.academic_duties and infrastructure
    const duties = teacher.academic_duties || {};
    const rawClassesTaught: string[] =
      Array.isArray(duties.classes_taught) && duties.classes_taught.length > 0
        ? duties.classes_taught
        : [];

    // Map classes from: (1) institutional_class_subjects, (2) homeroom_teacher_id, and (3) academic_duties.classes_taught
    // Always matched against active institutional_classes (infraRes) so deleted sections never appear.
    const subjectsByClassId = new Map<string, string[]>();
    for (const row of teacherClassSubjects || []) {
      const cid = String(row.class_id || '');
      const sName = String(row.subject_name || '').trim();
      if (!cid) continue;
      if (!subjectsByClassId.has(cid)) subjectsByClassId.set(cid, []);
      if (sName && !subjectsByClassId.get(cid)!.includes(sName)) {
        subjectsByClassId.get(cid)!.push(sName);
      }
    }

    const assignedRoomMap = new Map<string, { room: any; label?: string }>();

    // 1) Homeroom & subject-assigned active classes
    for (const room of infraRes) {
      const rid = String(room.id);
      if (room.homeroom_teacher_id === teacher.id || subjectsByClassId.has(rid)) {
        assignedRoomMap.set(rid, {
          room,
          label: room.name || `Class ${room.assigned_grade} - ${room.assigned_section}`,
        });
      }
    }

    // 2) Timetable-assigned active classes (published slots)
    for (const slot of masterSlotsRes || []) {
      const slotGrade = String(slot.grade || '').replace(/\D/g, '');
      const slotSection = String(slot.section || '').trim().toUpperCase();
      if (!slotGrade) continue;
      const matchingRoom = infraRes.find(
        (r) =>
          String(r.assigned_grade).trim() === slotGrade &&
          (!slotSection || String(r.assigned_section || '').trim().toUpperCase() === slotSection)
      );
      if (matchingRoom) {
        const rid = String(matchingRoom.id);
        if (!assignedRoomMap.has(rid)) {
          assignedRoomMap.set(rid, {
            room: matchingRoom,
            label: matchingRoom.name || `Class ${slotGrade} - ${slotSection}`,
          });
        }
        const sName = String(slot.subject || '').trim();
        if (sName) {
          if (!subjectsByClassId.has(rid)) subjectsByClassId.set(rid, []);
          if (!subjectsByClassId.get(rid)!.includes(sName)) {
            subjectsByClassId.get(rid)!.push(sName);
          }
        }
      }
    }

    // 3) Explicit classes_taught in academic_duties (filtered to active sections)
    for (const clsStr of rawClassesTaught) {
      const match = clsStr.match(/(?:Class\s*)?(\d+)\s*[-\s]*([A-Za-z])?/i);
      const grade = match ? match[1] : '';
      const section = match && match[2] ? match[2].toUpperCase() : '';
      if (!grade) continue;

      const matchingRoom = infraRes.find(
        (r) =>
          String(r.assigned_grade).trim() === grade &&
          (!section || String(r.assigned_section || '').trim().toUpperCase() === section)
      );
      if (matchingRoom && !assignedRoomMap.has(String(matchingRoom.id))) {
        assignedRoomMap.set(String(matchingRoom.id), { room: matchingRoom, label: clsStr });
      }
    }

    const classes = Array.from(assignedRoomMap.values()).map(({ room, label }) => {
      const grade = String(room.assigned_grade || '').trim();
      const section = String(room.assigned_section || '').trim().toUpperCase();
      const badge = `${grade}${section}` || '—';
      const classSubjectsList = subjectsByClassId.get(String(room.id)) || [];
      const fallbackSubject = Array.isArray(duties?.subjectsTaught) ? String(duties.subjectsTaught[0] || '') : '';
      const subjectLabel = classSubjectsList.length > 0 ? classSubjectsList.join(', ') : fallbackSubject;

      const matchingStudents = studentsRes.filter((s) => {
        const sGrade = String(s.class_grade || '').replace(/\D/g, '');
        return sGrade === grade && (!section || String(s.section || '').trim().toUpperCase() === section);
      });

      return {
        id: room.id,
        name: label || `Class ${grade} - ${section}`,
        grade,
        class_grade: grade,
        section,
        subject: subjectLabel,
        subjects: classSubjectsList,
        isHomeroom: room.homeroom_teacher_id === teacher.id,
        badge,
        roomNumber: room.room_number || 'Room not specified',
        buildingBlock: room.building_block || 'Not specified',
        studentCount: matchingStudents.length,
        students: matchingStudents,
      };
    });

    // Never fall back to returning all institutional classes when the teacher has none assigned.

    // 4. Derive Weekly Schedule & Today's Schedule for this teacher from real database records
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentWeekday = dayNames[new Date().getDay()];
    const activeDay = searchParams.get('day') || currentWeekday;

    // Fetch custom period definitions configured by the institution
    const instPeriods = await query(
      `SELECT slot_order, label, start_time, end_time, is_break, break_name
       FROM institutional_period_slots
       WHERE institution_id = $1
       ORDER BY slot_order ASC;`,
      [teacher.institution_id]
    );

    const weeklyByDay: Record<string, any[]> = {
      Monday: [],
      Tuesday: [],
      Wednesday: [],
      Thursday: [],
      Friday: [],
      Saturday: [],
    };

    // Index existing timetable slots by `${day}-${period_number}`
    const existingSlotMap = new Map<string, any>();
    if (masterSlotsRes && masterSlotsRes.length > 0) {
      masterSlotsRes.forEach((slot: any) => {
        existingSlotMap.set(`${slot.day_of_week}-${slot.period_number}`, {
          day: slot.day_of_week,
          period_number: slot.period_number,
          time: slot.start_time,
          endTime: slot.end_time,
          subject: slot.subject,
          class: slot.class_name,
          room: slot.room_number,
          timeRange: slot.time_slot || `${slot.start_time} - ${slot.end_time}`,
        });
      });
    } else if (Array.isArray(duties.timetable) && duties.timetable.length > 0) {
      duties.timetable.forEach((slot: any, idx: number) => {
        const slotDay = slot.day;
        const pNum = slot.period_number;
        if (!slotDay || pNum == null) return;
        existingSlotMap.set(`${slotDay}-${pNum}`, slot);
      });
    }

    const hasAnyTimetable = masterSlotsRes.length > 0 || (Array.isArray(duties.timetable) && duties.timetable.length > 0);

    // Build schedule dynamically based on the institution's actual periods or published slots
    if (hasAnyTimetable && instPeriods.length > 0) {
      // Case A: Institution has configured periods AND teacher has published timetable
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].forEach((dayKey) => {
        const daySlots: any[] = [];

        instPeriods.forEach((p: any) => {
          if (p.is_break) {
            daySlots.push({
              id: `tt-break-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: `${p.start_time} - ${p.end_time}`,
              startTime: p.start_time,
              endTime: p.end_time,
              subject: p.break_name || p.label || 'Break',
              classTitle: null,
              room: null,
              building: null,
              isBreak: true,
              isFreePeriod: false,
              status: 'break',
            });
            return;
          }

          const key = `${dayKey}-${p.slot_order}`;
          const found = existingSlotMap.get(key);

          if (found) {
            const roomMatch = infraRes.find((r) => r.room_number === found.room);
            daySlots.push({
              id: `tt-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: `${p.start_time} - ${p.end_time}`,
              startTime: p.start_time,
              endTime: p.end_time,
              subject: found.subject || null,
              classTitle: found.class || null,
              room: found.room ? `Room ${found.room}` : (roomMatch ? `Room ${roomMatch.room_number}` : null),
              building: roomMatch?.building_block || null,
              isBreak: false,
              isFreePeriod: false,
              status: 'upcoming',
            });
          } else {
            // Free period during active teaching slot
            daySlots.push({
              id: `tt-free-${dayKey}-${p.slot_order}`,
              day: dayKey,
              periodNumber: p.slot_order,
              timeRange: `${p.start_time} - ${p.end_time}`,
              startTime: p.start_time,
              endTime: p.end_time,
              subject: null,
              classTitle: null,
              room: null,
              building: null,
              isBreak: false,
              isFreePeriod: true,
              status: 'free',
            });
          }
        });

        weeklyByDay[dayKey] = daySlots;
      });
    } else if (hasAnyTimetable) {
      // Case B: Teacher has published timetable slots without explicit period config
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].forEach((dayKey) => {
        const daySlots: any[] = [];
        masterSlotsRes
          .filter((slot: any) => slot.day_of_week === dayKey)
          .forEach((slot: any) => {
            const roomMatch = infraRes.find((r) => r.room_number === slot.room_number);
            daySlots.push({
              id: slot.id || `tt-${dayKey}-${slot.period_number}`,
              day: dayKey,
              periodNumber: slot.period_number,
              timeRange: slot.time_slot || `${slot.start_time} - ${slot.end_time}`,
              startTime: slot.start_time,
              endTime: slot.end_time,
              subject: slot.subject,
              classTitle: slot.class_name,
              room: slot.room_number ? `Room ${slot.room_number}` : (roomMatch ? `Room ${roomMatch.room_number}` : null),
              building: roomMatch?.building_block || null,
              isBreak: Boolean(slot.is_break),
              isFreePeriod: false,
              status: 'upcoming',
            });
          });
        weeklyByDay[dayKey] = daySlots;
      });
    } else {
      // Case C: Clean 0-state when no timetable is published yet
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].forEach((dayKey) => {
        weeklyByDay[dayKey] = [];
      });
    }

    const allWeeklySlots = Object.values(weeklyByDay).flat();

    // Derive TODAY'S schedule for activeDay
    let todaySlots = [...(weeklyByDay[activeDay] || [])];
    if (todaySlots[0] && !todaySlots[0].isBreak && !todaySlots[0].isFreePeriod) {
      todaySlots[0].status = 'active';
    }

    // 5. Total Students Taught
    const totalStudentsCount = classes.reduce((acc, c) => acc + c.studentCount, 0);

    // 6. Attendance Rate
    const attendanceRate = teacher.attendance_stats?.overall_percentage != null
      ? `${teacher.attendance_stats.overall_percentage}%`
      : '—';

    // 7. Homeroom Class (only if teacher is actually homeroom_teacher_id or explicitly marked)
    const homeroomRoom = infraRes.find((r: any) => r.homeroom_teacher_id === teacher.id) || null;
    const homeroomClass = homeroomRoom
      ? homeroomRoom.name || `Class ${homeroomRoom.assigned_grade} - ${homeroomRoom.assigned_section}`
      : duties.homeroomClass || duties.class_teacher_of || null;

    // Filter homeroom student leaves to students belonging to this teacher's homeroom class
    const homeroomStudentCodes = new Set(
      homeroomRoom
        ? studentsRes
            .filter((s: any) => {
              const sg = String(s.class_grade || '').replace(/\D/g, '');
              const ss = String(s.section || '').trim().toUpperCase();
              return (
                sg === String(homeroomRoom.assigned_grade || '').trim() &&
                (!homeroomRoom.assigned_section ||
                  ss === String(homeroomRoom.assigned_section || '').trim().toUpperCase())
              );
            })
            .map((s: any) => String(s.student_code || '').trim())
        : []
    );
    const homeroomPendingLeaves = homeroomLeavesRes.filter((l: any) =>
      homeroomStudentCodes.has(String(l.applicant_code || '').trim())
    );

    // 8. Pending work items (live assignment submissions + homeroom leave approvals + attendance)
    const pendingEvaluationsCount = pendingSubmissionsRes.length;
    const pendingWork: any[] = [];
    if (pendingEvaluationsCount > 0) {
      pendingWork.push({
        id: 'pw-eval',
        type: 'assignment',
        title: `${pendingEvaluationsCount} Submission${pendingEvaluationsCount === 1 ? '' : 's'} to Grade`,
        subtitle: pendingSubmissionsRes[0]?.assignment_title || 'Assignment Evaluation',
        badge: `${pendingEvaluationsCount} Pending`,
        badgeColor: 'amber',
        action: 'assignments',
      });
    }
    if (homeroomPendingLeaves.length > 0) {
      pendingWork.push({
        id: 'pw-leave',
        type: 'attendance',
        title: `${homeroomPendingLeaves.length} Student Leave Request${homeroomPendingLeaves.length === 1 ? '' : 's'}`,
        subtitle: homeroomClass || 'Homeroom Approval',
        badge: 'Pending',
        badgeColor: 'rose',
        action: 'leave',
      });
    }
    if (classes.length > 0 && pendingWork.length === 0) {
      pendingWork.push({
        id: 'pw-att',
        type: 'attendance',
        title: 'Daily Roll Call',
        subtitle: homeroomClass || classes[0]?.name || 'Assigned Classes',
        badge: 'Today',
        badgeColor: 'indigo',
        action: 'attendance',
      });
    }

    // 9. Upcoming Calendar Events (merged from institutional_calendar_events + relevant notices)
    const calendarUpcoming = (calendarEventsRes || []).map((ev: any) => ({
      id: `cal-${ev.id}`,
      title: ev.title,
      subtitle: ev.description || ev.event_type || 'Academic Event',
      dateBadge: ev.event_date
        ? new Date(ev.event_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : 'Scheduled',
      category: ev.event_type || 'Event',
      color: ev.event_type === 'holiday' ? 'rose' : ev.event_type === 'exam' ? 'amber' : 'indigo',
    }));
    const noticeUpcoming = noticesRes.slice(0, 4).map((n: any, idx: number) => ({
      id: `up-${n.id || idx}`,
      title: n.title,
      subtitle: n.target_audience === 'staff' ? 'Faculty Briefing' : 'Campus Notice',
      dateBadge: n.created_at ? new Date(n.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Scheduled',
      category: 'Notice',
      color: 'indigo',
    }));
    const upcomingEvents = [...calendarUpcoming, ...noticeUpcoming].slice(0, 6);

    // 10. Official messages from Institutional Admin / Authorized Authority
    const adminMessages = noticesRes.map((n: any) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      sender:
        n.priority === 'urgent'
          ? 'Office of the Principal'
          : n.target_audience === 'staff'
          ? 'Academic Coordinator'
          : 'Institutional Admin',
      senderRole: 'Authorized Authority',
      priority: n.priority || 'normal',
      target_audience: n.target_audience,
      created_at: n.created_at,
      formattedTime: formatNoticeTime(n.created_at),
    }));

    // 11. Fetch live Examination Duties and Published Examinations for this teacher
    const [examDutiesRes, activeExamsRes] = await Promise.all([
      query(
        `SELECT d.*, e.title as exam_title, e.phase as exam_phase
         FROM institutional_exam_duties d
         JOIN institutional_examinations e ON e.id = d.exam_id
         WHERE d.institution_id = $1 AND (d.staff_id = $2 OR d.staff_name ILIKE $3)
         ORDER BY d.exam_date ASC, d.start_time ASC;`,
        [institutionId, teacher.id, `%${teacher.full_name}%`]
      ),
      query(
        `SELECT e.*, 
           COALESCE((SELECT COUNT(*)::int FROM institutional_exam_papers p WHERE p.exam_id = e.id), 0) as total_papers_count
         FROM institutional_examinations e
         WHERE e.institution_id = $1 AND e.status IN ('Scheduled', 'Published', 'Ongoing', 'Completed', 'Results Published')
         ORDER BY e.start_date ASC;`,
        [institutionId]
      ),
    ]);

    const examDuties = examDutiesRes;

    // Enrich teacher object by flattening personal_details and leave_details to top-level for mobile app
    const pd = typeof teacher.personal_details === 'string'
      ? JSON.parse(teacher.personal_details)
      : (teacher.personal_details || {});
    const ld = typeof teacher.leave_details === 'string'
      ? JSON.parse(teacher.leave_details)
      : (teacher.leave_details || {});

    const enrichedTeacher = {
      ...teacher,
      date_joined: teacher.date_joined_iso || teacher.date_joined || null,
      date_joined_formatted: teacher.date_joined_formatted || null,
      personal_details: pd,
      leave_details: ld,
      address: pd.address || pd.residential_address || null,
      emergency_contact: pd.emergency_contact?.phone || pd.emergency_contact?.name || (typeof pd.emergency_contact === 'string' ? pd.emergency_contact : null),
      date_of_birth: pd.dob || pd.date_of_birth || null,
      academic_qualifications: pd.qualifications || pd.academic_qualifications || null,
      blood_group: pd.blood_group || null,
      gender: pd.gender || null,
      languages: Array.isArray(pd.languages) ? pd.languages : [],
      alt_phone: pd.alt_phone || null,
      bio: pd.bio || null,
      teaching_philosophy: pd.teaching_philosophy || null,
      primary_subjects: qual.primary_subjects,
      secondary_subjects: qual.secondary_subjects,
      max_periods_per_week: qual.max_periods_per_week,
      leave_balance: ld.casual_leave_balance !== undefined ? ld.casual_leave_balance : null,
      salary_net: teacher.monthly_salary ? parseFloat(teacher.monthly_salary) : null,
    };

    const enrichedAllTeachers = allTeachers.map((t: any) => {
      const tPd = typeof t.personal_details === 'string' ? JSON.parse(t.personal_details) : (t.personal_details || {});
      return {
        ...t,
        personal_details: tPd,
        address: tPd.address || null,
        emergency_contact: tPd.emergency_contact?.phone || null,
        date_of_birth: tPd.dob || null,
        academic_qualifications: tPd.qualifications || null,
        blood_group: tPd.blood_group || null,
      };
    });

    return {
      success: true,
      teacher: enrichedTeacher,
      allTeachers: enrichedAllTeachers,
      institution,
      classes,
      schedules: todaySlots,
      weeklyTimetable: weeklyByDay,
      allWeeklySlots,
      activeDay,
      students: studentsRes,
      allClassrooms: infraRes,
      subjectsCatalog,
      notices: noticesRes,
      adminMessages,
      pendingWork,
      upcomingEvents,
      homeroomClass,
      assignedHomeroom: homeroomRoom ? `${homeroomRoom.assigned_grade}${homeroomRoom.assigned_section ? `-${homeroomRoom.assigned_section}` : ''}` : null,
      examinations: activeExamsRes,
      examDuties,
      leaveHistory: teacherLeavesRes,
      homeroomPendingLeaves,
      payslips: payslipsRes,
      stats: {
        assignedClassesCount: classes.length,
        totalStudentsCount,
        attendanceRate,
        pendingEvaluationsCount,
      },
    };
    });

    return NextResponse.json(payload, {
      headers: { 'X-Cache': hit ? 'HIT' : 'MISS' },
    });
  } catch (error: any) {
    console.error('Error fetching teacher dashboard payload:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load teacher dashboard' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

function addMinutes(timeStr: string, minutes: number): string {
  try {
    const parts = timeStr.trim().split(/[:\s]/);
    if (parts.length < 3) return timeStr;
    let hours = parseInt(parts[0], 10);
    const mins = parseInt(parts[1], 10);
    const ampm = parts[2].toUpperCase();

    if (ampm === 'PM' && hours < 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;

    const total = hours * 60 + mins + minutes;
    let newH = Math.floor(total / 60) % 24;
    const newM = total % 60;
    const newAmpm = newH >= 12 ? 'PM' : 'AM';
    newH = newH % 12 || 12;

    const padH = String(newH).padStart(2, '0');
    const padM = String(newM).padStart(2, '0');
    return `${padH}:${padM} ${newAmpm}`;
  } catch {
    return timeStr;
  }
}

function formatNoticeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffHours = Math.abs(now.getTime() - d.getTime()) / 36e5;
    if (diffHours < 24) {
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  } catch {
    return 'Recently';
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, staff_id, payload } = body;

    const auth = await requireTeacherAccess(request, staff_id);
    if (!auth.ok) return auth.response;

    if (action === 'save_attendance') {
      return NextResponse.json(
        {
          success: false,
          code: 'USE_ATTENDANCE_API',
          error: 'Attendance recording via dashboard action is disabled. Use /api/institution/attendance.',
        },
        { status: 501 }
      );
    }

    if (action === 'apply_leave') {
      const { leave_type, days_count, start_date, reason } = payload || {};
      const targetStaffId =
        auth.actor.role === 'faculty'
          ? auth.actor.userId
          : String(staff_id || '').trim();

      if (!targetStaffId || !isValidUUID(targetStaffId)) {
        return NextResponse.json({ success: false, error: 'A valid staff ID is required.' }, { status: 400 });
      }

      const scopedTenantId = auth.actor.isSuperAdmin
        ? (typeof payload?.institution_id === 'string' && isValidUUID(payload.institution_id)
            ? payload.institution_id.trim()
            : null)
        : auth.actor.tenantId;

      if (!auth.actor.isSuperAdmin && (!scopedTenantId || !isValidUUID(scopedTenantId))) {
        return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
      }

      if (scopedTenantId) {
        const leaveGate = await requireInstitutionFeature(
          scopedTenantId,
          'leave_management',
          'Leave Applications'
        );
        if (leaveGate) return leaveGate;
      }

      if (!['Casual Leave', 'Earned Leave', 'Medical Leave'].includes(leave_type)) {
        return NextResponse.json({ success: false, error: 'A valid leave type is required.' }, { status: 400 });
      }
      const days = Number(days_count);
      if (!Number.isFinite(days) || days <= 0 || !start_date || !reason?.trim()) {
        return NextResponse.json({ success: false, error: 'Leave days, start date and reason are required.' }, { status: 400 });
      }

      const staffRes = await query<{ leave_details: Record<string, any> | null; institution_id: string }>(
        `SELECT leave_details, institution_id::text AS institution_id
         FROM institutional_staff
         WHERE id = $1::uuid
           AND ($2::uuid IS NULL OR institution_id = $2::uuid)
         LIMIT 1;`,
        [targetStaffId, scopedTenantId]
      );

      if (staffRes.length === 0) {
        return NextResponse.json({ success: false, error: 'Staff record not found.' }, { status: 404 });
      }

      const recordInstitutionId = staffRes[0].institution_id;
      if (auth.actor.isSuperAdmin && !scopedTenantId) {
        const leaveGate = await requireInstitutionFeature(
          recordInstitutionId,
          'leave_management',
          'Leave Applications'
        );
        if (leaveGate) return leaveGate;
      }

      const details = staffRes[0].leave_details || {};
      const balanceKey = leave_type === 'Casual Leave'
        ? 'casual_leave_balance'
        : leave_type === 'Earned Leave'
          ? 'earned_leave_balance'
          : 'medical_leave_balance';
      const balance = details[balanceKey];
      if (typeof balance !== 'number' || !Number.isFinite(balance)) {
        return NextResponse.json(
          { success: false, error: 'Leave balance is not configured for this leave type. Contact your institution administrator.' },
          { status: 409 }
        );
      }
      if (balance < days) {
        return NextResponse.json({ success: false, error: 'Insufficient leave balance.' }, { status: 409 });
      }

      details[balanceKey] = balance - days;
      const newApp = {
        id: randomUUID(),
        days,
        type: leave_type,
        dates: start_date,
        reason: reason.trim(),
        status: 'Pending Approval',
      };
      details.recent_applications = [newApp, ...(details.recent_applications || [])];

      await query(
        `UPDATE institutional_staff
         SET leave_details = $1::jsonb, updated_at = NOW()
         WHERE id = $2::uuid AND institution_id = $3::uuid;`,
        [JSON.stringify(details), targetStaffId, recordInstitutionId]
      );

      return NextResponse.json({ success: true, leave_details: details });
    }

    if (action === 'broadcast_announcement') {
      const { title, content, target_class, institution_id } = payload || {};
      const requestedInstId = typeof institution_id === 'string' ? institution_id.trim() : '';

      let targetTenantId: string | null = null;
      if (auth.actor.isSuperAdmin) {
        if (!requestedInstId || !isValidUUID(requestedInstId)) {
          return NextResponse.json({ success: false, error: 'Valid institution_id is required.' }, { status: 400 });
        }
        targetTenantId = requestedInstId;
      } else {
        if (!auth.actor.tenantId || !isValidUUID(auth.actor.tenantId)) {
          return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
        }
        if (requestedInstId && requestedInstId !== auth.actor.tenantId) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: Cross-tenant announcement denied.' },
            { status: 403 }
          );
        }
        targetTenantId = auth.actor.tenantId;
      }

      const noticeTitle = String(title || (target_class ? `Class Announcement: ${target_class}` : '')).trim();
      const noticeContent = String(content || '').trim();
      if (!noticeTitle || !noticeContent) {
        return NextResponse.json(
          { success: false, error: 'Announcement title and content are required.' },
          { status: 400 }
        );
      }

      await query(
        `INSERT INTO institutional_notices (institution_id, title, content, target_audience, priority, created_at)
         VALUES ($1::uuid, $2, $3, $4, $5, NOW());`,
        [targetTenantId, noticeTitle, noticeContent, 'parents', 'normal']
      );
      invalidateCache(`api_institution_notices_${targetTenantId}`);
      invalidateCache(`api_institution_data_${targetTenantId}`);
      invalidateCache('api_institution_notices_');
      invalidateCache('api_teacher_');

      return NextResponse.json({ success: true, message: 'Broadcast published to database' });
    }

    if (action === 'save_marks') {
      return NextResponse.json(
        {
          success: false,
          code: 'USE_RESULTS_API',
          error: 'Marks submission via dashboard action is disabled. Use /api/institution/results/marks.',
        },
        { status: 501 }
      );
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error: any) {
    console.error('Error handling teacher dashboard POST action:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: getHttpErrorStatus(error) });
  }
}
