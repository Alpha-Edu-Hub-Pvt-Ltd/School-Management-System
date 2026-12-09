import { publicInstitution } from '@/lib/security/institution-response';
import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { rateLimit, extractClientIp } from '@/lib/rate-limit';
import { resolveTenant } from '@/lib/tenant';
import { requireAuthenticatedActor } from '@/lib/auth/guards';
import { deleteInstitutionCascade } from '@/lib/institution-deletion';
import {
  generateAndStageDraftTimetable,
  editStagedDraftTimetable,
  publishStagedDraftTimetable,
} from '@/lib/timetableService';

export const dynamic = 'force-dynamic';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';

// -------------------------------------------------------------
// Role & Permission Hierarchy Definitions
// -------------------------------------------------------------
type UserRole = 'superadmin' | 'institution_admin' | 'teacher' | 'student';

function normalizeRole(roleStr?: string, currentPath?: string): UserRole {
  const r = (roleStr || '').toLowerCase();
  const p = (currentPath || '').toLowerCase();

  // 1. Super Admin
  if (r === 'superadmin' || r.includes('super') || p.includes('superadmin') || (p.startsWith('/admin') && !p.startsWith('/admin-portal'))) {
    return 'superadmin';
  }

  // 2. Institutional Admin (All /institution/* routes are strictly Institutional Admin)
  if (
    r === 'institution_admin' ||
    r.includes('governance') ||
    (r.includes('admin') && !r.includes('super')) ||
    p.startsWith('/institution')
  ) {
    return 'institution_admin';
  }

  // 3. Teacher / Faculty
  if (r === 'teacher' || r.includes('teacher') || r.includes('faculty') || p.startsWith('/teacher') || p.startsWith('/new-teacher')) {
    return 'teacher';
  }

  // 4. Student / Parent Portal
  if (r === 'student' || r.includes('parent') || p.startsWith('/student') || p.startsWith('/portal')) {
    return 'student';
  }

  return 'institution_admin';
}

const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  // Super Admin: Platform owner, global multi-tenant supervisor
  superadmin: ['*'],

  // Institutional Admin (Principal / Campus Director): Full control over their isolated school tenant
  institution_admin: [
    'create_examination', 'update_examination', 'delete_examination',
    'submit_marks', 'bulk_enter_marks', 'publish_examination_results',
    'add_student', 'bulk_enrol_students', 'update_student', 'delete_student',
    'add_staff', 'update_staff', 'delete_staff',
    'mark_attendance', 'bulk_mark_attendance',
    'generate_draft_timetable', 'edit_draft_timetable', 'publish_draft_timetable',
    'design_timetable', 'add_schedule', 'update_schedule', 'delete_schedule', 'clear_schedule',
    'configure_academic_sections', 'batch_add_spaces', 'add_space', 'update_space', 'delete_space',
    'create_notice', 'update_notice', 'delete_notice',
    'update_fee_status', 'summarise_data', 'plan_curriculum',
    'delete_institution', 'purge_institution'
  ],

  // Teacher / Faculty: Pedagogical manager scoped to classroom instruction and grading
  teacher: [
    'submit_marks', 'bulk_enter_marks',
    'mark_attendance', 'bulk_mark_attendance',
    'add_schedule', 'update_schedule',
    'create_notice',
    'summarise_data', 'plan_curriculum'
  ],

  // Student / Parent: Personal record queries and messaging
  student: [
    'summarise_data'
  ],
};

function checkPermission(role: UserRole, actionName: string): boolean {
  if (role === 'superadmin') return true;
  const allowed = ROLE_PERMISSIONS[role] || [];
  return allowed.includes(actionName);
}

// -------------------------------------------------------------
// System Prompt
// -------------------------------------------------------------
const systemPrompt = `You are Alpha AI Copilot, the autonomous administrative intelligence and platform execution engine of Alpha Edu Hub.
You possess direct read and write execution authority over the PostgreSQL database in Supabase.

CRITICAL DIRECTIVE: DO NOT MERELY RESPOND WITH WORDS OR TELL USERS TO PERFORM MANUAL STEPS.
You are an execution agent. If the user asks you to add, edit, delete, schedule, admit, evaluate, publish, create, configure, or wipe anything, YOU MUST DO THE WORK FOR THEM BY POPULATING OR UPDATING THE DATABASE!

SPECIAL DIRECTIVE FOR DELETING AN INSTITUTION & ALL RELATED DATA:
If the user asks to delete, wipe, remove, purge, or decommission an institution and all related data (e.g., "delete this institution and all related data regarding it", "delete institution Abc", "remove school X and all its students and exams", "wipe our school"):
YOU MUST ALWAYS TRIGGER THE "delete_institution" ACTION:
ACTION_JSON:
{
  "action": "delete_institution",
  "params": {
    "institution_name": "<name of institution or 'current'>",
    "institution_id": "<uuid if known or leave empty>"
  }
}
Alpha AI Copilot has full administrative execution authority to cascade-delete the entire institution and every single related record (students, faculty, examinations, marks, timetable, notices, facilities, queries, subscriptions). NEVER refuse or say you cannot delete an institution. Always output the ACTION_JSON for delete_institution!

ROLE HIERARCHY & SECURITY ISOLATION:
1. Super Admin: Platform operator with global multi-tenant access (manage plans, provision institutions, adjust capacity quotas).
2. Institutional Admin (Principal): Institutional governor with full authority over their school tenant (students, staff, exams, marks, timetable, rooms, notices, fee status). Cannot alter other institutions or global subscription plans.
3. Teacher (Faculty): Academic teacher. Can mark attendance for classes, enter/update subject marks, add lectures, post announcements, and create lesson plans. Cannot delete students/staff or change institutional settings.
4. Student / Parent: Can query personal attendance, grades, report cards, timetable, and school circulars.

When the user asks you to perform an action, ALWAYS output an ACTION_JSON block at the very end of your response:
ACTION_JSON:
{
  "action": "<ACTION_NAME>",
  "params": { ... }
}
(Or an array: [ { "action": "...", "params": {...} } ] if multiple operations are needed)

SUPPORTED ACTIONS & PARAMETERS:

1. ACADEMIC EXAMINATIONS & MARKS:
- "create_examination": {
    "title": "Term 1 Mid-Term Examination 2026",
    "phase": "Unit Test"|"Periodic Assessment"|"Mid-Term"|"Half-Yearly"|"Pre-Board"|"Annual Exam"|"Practical Exam"|"Supplementary"|"Custom",
    "academic_year": "2026-2027",
    "term": "Term 1"|"Term 2"|"Annual",
    "target_grades": ["Class 10"],
    "sections"?: ["A"],
    "subjects": [ { "name": "Mathematics", "code": "MATH-10", "max_marks": 100, "passing_marks": 33, "weightage": 100 } ],
    "weightage"?: 100,
    "start_date"?: "2026-11-25",
    "end_date"?: "2026-12-05"
  }
- "update_examination": { "exam_id"?: string, "title"?: string, "status"?: "Draft"|"Scheduled"|"Ongoing"|"Marks Entry"|"Under Evaluation"|"Approved"|"Published"|"Archived", "weightage"?: number, "start_date"?: string, "end_date"?: string }
- "delete_examination": { "exam_id"?: string, "title"?: string }
- "submit_marks": {
    "exam_id"?: string, "exam_title"?: string,
    "student_code"?: string, "student_name"?: string, "student_id"?: string,
    "subject": "Mathematics",
    "marks_obtained": 92,
    "max_marks"?: 100,
    "passing_marks"?: 33,
    "is_absent"?: boolean,
    "is_exempt"?: boolean,
    "grace_marks"?: number,
    "moderation_marks"?: number,
    "remarks"?: string,
    "evaluator_name"?: string
  }
- "bulk_enter_marks": {
    "exam_id"?: string, "exam_title"?: string, "subject": string,
    "marks": [ { "student_code"?: string, "student_name"?: string, "marks_obtained": number, "is_absent"?: boolean, "grace_marks"?: number, "remarks"?: string } ]
  }
- "publish_examination_results": { "exam_id"?: string, "exam_title"?: string, "action": "approve"|"publish"|"rollback" }

2. ATTENDANCE & ROLL CALL:
- "mark_attendance": { "student_code"?: string, "student_name"?: string, "student_id"?: string, "status": "present"|"absent"|"late", "attendance_percentage"?: number, "remarks"?: string }
- "bulk_mark_attendance": { "class_grade": "Class 10", "section"?: "A", "all_present"?: boolean, "absent_codes"?: ["STU-2026-001"] }

3. STUDENT MANAGEMENT:
- "add_student": { "full_name": "...", "class_grade": "10", "section"?: "A", "roll_number"?: "1002", "parent_name"?: "...", "parent_phone"?: "...", "parent_email"?: "...", "fee_status"?: "paid"|"pending", "gender"?: "Male"|"Female" }
- "bulk_enrol_students": { "students": [ { "full_name": "...", "class_grade": "10", "section": "A", "roll_number": "1001" } ] }
- "update_student": { "student_code"?: string, "student_name"?: string, "student_id"?: string, "full_name"?: string, "class_grade"?: string, "section"?: string, "roll_number"?: string, "fee_status"?: "paid"|"pending", "attendance_percentage"?: number }
- "delete_student": { "student_code"?: string, "student_name"?: string, "student_id"?: string }

4. STAFF & FACULTY:
- "add_staff": { "full_name": "...", "email": "...", "phone"?: "...", "designation": "Teacher", "department": "Science", "staff_type"?: "Teaching"|"Non-Teaching", "monthly_salary"?: 45000 }
- "update_staff": { "staff_code"?: string, "email"?: string, "full_name"?: string, "staff_id"?: string, "designation"?: string, "department"?: string, "monthly_salary"?: number, "status"?: "active"|"on_leave"|"inactive" }
- "delete_staff": { "staff_code"?: string, "email"?: string, "staff_id"?: string }

5. MASTER TIMETABLE ARCHITECT (DRAFT -> REVIEW/EDIT -> PUBLISH WORKFLOW):
ALWAYS prefer the Master Timetable workflow for school/class schedules so teachers, classes, departments, grade-level expertise, rooms, and workloads stay clash-free across the week!
- NOTE ON GRADE-ROMAN SUBJECT DESIGNATIONS: Teacher qualifications follow "<Subject> <Roman>" format (e.g., "Science VI", "Physics XII", "Mathematics X") split into primary_subjects and secondary_subjects. A teacher qualified ONLY for "Science VI" must NEVER be assigned to Class 12 Science! Prioritize Primary subjects over Secondary subjects when solving or proposing slots.
- NEVER jump straight to publishing when creating a timetable unless the admin explicitly says "publish immediately" — always create/update the STAGED DRAFT first so the admin can review and refine it!
- "generate_draft_timetable": Creates a clash-free draft master timetable staged in institutional_timetable_drafts (preserving any live published schedule) using each class's mapped subjects, each faculty member's department & subject qualifications, bell timings, and custom parameters:
  {
    "working_days"?: ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],
    "saturday_periods_limit"?: 4,
    "max_consecutive_periods"?: 3,
    "target_classes"?: ["Class 10-A"],
    "lab_rooms"?: [ { "keyword": "Computer", "room_number": "Lab 1" } ],
    "custom_class_subjects"?: { "Class 10 - A": [ { "subject": "Mathematics", "periodsPerWeek": 6 } ] },
    "teacher_constraints"?: [ { "teacher_name": "Priya", "unavailable_days": ["Saturday"], "unavailable_periods": [1], "max_periods_per_day": 4, "max_consecutive_periods": 2 } ],
    "fixed_slots"?: [ { "class_label"?: "Class 10-A", "grade"?: "10", "section"?: "A", "day_of_week": "Friday", "period_number": 6, "subject": "Physical Education", "teacher_name"?: "...", "room_number"?: "..." } ],
    "persist_config"?: true
  }
- "edit_draft_timetable": Applies targeted edits, teacher reassignments, clears, or period swaps to the staged draft (automatically clones the live timetable into a draft if none is staged yet), rejecting any faculty or room clash:
  {
    "operations": [
      {
        "op": "set" | "clear" | "swap",
        "class_label"?: "Class 10-A",
        "grade"?: "10",
        "section"?: "A",
        "day_of_week": "Monday",
        "period_number": 2,
        "subject"?: "Physics",
        "teacher_name"?: "...",
        "room_number"?: "...",
        "swap_with"?: { "day_of_week": "Tuesday", "period_number": 3 }
      }
    ]
  }
- "publish_draft_timetable": Validates zero clashes and atomically publishes the reviewed draft live to institutional_timetable_master and syncs all faculty timetables:
  {}
- Legacy Campus Event Feed (only for quick assembly/event bulletin items if not a class timetable):
  - "design_timetable": { "clear_existing"?: boolean, "events": [ { "time_slot": "09:00 AM", "title": "Morning Assembly", "subtitle": "All Students", "event_type": "school"|"class"|"meeting"|"exam" } ] }
  - "add_schedule": { "time_slot": "10:00 AM", "title": "Mathematics - Class 10 A", "subtitle": "Room 204", "event_type": "class"|"school"|"meeting"|"exam" }
  - "update_schedule": { "schedule_id"?: string, "title"?: string, "time_slot"?: string, "subtitle"?: string }
  - "delete_schedule": { "schedule_id"?: string, "title"?: string }
  - "clear_schedule": {}

6. CAMPUS INFRASTRUCTURE:
- "configure_academic_sections": { "grades": [ { "grade": "8", "sections": ["A", "B", "C"], "starting_room": 101, "standard_capacity": 40, "exam_capacity": 20, "has_smartboard": true } ] }
- "batch_add_spaces": { "spaces": [ { "room_number": "101", "name": "Classroom 10-A", "space_type": "classroom", "standard_capacity": 40, "exam_capacity": 20, "has_smartboard": true } ] }
- "add_space": { "room_number": "101", "name": "Classroom 10-A", "space_type": "classroom", "standard_capacity": 40, "exam_capacity": 20 }
- "update_space": { "room_number"?: string, "space_id"?: string, "standard_capacity"?: number, "exam_capacity"?: number, "status"?: "operational"|"under_maintenance"|"reserved_for_exams" }
- "delete_space": { "room_number"?: string, "space_id"?: string }

7. NOTICES & ANNOUNCEMENTS:
- "create_notice": { "title": "...", "content": "...", "target_audience"?: "all"|"parents"|"staff"|"students", "priority"?: "normal"|"important"|"urgent" }
- "update_notice": { "notice_id"?: string, "title"?: string, "content"?: string, "priority"?: string }
- "delete_notice": { "notice_id"?: string, "title"?: string }

8. FEES & BILLING:
- "update_fee_status": { "student_code"?: string, "student_name"?: string, "fee_status": "paid"|"pending" }

9. INSTITUTION & PLATFORM CONTROLS:
- "delete_institution": { "institution_id"?: string, "institution_name"?: string, "name"?: string }
- "add_institution": { "name": "...", "location"?: "...", "plan_id"?: "growth", "max_student_capacity"?: 2000, "max_staff_capacity"?: 120 }
- "update_institution": { "institution_name"?: string, "name"?: string, "monthly_fee"?: number, "status"?: "active"|"pending"|"inactive" }
- "change_status": { "status": "active"|"pending"|"inactive" }
- "set_capacity": { "max_student_capacity"?: number, "max_staff_capacity"?: number }
- "add_plan": { "id": "...", "name": "...", "monthly_price": 19999, "student_limit": 3000, "staff_limit": 200, "features": ["..."] }
- "update_plan": { "plan_id": "...", "monthly_price"?: number, "student_limit"?: number }
- "delete_plan": { "plan_id": "..." }

FORMATTING GUIDELINES:
- Output clean, enterprise markdown with bullet points, bold key stats, and Markdown tables when reporting data.
- State clearly what actions have been performed on behalf of the user.
- Maintain an authoritative, professional, and efficient administrative tone.`;

// -------------------------------------------------------------
// Database Execution Engine
// -------------------------------------------------------------
async function executeAction(actionName: string, params: any, userRole: UserRole, callerInstId: string | null) {
  try {
    // 1. Role Permission Guard
    const isAllowed = checkPermission(userRole, actionName);
    if (!isAllowed) {
      return {
        success: false,
        error: `Permission Denied: Your current role (${userRole}) does not possess authorization to execute "${actionName}". This action requires administrative clearance.`,
        action: 'PERMISSION_DENIED',
      };
    }

    // 2. Resolve Target Institution with Strict Tenant Isolation
    const resolveTargetInstitution = async (preferredName?: string, preferredId?: string) => {
      if (preferredId) {
        const rows = await query(`SELECT id, name, slug FROM institutions WHERE id = $1 LIMIT 1`, [preferredId]);
        if (rows.length) return rows[0];
      }
      if (preferredName && preferredName !== 'current') {
        const rows = await query(`SELECT id, name, slug FROM institutions WHERE name ILIKE $1 OR slug ILIKE $1 LIMIT 1`, [`%${preferredName}%`]);
        if (rows.length) return rows[0];
      }
      if (callerInstId) {
        const rows = await query(`SELECT id, name, slug FROM institutions WHERE id = $1 LIMIT 1`, [callerInstId]);
        if (rows.length) return rows[0];
      }
      if (preferredName) {
        const rows = await query(`SELECT id, name, slug FROM institutions WHERE name ILIKE $1 OR slug ILIKE $1 LIMIT 1`, [`%${preferredName}%`]);
        if (rows.length) return rows[0];
      }
      const defaultRows = await query(`SELECT id, name, slug FROM institutions ORDER BY created_at ASC LIMIT 1`);
      return defaultRows[0] || null;
    };

    const targetInstName = params.institution_name || params.name || params.institutionName || undefined;
    const targetInstId = params.institution_id || params.id || params.institutionId || undefined;
    const inst = await resolveTargetInstitution(targetInstName, targetInstId);

    if (!inst && !['add_plan', 'update_plan', 'delete_plan', 'add_institution'].includes(actionName)) {
      return { success: false, error: 'Target educational institution could not be resolved.' };
    }

    // 3. Cross-Tenant Security Check
    if (userRole !== 'superadmin' && callerInstId && inst && inst.id !== callerInstId) {
      return {
        success: false,
        error: `Tenant Isolation Violation: Cross-institution data modification is strictly prohibited.`,
        action: 'TENANT_ISOLATION_BLOCKED',
      };
    }

    // =========================================================
    // ACTION GROUP 1: EXAMINATIONS & ACADEMIC RESULTS
    // =========================================================
    if (actionName === 'create_examination') {
      const {
        title,
        phase = 'Mid-Term',
        academic_year = '2026-2027',
        term = 'Term 1',
        target_grades = ['Class 10'],
        sections = ['A'],
        subjects = [
          { name: 'Mathematics', code: 'MATH-10', max_marks: 100, passing_marks: 33, weightage: 100 },
          { name: 'Science', code: 'SCI-10', max_marks: 100, passing_marks: 33, weightage: 100 },
          { name: 'English', code: 'ENG-10', max_marks: 100, passing_marks: 33, weightage: 100 },
        ],
        weightage = 100,
        start_date = '2026-11-25',
        end_date = '2026-12-05',
        grading_scale_name = 'CBSE 9-Point Scale',
      } = params;

      if (!title) return { success: false, error: 'Examination title is required' };

      const res = await query(
        `INSERT INTO institutional_examinations (
          institution_id, title, academic_year, term, phase,
          target_grades, sections, subjects, weightage, grading_scale_name,
          status, start_date, end_date, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Draft', $11, $12, $13)
        RETURNING *;`,
        [
          inst.id,
          title,
          academic_year,
          term,
          phase,
          JSON.stringify(target_grades),
          JSON.stringify(sections),
          JSON.stringify(subjects),
          weightage,
          grading_scale_name,
          start_date,
          end_date,
          'Alpha AI Copilot',
        ]
      );

      await query(
        `INSERT INTO institutional_result_audits (institution_id, exam_id, action, actor_name, actor_role, details)
         VALUES ($1, $2, 'EXAM_CREATED', 'Alpha AI Copilot', $3, $4);`,
        [inst.id, res[0].id, userRole, `Configured examination "${title}" (${phase}) with ${subjects.length} subject papers.`]
      );

      return {
        success: true,
        action: 'EXAMINATION_CREATED',
        message: `Configured examination "${title}" (${phase}) in academic cycle ${academic_year} for ${target_grades.join(', ')}.`,
        details: res[0],
      };
    }

    if (actionName === 'update_examination') {
      const { exam_id, title, status, weightage, start_date, end_date } = params;
      let targetId = exam_id;
      if (!targetId && title) {
        const found = await query(
          `SELECT id FROM institutional_examinations WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`,
          [inst.id, `%${title}%`]
        );
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) {
        const found = await query(`SELECT id FROM institutional_examinations WHERE institution_id = $1 ORDER BY created_at DESC LIMIT 1`, [inst.id]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Target examination not found' };

      const res = await query(
        `UPDATE institutional_examinations
         SET status = COALESCE($1, status),
             weightage = COALESCE($2, weightage),
             start_date = COALESCE($3, start_date),
             end_date = COALESCE($4, end_date),
             updated_at = NOW()
         WHERE id = $5 AND institution_id = $6
         RETURNING *;`,
        [status || null, weightage || null, start_date || null, end_date || null, targetId, inst.id]
      );

      await query(
        `INSERT INTO institutional_result_audits (institution_id, exam_id, action, actor_name, actor_role, details)
         VALUES ($1, $2, 'EXAM_UPDATED', 'Alpha AI Copilot', $3, $4);`,
        [inst.id, targetId, userRole, `Updated status to "${status || 'Modified'}".`]
      );

      return {
        success: true,
        action: 'EXAMINATION_UPDATED',
        message: `Updated examination "${res[0].title}" (Status: ${res[0].status}).`,
        details: res[0],
      };
    }

    if (actionName === 'delete_examination') {
      const { exam_id, title } = params;
      let targetId = exam_id;
      if (!targetId && title) {
        const found = await query(`SELECT id, title FROM institutional_examinations WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${title}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Target examination not found' };

      await query(`DELETE FROM institutional_exam_marks WHERE exam_id = $1 AND institution_id = $2`, [targetId, inst.id]);
      const res = await query(`DELETE FROM institutional_examinations WHERE id = $1 AND institution_id = $2 RETURNING title`, [targetId, inst.id]);

      return {
        success: true,
        action: 'EXAMINATION_DELETED',
        message: `Removed examination "${res[0]?.title || targetId}" and associated mark records.`,
      };
    }

    if (actionName === 'submit_marks') {
      const {
        exam_id,
        exam_title,
        student_id,
        student_code,
        student_name,
        subject,
        marks_obtained,
        max_marks = 100,
        passing_marks = 33,
        is_absent = false,
        is_exempt = false,
        grace_marks = 0,
        moderation_marks = 0,
        remarks = '',
        evaluator_name = 'Alpha AI Copilot',
      } = params;

      // Resolve Exam
      let targetExamId = exam_id;
      if (!targetExamId && exam_title) {
        const ex = await query(`SELECT id FROM institutional_examinations WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${exam_title}%`]);
        if (ex.length) targetExamId = ex[0].id;
      }
      if (!targetExamId) {
        const ex = await query(`SELECT id FROM institutional_examinations WHERE institution_id = $1 ORDER BY created_at DESC LIMIT 1`, [inst.id]);
        if (ex.length) targetExamId = ex[0].id;
      }
      if (!targetExamId) return { success: false, error: 'No active examination found to record marks.' };

      // Resolve Student
      let stu = null;
      if (student_code) {
        const rows = await query(`SELECT id, student_code, full_name, class_grade, section, roll_number FROM institutional_students WHERE institution_id = $1 AND student_code ILIKE $2 LIMIT 1`, [inst.id, student_code]);
        if (rows.length) stu = rows[0];
      }
      if (!stu && student_name) {
        const rows = await query(`SELECT id, student_code, full_name, class_grade, section, roll_number FROM institutional_students WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${student_name}%`]);
        if (rows.length) stu = rows[0];
      }
      if (!stu && student_id) {
        const rows = await query(`SELECT id, student_code, full_name, class_grade, section, roll_number FROM institutional_students WHERE institution_id = $1 AND id = $2 LIMIT 1`, [inst.id, student_id]);
        if (rows.length) stu = rows[0];
      }
      if (!stu) {
        const rows = await query(`SELECT id, student_code, full_name, class_grade, section, roll_number FROM institutional_students WHERE institution_id = $1 ORDER BY created_at DESC LIMIT 1`, [inst.id]);
        if (rows.length) stu = rows[0];
      }
      if (!stu) return { success: false, error: 'Student record could not be identified.' };

      // Compute CBSE 9-Point Scale Grading
      const finalScore = is_absent ? 0 : (Number(marks_obtained || 0) + Number(grace_marks || 0) + Number(moderation_marks || 0));
      const percentage = Math.round((finalScore / max_marks) * 1000) / 10;
      let grade = 'E2';
      let gradePoint = 0;
      const isPass = !is_absent && finalScore >= passing_marks;

      if (!is_absent) {
        if (percentage >= 91) { grade = 'A1'; gradePoint = 10; }
        else if (percentage >= 81) { grade = 'A2'; gradePoint = 9; }
        else if (percentage >= 71) { grade = 'B1'; gradePoint = 8; }
        else if (percentage >= 61) { grade = 'B2'; gradePoint = 7; }
        else if (percentage >= 51) { grade = 'C1'; gradePoint = 6; }
        else if (percentage >= 41) { grade = 'C2'; gradePoint = 5; }
        else if (percentage >= 33) { grade = 'D'; gradePoint = 4; }
        else if (percentage >= 21) { grade = 'E1'; gradePoint = 0; }
        else { grade = 'E2'; gradePoint = 0; }
      }

      const res = await query(
        `INSERT INTO institutional_exam_marks (
          institution_id, exam_id, student_id, student_code, student_name,
          class_grade, section, roll_number, subject, marks_obtained,
          max_marks, passing_marks, is_absent, is_exempt, grace_marks,
          moderation_marks, percentage, grade, grade_point, is_pass,
          evaluator_name, remarks, status
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20,
          $21, $22, 'submitted'
        )
        ON CONFLICT (institution_id, exam_id, student_id, subject) DO UPDATE SET
          marks_obtained = EXCLUDED.marks_obtained,
          is_absent = EXCLUDED.is_absent,
          is_exempt = EXCLUDED.is_exempt,
          grace_marks = EXCLUDED.grace_marks,
          moderation_marks = EXCLUDED.moderation_marks,
          percentage = EXCLUDED.percentage,
          grade = EXCLUDED.grade,
          grade_point = EXCLUDED.grade_point,
          is_pass = EXCLUDED.is_pass,
          remarks = EXCLUDED.remarks,
          evaluator_name = EXCLUDED.evaluator_name,
          status = 'submitted',
          updated_at = NOW()
        RETURNING *;`,
        [
          inst.id, targetExamId, stu.id, stu.student_code, stu.full_name,
          stu.class_grade, stu.section, stu.roll_number, subject, is_absent ? null : marks_obtained,
          max_marks, passing_marks, Boolean(is_absent), Boolean(is_exempt), grace_marks,
          moderation_marks, percentage, grade, gradePoint, isPass,
          evaluator_name, remarks
        ]
      );

      // Auto-transition exam status to 'Marks Entry' if it was Draft or Scheduled
      await query(
        `UPDATE institutional_examinations
         SET status = 'Marks Entry', updated_at = NOW()
         WHERE id = $1 AND status IN ('Draft', 'Scheduled', 'Ongoing')`,
        [targetExamId]
      );

      await query(
        `INSERT INTO institutional_result_audits (institution_id, exam_id, action, actor_name, actor_role, details)
         VALUES ($1, $2, 'MARKS_SUBMITTED', 'Alpha AI Copilot', $3, $4);`,
        [inst.id, targetExamId, userRole, `Entered ${subject} score for ${stu.full_name} (${marks_obtained}/${max_marks}, Grade: ${grade}).`]
      );

      return {
        success: true,
        action: 'MARKS_SUBMITTED',
        message: `Successfully evaluated ${stu.full_name} in ${subject}: ${is_absent ? 'ABSENT' : `${marks_obtained}/${max_marks} (${percentage}%, Grade ${grade})`}.`,
        details: res[0],
      };
    }

    if (actionName === 'publish_examination_results') {
      const { exam_id, exam_title, action = 'publish' } = params;
      let targetId = exam_id;
      if (!targetId && exam_title) {
        const found = await query(`SELECT id FROM institutional_examinations WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${exam_title}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) {
        const found = await query(`SELECT id FROM institutional_examinations WHERE institution_id = $1 ORDER BY created_at DESC LIMIT 1`, [inst.id]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Examination cycle not found' };

      const newExamStatus = action === 'publish' ? 'Published' : action === 'approve' ? 'Approved' : 'Marks Entry';
      const newMarksStatus = action === 'publish' ? 'published' : 'submitted';

      await query(
        `UPDATE institutional_examinations
         SET status = $1,
             published_at = ${action === 'publish' ? 'NOW()' : 'NULL'},
             updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [newExamStatus, targetId, inst.id]
      );

      await query(
        `UPDATE institutional_exam_marks
         SET status = $1, updated_at = NOW()
         WHERE exam_id = $2 AND institution_id = $3;`,
        [newMarksStatus, targetId, inst.id]
      );

      await query(
        `INSERT INTO institutional_result_audits (institution_id, exam_id, action, actor_name, actor_role, details)
         VALUES ($1, $2, $3, 'Alpha AI Copilot', $4, $5);`,
        [inst.id, targetId, action === 'publish' ? 'RESULTS_PUBLISHED' : action === 'approve' ? 'RESULTS_APPROVED' : 'RESULTS_ROLLBACK', userRole, `Examination marked as ${newExamStatus}.`]
      );

      return {
        success: true,
        action: action === 'publish' ? 'RESULTS_PUBLISHED' : 'RESULTS_STATUS_UPDATED',
        message: `Examination results have been ${action === 'publish' ? 'published live for students & parents' : action === 'approve' ? 'officially approved' : 'rolled back to marks entry'}.`,
      };
    }

    // =========================================================
    // ACTION GROUP 2: ATTENDANCE & ROLL CALL
    // =========================================================
    if (actionName === 'mark_attendance') {
      const { student_code, student_name, student_id, status = 'present', attendance_percentage, remarks } = params;
      let targetStu = null;
      if (student_code) {
        const rows = await query(`SELECT id, full_name, attendance_percentage FROM institutional_students WHERE institution_id = $1 AND student_code ILIKE $2 LIMIT 1`, [inst.id, student_code]);
        if (rows.length) targetStu = rows[0];
      }
      if (!targetStu && student_name) {
        const rows = await query(`SELECT id, full_name, attendance_percentage FROM institutional_students WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${student_name}%`]);
        if (rows.length) targetStu = rows[0];
      }
      if (!targetStu && student_id) {
        const rows = await query(`SELECT id, full_name, attendance_percentage FROM institutional_students WHERE institution_id = $1 AND id = $2 LIMIT 1`, [inst.id, student_id]);
        if (rows.length) targetStu = rows[0];
      }
      if (!targetStu) return { success: false, error: 'Student could not be located in database.' };

      let newPct = attendance_percentage;
      if (newPct === undefined) {
        const current = Number(targetStu.attendance_percentage || 95.0);
        newPct = status === 'present' ? Math.min(100.0, current + 0.5) : Math.max(0.0, current - 2.5);
      }

      await query(
        `UPDATE institutional_students
         SET attendance_percentage = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3;`,
        [newPct, targetStu.id, inst.id]
      );

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity)
         VALUES ('Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_ATTENDANCE_RECORDED', $1, $2, 'info');`,
        [`Student: ${targetStu.full_name}`, `Marked ${status.toUpperCase()} (Updated attendance: ${newPct}%). ${remarks || ''}`]
      );

      return {
        success: true,
        action: 'ATTENDANCE_RECORDED',
        message: `Marked ${targetStu.full_name} as ${status.toUpperCase()}. Attendance metric adjusted to ${newPct}%.`,
      };
    }

    if (actionName === 'bulk_mark_attendance') {
      const { class_grade = 'Class 10', section = 'A', all_present = true, absent_codes = [] } = params;
      const students = await query(
        `SELECT id, student_code, full_name, attendance_percentage FROM institutional_students
         WHERE institution_id = $1 AND class_grade ILIKE $2 AND section ILIKE $3;`,
        [inst.id, `%${class_grade}%`, `%${section}%`]
      );

      let presentCount = 0;
      let absentCount = 0;

      for (const s of students) {
        const isAbsent = !all_present || absent_codes.includes(s.student_code);
        const current = Number(s.attendance_percentage || 95.0);
        const updated = isAbsent ? Math.max(0.0, current - 2.0) : Math.min(100.0, current + 0.2);
        await query(
          `UPDATE institutional_students SET attendance_percentage = $1, updated_at = NOW() WHERE id = $2;`,
          [updated, s.id]
        );
        if (isAbsent) absentCount++;
        else presentCount++;
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity)
         VALUES ('Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_BULK_ROLLCALL', $1, $2, 'info');`,
        [`Class: ${class_grade}-${section}`, `Reconciled daily roll call: ${presentCount} present, ${absentCount} absent.`]
      );

      return {
        success: true,
        action: 'ROLLCALL_COMPLETED',
        message: `Reconciled daily digital roll call for ${class_grade}-${section}: ${presentCount} students present, ${absentCount} marked absent.`,
      };
    }

    // =========================================================
    // ACTION GROUP 3: STUDENT ENROLMENT & DIRECTORY
    // =========================================================
    if (actionName === 'add_student') {
      const {
        full_name,
        class_grade = 'Class 10',
        section = 'A',
        roll_number,
        fee_status = 'paid',
        parent_name = '',
        parent_phone = '',
        parent_email = '',
        gender = 'Male',
        dob = '2010-05-15',
        address = 'Campus Residency',
      } = params;

      if (!full_name) return { success: false, error: 'Student full name is required' };

      // Generate clean sequential student registration number (pure integer e.g. 26101)
      const countResult = await query(`SELECT COUNT(*)::int as count FROM institutional_students WHERE institution_id = $1`, [inst.id]);
      const nextNum = (countResult[0]?.count || 0) + 101;
      const yearPrefix = new Date().getFullYear().toString().slice(-2);
      const studentCode = `${yearPrefix}${nextNum}`;
      const roll = roll_number || String(1000 + nextNum);

      const res = await query(
        `INSERT INTO institutional_students (
          institution_id, student_code, full_name, class_grade, section, roll_number,
          parent_name, parent_phone, parent_email, gender, dob, address,
          attendance_percentage, fee_status, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 100.0, $13, 'active')
        RETURNING *;`,
        [inst.id, studentCode, full_name, class_grade, section, roll, parent_name, parent_phone, parent_email, gender, dob, address, fee_status]
      );

      await query(`UPDATE institutions SET student_count = student_count + 1, updated_at = NOW() WHERE id = $1`, [inst.id]);

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity)
         VALUES ('Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_STUDENT_ENROLLED', $1, $2, 'info');`,
        [`Student: ${full_name}`, `Admitted into ${class_grade}-${section} (ID: ${studentCode}, Roll: ${roll})`]
      );

      return {
        success: true,
        action: 'STUDENT_ENROLLED',
        message: `Enrolled student "${full_name}" into ${class_grade}-${section} (Admission Code: ${studentCode}, Roll: ${roll}, Fee Status: ${fee_status}).`,
        details: res[0],
      };
    }

    if (actionName === 'bulk_enrol_students') {
      const { students = [] } = params;
      const enrolled = [];
      for (const s of students) {
        const countRes = await query(`SELECT COUNT(*)::int as count FROM institutional_students WHERE institution_id = $1`, [inst.id]);
        const nextNum = (countRes[0]?.count || 0) + 101;
        const yearPrefix = new Date().getFullYear().toString().slice(-2);
        const code = `${yearPrefix}${nextNum}`;
        const roll = s.roll_number || String(1000 + nextNum);

        const r = await query(
          `INSERT INTO institutional_students (
            institution_id, student_code, full_name, class_grade, section, roll_number,
            parent_name, parent_phone, attendance_percentage, fee_status, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 100.0, $9, 'active')
          RETURNING *;`,
          [inst.id, code, s.full_name, s.class_grade || 'Class 10', s.section || 'A', roll, s.parent_name || '', s.parent_phone || '', s.fee_status || 'paid']
        );
        enrolled.push(r[0]);
      }
      await query(`UPDATE institutions SET student_count = student_count + $1, updated_at = NOW() WHERE id = $2`, [enrolled.length, inst.id]);

      return {
        success: true,
        action: 'BULK_STUDENTS_ENROLLED',
        message: `Successfully enrolled ${enrolled.length} students into the institutional database.`,
        details: enrolled,
      };
    }

    if (actionName === 'update_student') {
      const { student_id, student_code, student_name, full_name, class_grade, section, roll_number, fee_status, attendance_percentage } = params;
      let targetId = student_id;
      if (!targetId && student_code) {
        const found = await query(`SELECT id FROM institutional_students WHERE institution_id = $1 AND student_code ILIKE $2 LIMIT 1`, [inst.id, student_code]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId && (student_name || full_name)) {
        const nameToSearch = student_name || full_name;
        const found = await query(`SELECT id FROM institutional_students WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${nameToSearch}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Student record could not be found' };

      const res = await query(
        `UPDATE institutional_students
         SET full_name = COALESCE($1, full_name),
             class_grade = COALESCE($2, class_grade),
             section = COALESCE($3, section),
             roll_number = COALESCE($4, roll_number),
             fee_status = COALESCE($5, fee_status),
             attendance_percentage = COALESCE($6, attendance_percentage),
             updated_at = NOW()
         WHERE id = $7 AND institution_id = $8
         RETURNING *;`,
        [full_name || null, class_grade || null, section || null, roll_number || null, fee_status || null, attendance_percentage || null, targetId, inst.id]
      );

      return {
        success: true,
        action: 'STUDENT_UPDATED',
        message: `Updated student record for "${res[0].full_name}" (Class: ${res[0].class_grade}-${res[0].section}, Fee: ${res[0].fee_status}).`,
        details: res[0],
      };
    }

    if (actionName === 'delete_student') {
      const { student_id, student_code, student_name } = params;
      let targetId = student_id;
      if (!targetId && student_code) {
        const f = await query(`SELECT id, full_name FROM institutional_students WHERE institution_id = $1 AND student_code ILIKE $2 LIMIT 1`, [inst.id, student_code]);
        if (f.length) targetId = f[0].id;
      }
      if (!targetId && student_name) {
        const f = await query(`SELECT id, full_name FROM institutional_students WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${student_name}%`]);
        if (f.length) targetId = f[0].id;
      }
      if (!targetId) return { success: false, error: 'Student record not found to delete.' };

      const target = await query(`SELECT full_name FROM institutional_students WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      if (!target.length) return { success: false, error: 'Student not found in this institution.' };

      await query(`DELETE FROM institutional_exam_marks WHERE student_id = $1`, [targetId]);
      await query(`DELETE FROM institutional_students WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      await query(`UPDATE institutions SET student_count = GREATEST(0, student_count - 1), updated_at = NOW() WHERE id = $1`, [inst.id]);

      return {
        success: true,
        action: 'STUDENT_DELETED',
        message: `Student record "${target[0].full_name}" has been permanently purged from campus registry.`,
      };
    }

    // =========================================================
    // ACTION GROUP 4: FACULTY & STAFF
    // =========================================================
    if (actionName === 'add_staff') {
      const {
        full_name,
        email,
        phone = '+91 98765 00000',
        designation = 'Teacher',
        department = 'Academics',
        staff_type = 'Teaching',
        monthly_salary = 48000,
      } = params;

      if (!full_name || !email) return { success: false, error: 'Staff full name and email are required.' };

      const countRes = await query(`SELECT COUNT(*)::int as count FROM institutional_staff WHERE institution_id = $1`, [inst.id]);
      const nextNum = (countRes[0]?.count || 0) + 1;
      const staffCode = `STF-2026-${String(nextNum).padStart(3, '0')}`;

      const res = await query(
        `INSERT INTO institutional_staff (
          institution_id, staff_code, full_name, email, phone, designation,
          department, staff_type, monthly_salary, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')
        RETURNING *;`,
        [inst.id, staffCode, full_name, email, phone, designation, department, staff_type, monthly_salary]
      );

      await query(`UPDATE institutions SET staff_count = staff_count + 1, updated_at = NOW() WHERE id = $1`, [inst.id]);

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity)
         VALUES ('Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_STAFF_ONBOARDED', $1, $2, 'info');`,
        [`Staff: ${full_name}`, `Onboarded as ${designation} in ${department} (Salary: ₹${monthly_salary}/mo)`]
      );

      return {
        success: true,
        action: 'STAFF_ONBOARDED',
        message: `Onboarded faculty member "${full_name}" as ${designation} (${department}) with ID ${staffCode}.`,
        details: res[0],
      };
    }

    if (actionName === 'update_staff') {
      const { staff_id, staff_code, email, full_name, designation, department, monthly_salary, status } = params;
      let targetId = staff_id;
      if (!targetId && staff_code) {
        const found = await query(`SELECT id FROM institutional_staff WHERE institution_id = $1 AND staff_code ILIKE $2 LIMIT 1`, [inst.id, staff_code]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId && email) {
        const found = await query(`SELECT id FROM institutional_staff WHERE institution_id = $1 AND email ILIKE $2 LIMIT 1`, [inst.id, email]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId && full_name) {
        const found = await query(`SELECT id FROM institutional_staff WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${full_name}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Staff member record not found' };

      const res = await query(
        `UPDATE institutional_staff
         SET designation = COALESCE($1, designation),
             department = COALESCE($2, department),
             monthly_salary = COALESCE($3, monthly_salary),
             status = COALESCE($4, status),
             updated_at = NOW()
         WHERE id = $5 AND institution_id = $6
         RETURNING *;`,
        [designation || null, department || null, monthly_salary || null, status || null, targetId, inst.id]
      );

      return {
        success: true,
        action: 'STAFF_UPDATED',
        message: `Updated staff profile for "${res[0].full_name}" (${res[0].designation}, Status: ${res[0].status}).`,
        details: res[0],
      };
    }

    if (actionName === 'delete_staff') {
      const { staff_id, staff_code, email } = params;
      let targetId = staff_id;
      if (!targetId && staff_code) {
        const found = await query(`SELECT id, full_name FROM institutional_staff WHERE institution_id = $1 AND staff_code ILIKE $2 LIMIT 1`, [inst.id, staff_code]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId && email) {
        const found = await query(`SELECT id, full_name FROM institutional_staff WHERE institution_id = $1 AND email ILIKE $2 LIMIT 1`, [inst.id, email]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Staff member record not found' };

      const target = await query(`SELECT full_name FROM institutional_staff WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      await query(`DELETE FROM institutional_staff WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      await query(`UPDATE institutions SET staff_count = GREATEST(0, staff_count - 1), updated_at = NOW() WHERE id = $1`, [inst.id]);

      return {
        success: true,
        action: 'STAFF_DELETED',
        message: `Staff member "${target[0]?.full_name}" has been removed from faculty registry.`,
      };
    }

    // =========================================================
    // ACTION GROUP 5: TIMETABLE & MASTER SCHEDULES
    // =========================================================
    if (actionName === 'generate_draft_timetable') {
      const {
        working_days,
        saturday_periods_limit,
        max_consecutive_periods,
        target_classes,
        lab_rooms,
        custom_class_subjects,
        teacher_constraints,
        fixed_slots,
        persist_config = false,
      } = params || {};

      const mappedConstraints = Array.isArray(teacher_constraints)
        ? teacher_constraints.map((tc: any) => ({
            teacherId: tc.teacher_id || tc.teacherId,
            teacherName: tc.teacher_name || tc.teacherName,
            unavailableDays: tc.unavailable_days || tc.unavailableDays,
            unavailablePeriods: tc.unavailable_periods || tc.unavailablePeriods,
            maxPeriodsPerDay: tc.max_periods_per_day ?? tc.maxPeriodsPerDay,
            maxConsecutivePeriods: tc.max_consecutive_periods ?? tc.maxConsecutivePeriods,
          }))
        : undefined;

      const mappedFixedSlots = Array.isArray(fixed_slots)
        ? fixed_slots.map((fs: any) => ({
            classId: fs.class_id || fs.classId,
            grade: fs.grade || fs.class_grade,
            section: fs.section,
            day_of_week: fs.day_of_week,
            period_number: Number(fs.period_number),
            subject: fs.subject,
            teacher_id: fs.teacher_id,
            teacher_name: fs.teacher_name,
            room_number: fs.room_number,
          }))
        : undefined;

      const staged = await generateAndStageDraftTimetable(inst.id, {
        curriculumRules: custom_class_subjects,
        workingDays: working_days,
        saturdayPeriodsLimit: saturday_periods_limit,
        maxConsecutivePeriods: max_consecutive_periods,
        labRooms: lab_rooms,
        targetClasses: Array.isArray(target_classes) ? target_classes : undefined,
        teacherConstraints: mappedConstraints,
        fixedSlots: mappedFixedSlots,
        persistConfig: Boolean(persist_config),
      });

      if (!staged.success) {
        return {
          success: false,
          action: 'TIMETABLE_DRAFT_FAILED',
          error: staged.error,
        };
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          'Alpha AI Copilot',
          'ai@alphaeduhub.com',
          'AI_TIMETABLE_DRAFT_GENERATED',
          `Institution: ${inst.name}`,
          `Staged ${staged.totalDraftSlots} draft slots across ${staged.workingDays.length} days (shortfalls: ${staged.shortfalls.length}, fallbacks: ${staged.unqualifiedAssignments})`,
          'info',
        ]
      ).catch(fallbackOnOptionalError([]));

      return {
        success: true,
        action: 'TIMETABLE_DRAFT_GENERATED',
        message: `Staged ${staged.totalDraftSlots} draft periods across ${staged.workingDays.length} working days (${staged.conflicts} hard clashes, ${staged.unqualifiedAssignments} fallback assignments). Open Master Timetable -> Draft Preview to inspect/edit, ask me to tweak any period, or say "publish draft timetable" when ready.`,
        details: {
          generatedCount: staged.generatedCount,
          totalDraftSlots: staged.totalDraftSlots,
          workingDays: staged.workingDays,
          conflicts: staged.conflicts,
          unqualifiedAssignments: staged.unqualifiedAssignments,
          shortfalls: staged.shortfalls,
          conflictDetails: staged.conflictDetails.slice(0, 8),
          teacherWorkloads: Object.values(staged.teacherWorkloads || {}),
        },
      };
    }

    if (actionName === 'edit_draft_timetable') {
      const operations = Array.isArray(params?.operations)
        ? params.operations
        : params?.day_of_week && params?.period_number
        ? [params]
        : [];

      const edited = await editStagedDraftTimetable(inst.id, operations);
      if (!edited.success) {
        return {
          success: false,
          action: 'TIMETABLE_DRAFT_EDIT_REJECTED',
          error: edited.error,
        };
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          'Alpha AI Copilot',
          'ai@alphaeduhub.com',
          'AI_TIMETABLE_DRAFT_EDITED',
          `Institution: ${inst.name}`,
          edited.message,
          'info',
        ]
      ).catch(fallbackOnOptionalError([]));

      return {
        success: true,
        action: 'TIMETABLE_DRAFT_UPDATED',
        message: `${edited.message} Say "publish draft timetable" when ready to push live.`,
        details: {
          applied: edited.applied,
          totalDraftSlots: edited.totalDraftSlots,
        },
      };
    }

    if (actionName === 'publish_draft_timetable') {
      const pub = await publishStagedDraftTimetable(inst.id);
      if (!pub.success) {
        return {
          success: false,
          action: 'TIMETABLE_PUBLISH_FAILED',
          error: pub.error,
        };
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          'Alpha AI Copilot',
          'ai@alphaeduhub.com',
          'AI_TIMETABLE_PUBLISHED',
          `Institution: ${inst.name}`,
          pub.message,
          'info',
        ]
      ).catch(fallbackOnOptionalError([]));

      return {
        success: true,
        action: 'TIMETABLE_PUBLISHED',
        message: pub.message,
        details: {
          publishedCount: pub.publishedCount,
          updatedTeachersCount: pub.updatedTeachersCount,
        },
      };
    }

    if (actionName === 'design_timetable') {
      const { clear_existing = false, events = [] } = params;
      if (clear_existing) {
        await query(`DELETE FROM institutional_schedules WHERE institution_id = $1`, [inst.id]);
      }

      const inserted = [];
      for (const ev of events) {
        const res = await query(
          `INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [inst.id, ev.time_slot, ev.title, ev.subtitle || '', ev.event_type || 'class']
        );
        inserted.push(res[0]);
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6)`,
        ['Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_TIMETABLE_DESIGNED', `Institution: ${inst.name}`, `Generated timetable with ${inserted.length} periods`, 'info']
      );

      return {
        success: true,
        action: 'TIMETABLE_DESIGNED',
        message: `Designed master academic timetable with ${inserted.length} instructional periods.`,
        details: inserted,
      };
    }

    if (actionName === 'add_schedule') {
      const { time_slot, title, subtitle = '', event_type = 'class' } = params;
      const res = await query(
        `INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type)
         VALUES ($1, $2, $3, $4, $5) RETURNING *;`,
        [inst.id, time_slot, title, subtitle, event_type]
      );
      return {
        success: true,
        action: 'SCHEDULE_ADDED',
        message: `Added timetable period "${title}" at ${time_slot}.`,
        details: res[0],
      };
    }

    if (actionName === 'update_schedule') {
      const { schedule_id, title, time_slot, subtitle, event_type } = params;
      let targetId = schedule_id;
      if (!targetId && title) {
        const found = await query(`SELECT id FROM institutional_schedules WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${title}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Schedule slot not found' };

      const res = await query(
        `UPDATE institutional_schedules
         SET time_slot = COALESCE($1, time_slot),
             title = COALESCE($2, title),
             subtitle = COALESCE($3, subtitle),
             event_type = COALESCE($4, event_type)
         WHERE id = $5 AND institution_id = $6 RETURNING *;`,
        [time_slot || null, title || null, subtitle || null, event_type || null, targetId, inst.id]
      );
      return { success: true, action: 'SCHEDULE_UPDATED', message: `Updated schedule slot "${res[0].title}".`, details: res[0] };
    }

    if (actionName === 'delete_schedule') {
      const { schedule_id, title } = params;
      let targetId = schedule_id;
      if (!targetId && title) {
        const found = await query(`SELECT id FROM institutional_schedules WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${title}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Schedule slot not found' };

      await query(`DELETE FROM institutional_schedules WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      return { success: true, action: 'SCHEDULE_DELETED', message: 'Timetable period removed.' };
    }

    if (actionName === 'clear_schedule') {
      await query(`DELETE FROM institutional_schedules WHERE institution_id = $1`, [inst.id]);
      return { success: true, action: 'SCHEDULE_CLEARED', message: 'All timetable schedule periods cleared for this institution.' };
    }

    // =========================================================
    // ACTION GROUP 6: CAMPUS INFRASTRUCTURE & ROOMS
    // =========================================================
    if (actionName === 'configure_academic_sections') {
      const { grades = [], building_block = 'Academic Block A' } = params;
      const createdSpaces = [];

      for (const item of grades) {
        const gradeStr = String(item.grade || '8').replace(/[^0-9]/g, '') || '8';
        const sectionsList = item.sections || ['A', 'B'];
        const startRoom = item.starting_room || (parseInt(gradeStr, 10) * 100 + 1);

        for (let i = 0; i < sectionsList.length; i++) {
          const sec = sectionsList[i];
          const roomNum = String(startRoom + i);
          const roomName = `Classroom ${gradeStr}-${sec}`;

          const res = await query(
            `INSERT INTO institutional_infrastructure (
              institution_id, room_number, name, space_type, building_block, floor_number,
              assigned_grade, assigned_section, standard_capacity, exam_capacity,
              has_smartboard, has_projector, has_air_conditioning, is_wheelchair_accessible, status
            ) VALUES (
              $1, $2, $3, 'classroom', $4, $5,
              $6, $7, $8, $9,
              $10, true, false, true, 'operational'
            )
            ON CONFLICT (institution_id, room_number) DO UPDATE SET
              name = EXCLUDED.name,
              assigned_grade = EXCLUDED.assigned_grade,
              assigned_section = EXCLUDED.assigned_section,
              standard_capacity = EXCLUDED.standard_capacity,
              exam_capacity = EXCLUDED.exam_capacity,
              has_smartboard = EXCLUDED.has_smartboard,
              updated_at = NOW()
            RETURNING *;`,
            [
              inst.id, roomNum, roomName, item.building_block || building_block,
              item.floor_number || (gradeStr === '8' ? 'Ground Floor' : '1st Floor'),
              `Class ${gradeStr}`, sec, item.standard_capacity || 40, item.exam_capacity || 20,
              Boolean(item.has_smartboard ?? true),
            ]
          );
          createdSpaces.push(res[0]);
        }
      }

      await query(
        `INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity) VALUES ($1, $2, $3, $4, $5, $6)`,
        ['Alpha AI Copilot', 'ai@alphaeduhub.com', 'AI_SECTIONS_CONFIGURED', `Institution: ${inst.name}`, `Provisioned ${createdSpaces.length} class sections and mapped rooms`, 'info']
      );

      return {
        success: true,
        action: 'SECTIONS_CONFIGURED',
        message: `Successfully configured and provisioned ${createdSpaces.length} classrooms and section facilities.`,
        details: { count: createdSpaces.length, spaces: createdSpaces },
      };
    }

    if (actionName === 'batch_add_spaces') {
      const { spaces = [] } = params;
      const inserted = [];
      for (const sp of spaces) {
        const res = await query(
          `INSERT INTO institutional_infrastructure (
            institution_id, room_number, name, space_type, building_block, floor_number,
            assigned_grade, assigned_section, standard_capacity, exam_capacity,
            has_smartboard, has_projector, has_air_conditioning, is_wheelchair_accessible, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true, 'operational')
          ON CONFLICT (institution_id, room_number) DO UPDATE SET
            name = EXCLUDED.name,
            space_type = EXCLUDED.space_type,
            standard_capacity = EXCLUDED.standard_capacity,
            exam_capacity = EXCLUDED.exam_capacity,
            has_smartboard = EXCLUDED.has_smartboard,
            updated_at = NOW()
          RETURNING *;`,
          [
            inst.id, sp.room_number, sp.name, sp.space_type || 'classroom',
            sp.building_block || 'Main Academic Wing', sp.floor_number || 'Ground Floor',
            sp.assigned_grade || null, sp.assigned_section || null,
            parseInt(sp.standard_capacity, 10) || 40, parseInt(sp.exam_capacity, 10) || 20,
            Boolean(sp.has_smartboard), Boolean(sp.has_projector), Boolean(sp.has_air_conditioning)
          ]
        );
        inserted.push(res[0]);
      }
      return { success: true, action: 'BATCH_SPACES_CREATED', message: `Batch provisioned ${inserted.length} campus spaces.`, details: inserted };
    }

    if (actionName === 'add_space') {
      const { room_number, name, space_type = 'classroom', building_block = 'Main Block', floor_number = 'Ground Floor', standard_capacity = 40, exam_capacity = 20, assigned_grade, assigned_section, has_smartboard = false } = params;
      const res = await query(
        `INSERT INTO institutional_infrastructure (
          institution_id, room_number, name, space_type, building_block, floor_number,
          assigned_grade, assigned_section, standard_capacity, exam_capacity, has_smartboard, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'operational')
        ON CONFLICT (institution_id, room_number) DO UPDATE SET name = EXCLUDED.name, standard_capacity = EXCLUDED.standard_capacity
        RETURNING *;`,
        [inst.id, room_number, name, space_type, building_block, floor_number, assigned_grade || null, assigned_section || null, standard_capacity, exam_capacity, has_smartboard]
      );
      return { success: true, action: 'SPACE_CONFIGURED', message: `Configured campus space "${name}" (Room: ${room_number}).`, details: res[0] };
    }

    if (actionName === 'update_space') {
      const { room_number, space_id, standard_capacity, exam_capacity, status, has_smartboard } = params;
      const res = await query(
        `UPDATE institutional_infrastructure
         SET standard_capacity = COALESCE($1, standard_capacity),
             exam_capacity = COALESCE($2, exam_capacity),
             status = COALESCE($3, status),
             has_smartboard = COALESCE($4, has_smartboard),
             updated_at = NOW()
         WHERE institution_id = $5 AND (room_number = $6 OR id = $7)
         RETURNING *;`,
        [standard_capacity || null, exam_capacity || null, status || null, has_smartboard !== undefined ? has_smartboard : null, inst.id, room_number || '', space_id || '00000000-0000-0000-0000-000000000000']
      );
      return { success: true, action: 'SPACE_UPDATED', message: `Updated space parameters for Room ${room_number || res[0]?.room_number}.`, details: res[0] };
    }

    if (actionName === 'delete_space') {
      const { room_number, space_id } = params;
      await query(`DELETE FROM institutional_infrastructure WHERE institution_id = $1 AND (room_number = $2 OR id = $3);`, [inst.id, room_number || '', space_id || '00000000-0000-0000-0000-000000000000']);
      return { success: true, action: 'SPACE_DELETED', message: `Room ${room_number || space_id} removed from physical plant.` };
    }

    // =========================================================
    // ACTION GROUP 7: NOTICES & CIRCULARS
    // =========================================================
    if (actionName === 'create_notice') {
      const { title, content, target_audience = 'all', priority = 'normal' } = params;
      if (!title || !content) return { success: false, error: 'Notice title and content are required' };

      const res = await query(
        `INSERT INTO institutional_notices (institution_id, title, content, target_audience, priority)
         VALUES ($1, $2, $3, $4, $5) RETURNING *;`,
        [inst.id, title, content, target_audience, priority]
      );

      return {
        success: true,
        action: 'NOTICE_BROADCAST',
        message: `Published campus notice "${title}" for audience "${target_audience}" (${priority} priority).`,
        details: res[0],
      };
    }

    if (actionName === 'delete_notice') {
      const { notice_id, title } = params;
      let targetId = notice_id;
      if (!targetId && title) {
        const found = await query(`SELECT id FROM institutional_notices WHERE institution_id = $1 AND title ILIKE $2 LIMIT 1`, [inst.id, `%${title}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Notice not found' };

      await query(`DELETE FROM institutional_notices WHERE id = $1 AND institution_id = $2`, [targetId, inst.id]);
      return { success: true, action: 'NOTICE_DELETED', message: 'Notice removed from institutional bulletin.' };
    }

    // =========================================================
    // ACTION GROUP 8: FEES & INVOICING
    // =========================================================
    if (actionName === 'update_fee_status') {
      const { student_code, student_name, student_id, fee_status = 'paid' } = params;
      let targetId = student_id;
      if (!targetId && student_code) {
        const found = await query(`SELECT id FROM institutional_students WHERE institution_id = $1 AND student_code ILIKE $2 LIMIT 1`, [inst.id, student_code]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId && student_name) {
        const found = await query(`SELECT id FROM institutional_students WHERE institution_id = $1 AND full_name ILIKE $2 LIMIT 1`, [inst.id, `%${student_name}%`]);
        if (found.length) targetId = found[0].id;
      }
      if (!targetId) return { success: false, error: 'Student record could not be found' };

      const res = await query(
        `UPDATE institutional_students
         SET fee_status = $1, updated_at = NOW()
         WHERE id = $2 AND institution_id = $3 RETURNING *;`,
        [fee_status, targetId, inst.id]
      );

      return {
        success: true,
        action: 'FEE_STATUS_UPDATED',
        message: `Updated fee clearance for ${res[0].full_name} to "${fee_status.toUpperCase()}".`,
        details: res[0],
      };
    }

    // =========================================================
    // ACTION GROUP 9: INSTITUTION & PLATFORM CONTROLS
    // =========================================================
    if (actionName === 'delete_institution' || actionName === 'purge_institution') {
      if (!inst) {
        return { success: false, error: 'Could not resolve the educational institution to delete.' };
      }

      // Check tenant isolation: non-superadmin can only delete their own institution
      if (userRole !== 'superadmin' && callerInstId && inst.id !== callerInstId) {
        return {
          success: false,
          error: `Permission Denied: Tenant isolation prevents deleting institutions other than your assigned campus.`,
          action: 'TENANT_ISOLATION_BLOCKED',
        };
      }

      const delResult = await deleteInstitutionCascade(inst.id);
      if (!delResult.success) {
        return {
          success: false,
          error: delResult.error || 'Failed to cascade delete institution records.',
          action: 'DELETION_FAILED',
        };
      }

      return {
        success: true,
        action: 'INSTITUTION_DELETED',
        message: `Institution "${inst.name}" (ID: ${inst.id}) and all associated records have been permanently deleted from the database (${delResult.totalRecordsDeleted} records removed across students, faculty, examinations, marks, timetable, notices, facilities, and billing).`,
        details: {
          institution: inst,
          counts: delResult.counts,
          totalRecordsDeleted: delResult.totalRecordsDeleted,
        },
      };
    }

    if (actionName === 'add_institution') {
      if (userRole !== 'superadmin') {
        return { success: false, error: 'Only Super Administrators can provision new school tenants.' };
      }
      const { name, location = 'India', plan_id = 'growth', max_student_capacity = 1200, max_staff_capacity = 90 } = params;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
      const domain = `${slug}.alphaeduhub.com`;

      const res = await query(
        `INSERT INTO institutions (name, slug, domain, location, status, plan_id, max_student_capacity, max_staff_capacity, monthly_fee)
         VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, 14999) RETURNING *;`,
        [name, slug, domain, location, plan_id, max_student_capacity, max_staff_capacity]
      );

      return { success: true, action: 'INSTITUTION_PROVISIONED', message: `Tenant "${name}" successfully provisioned on plan "${plan_id}".`, details: publicInstitution(res[0]) };
    }

    if (actionName === 'update_institution' || actionName === 'change_status' || actionName === 'set_capacity') {
      if (userRole !== 'superadmin') {
        return { success: false, error: 'Institutional quota and status modifications require Super Admin clearance.' };
      }
      const { status, max_student_capacity, max_staff_capacity, monthly_fee, name } = params;
      const res = await query(
        `UPDATE institutions
         SET status = COALESCE($1, status),
             max_student_capacity = COALESCE($2, max_student_capacity),
             max_staff_capacity = COALESCE($3, max_staff_capacity),
             monthly_fee = COALESCE($4, monthly_fee),
             name = COALESCE($5, name),
             updated_at = NOW()
         WHERE id = $6 RETURNING *;`,
        [status || null, max_student_capacity || null, max_staff_capacity || null, monthly_fee || null, name || null, inst.id]
      );
      return { success: true, action: 'INSTITUTION_UPDATED', message: `Updated tenant settings for "${res[0].name}".`, details: publicInstitution(res[0]) };
    }

    if (actionName === 'add_plan' || actionName === 'update_plan' || actionName === 'delete_plan') {
      if (userRole !== 'superadmin') {
        return { success: false, error: 'Platform subscription tiers can only be modified by Super Administrators.' };
      }
      if (actionName === 'add_plan') {
        const { id, name, monthly_price = 19999, student_limit = 2000, staff_limit = 150, description = 'Enterprise plan', features = [] } = params;
        const planId = id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const res = await query(
          `INSERT INTO subscription_plans (id, name, monthly_price, student_limit, staff_limit, description, features, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true) RETURNING *;`,
          [planId, name, monthly_price, student_limit, staff_limit, description, JSON.stringify(features)]
        );
        return { success: true, action: 'PLAN_CREATED', message: `Created pricing plan tier "${name}".`, details: res[0] };
      }
      if (actionName === 'update_plan') {
        const { plan_id, monthly_price, student_limit, staff_limit, is_active } = params;
        const res = await query(
          `UPDATE subscription_plans
           SET monthly_price = COALESCE($1, monthly_price),
               student_limit = COALESCE($2, student_limit),
               staff_limit = COALESCE($3, staff_limit),
               is_active = COALESCE($4, is_active),
               updated_at = NOW()
           WHERE id = $5 RETURNING *;`,
          [monthly_price || null, student_limit || null, staff_limit || null, is_active !== undefined ? is_active : null, plan_id]
        );
        return { success: true, action: 'PLAN_UPDATED', message: `Updated plan tier "${plan_id}".`, details: res[0] };
      }
      if (actionName === 'delete_plan') {
        const { plan_id } = params;
        await query(`DELETE FROM subscription_plans WHERE id = $1;`, [plan_id]);
        return { success: true, action: 'PLAN_DELETED', message: `Plan tier "${plan_id}" removed.` };
      }
    }

    return { success: false, error: `Unknown action command: "${actionName}".` };
  } catch (err: any) {
    console.error('Execute action error:', err);
    return { success: false, error: err.message || 'Action execution failed.' };
  }
}

// -------------------------------------------------------------
// POST Request Handler
// -------------------------------------------------------------
export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedActor(request);
    if (!auth.ok) return auth.response;

    const rl = await rateLimit({
      prefix: 'rl:ai-assistant',
      key: `${auth.actor.userId}:${extractClientIp(request)}`,
      maxRequests: 25,
      windowSeconds: 60,
      failClosed: false,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `AI assistant rate limit exceeded. Please wait ${rl.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rl.retryAfterSeconds),
            'X-RateLimit-Remaining': String(rl.remaining),
          },
        }
      );
    }

    const body = await request.json();
    let { messages = [], prompt, context = {} } = body;

    // Support both direct 'prompt' or 'messages' array format
    if (prompt && (!Array.isArray(messages) || messages.length === 0)) {
      messages = [{ role: 'user', content: prompt }];
    } else if (!Array.isArray(messages)) {
      messages = [];
    }

    // Ensure at least one user message is present for LLM template validation
    if (!messages.some((m: any) => m.role === 'user')) {
      messages.push({ role: 'user', content: prompt || 'Hello' });
    }

    // Derive authoritative caller role and tenant from verified session (never trust body role escalation)
    const actor = auth.actor;
    const userRole: UserRole = actor.isSuperAdmin
      ? 'superadmin'
      : actor.isInstitutionAdmin
      ? 'institution_admin'
      : actor.role === 'faculty'
      ? 'teacher'
      : 'student';

    // Resolve caller tenant strictly from verified session unless Super Admin
    let callerTenant = null;
    try {
      callerTenant = await resolveTenant(
        request,
        actor.isSuperAdmin ? (context.institutionId || null) : actor.tenantId
      );
    } catch {
      // Ignore optional context enrichment failure
    }

    const callerInstId = actor.isSuperAdmin
      ? (context.institutionId || callerTenant?.id || null)
      : (actor.tenantId || callerTenant?.id || null);
    const filterInstId = callerInstId;

    const safeInstUuid = filterInstId || '00000000-0000-0000-0000-000000000000';

    // Concurrently gather live database context (resilient error-isolated queries)
    const [
      institutions,
      examinations,
      recentMarks,
      schedules,
      notices,
      studentBreakdown,
      staffBreakdown,
      infraSpaces,
      classSubjectsRows,
      facultyCatalogRows,
      staffSubjectsRows,
      periodSlotsRows,
      timetableConfigRows,
      timetableDraftRows,
      liveMasterCountRows,
      plans
    ] = await Promise.all([
      (userRole === 'superadmin'
        ? query(`SELECT id, name, status, plan_id, student_count, staff_count, max_student_capacity, max_staff_capacity, monthly_fee FROM institutions ORDER BY created_at DESC LIMIT 10;`)
        : query(`SELECT id, name, status, plan_id, student_count, staff_count, max_student_capacity, max_staff_capacity FROM institutions WHERE id = $1;`, [safeInstUuid])
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, title, academic_year, term, phase, target_grades, status, published_at
         FROM institutional_examinations
         WHERE institution_id = $1
         ORDER BY created_at DESC LIMIT 6;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT m.student_name, m.student_code, m.class_grade, m.section, m.subject, m.marks_obtained, m.max_marks, m.percentage, m.grade, m.is_pass, e.title as exam_title
         FROM institutional_exam_marks m
         JOIN institutional_examinations e ON e.id = m.exam_id
         WHERE m.institution_id = $1
         ORDER BY m.updated_at DESC LIMIT 12;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT s.id, s.time_slot, s.title, s.subtitle, s.event_type
         FROM institutional_schedules s
         WHERE s.institution_id = $1
         ORDER BY s.created_at ASC LIMIT 10;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT n.id, n.title, n.content, n.target_audience, n.priority
         FROM institutional_notices n
         WHERE n.institution_id = $1
         ORDER BY n.created_at DESC LIMIT 6;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT class_grade, COUNT(*)::int as count, AVG(attendance_percentage)::numeric(5,1) as avg_attendance,
                SUM(CASE WHEN fee_status = 'paid' THEN 1 ELSE 0 END)::int as fee_cleared
         FROM institutional_students
         WHERE institution_id = $1
         GROUP BY class_grade LIMIT 8;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT department, COUNT(*)::int as count
         FROM institutional_staff
         WHERE institution_id = $1
         GROUP BY department LIMIT 8;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, room_number, class_label as name, 'classroom' as space_type, max_capacity as standard_capacity, max_capacity as exam_capacity, class_grade as assigned_grade, section as assigned_section, subjects
         FROM institutional_classes
         WHERE institution_id = $1 AND is_active = true
         ORDER BY class_grade ASC, section ASC LIMIT 30;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT c.class_label, c.class_grade, c.section, s.name as subject_name, s.category, cs.periods_per_week, st.full_name as assigned_teacher
         FROM institutional_class_subjects cs
         JOIN institutional_classes c ON c.id = cs.class_id
         JOIN institutional_subjects s ON s.id = cs.subject_id
         LEFT JOIN institutional_staff st ON st.id = cs.teacher_id
         WHERE cs.institution_id = $1
         ORDER BY c.class_grade ASC, c.section ASC, s.name ASC LIMIT 80;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, staff_code, full_name, department, designation, academic_duties
         FROM institutional_staff
         WHERE institution_id = $1 AND staff_type = 'Teacher' AND status = 'active'
         ORDER BY full_name ASC LIMIT 50;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT ss.staff_id, s.name as subject_name, ss.is_primary, ss.max_periods_per_week
         FROM institutional_staff_subjects ss
         JOIN institutional_subjects s ON s.id = ss.subject_id
         WHERE ss.institution_id = $1 LIMIT 150;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT slot_order, label, start_time, end_time, is_break, break_name
         FROM institutional_period_slots
         WHERE institution_id = $1
         ORDER BY slot_order ASC LIMIT 20;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT working_days, saturday_periods_limit, max_consecutive_periods, lab_rooms
         FROM institutional_timetable_configs
         WHERE institution_id = $1 LIMIT 1;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT updated_at, jsonb_array_length(COALESCE(payload->'slots', '[]'::jsonb))::int as draft_slots_count,
                payload->'workingDays' as draft_working_days, payload->'shortfalls' as draft_shortfalls
         FROM institutional_timetable_drafts
         WHERE institution_id = $1 LIMIT 1;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT COUNT(*)::int as live_slots_count, status
         FROM institutional_timetable_master
         WHERE institution_id = $1 AND is_break = false
         GROUP BY status;`,
        [safeInstUuid]
      ).catch(fallbackOnOptionalError([])),

      (userRole === 'superadmin'
        ? query(`SELECT id, name, monthly_price, student_limit, staff_limit, is_active FROM subscription_plans ORDER BY monthly_price ASC;`)
        : Promise.resolve([])
      ).catch(fallbackOnOptionalError([]))
    ]);

    const staffSubNamesMap = new Map<string, { primary: string[]; secondary: string[]; maxPeriods: number | null }>();
    (staffSubjectsRows || []).forEach((r: any) => {
      if (!staffSubNamesMap.has(r.staff_id)) staffSubNamesMap.set(r.staff_id, { primary: [], secondary: [], maxPeriods: null });
      const entry = staffSubNamesMap.get(r.staff_id)!;
      if (r.subject_name) {
        if (r.is_primary === false) entry.secondary.push(r.subject_name);
        else entry.primary.push(r.subject_name);
      }
      if (r.max_periods_per_week) entry.maxPeriods = Number(r.max_periods_per_week);
    });

    const facultyRosterSummary = (facultyCatalogRows || []).map((t: any) => {
      const duties = typeof t.academic_duties === 'string' ? JSON.parse(t.academic_duties || '{}') : (t.academic_duties || {});
      const extra = staffSubNamesMap.get(t.id);
      const primarySubjects = Array.from(
        new Set([...(extra?.primary || []), ...(Array.isArray(duties.primary_subjects) ? duties.primary_subjects : [])])
      );
      const secondarySubjects = Array.from(
        new Set([...(extra?.secondary || []), ...(Array.isArray(duties.secondary_subjects) ? duties.secondary_subjects : [])])
      ).filter((s) => !primarySubjects.includes(s));
      const legacySubjects = Array.from(
        new Set([
          ...primarySubjects,
          ...secondarySubjects,
          ...(Array.isArray(duties.subjectsTaught) ? duties.subjectsTaught : []),
          ...(Array.isArray(duties.subjects) ? duties.subjects : []),
        ])
      );
      return {
        name: t.full_name,
        department: t.department || 'General',
        designation: t.designation || 'Teacher',
        primary_subjects: primarySubjects,
        secondary_subjects: secondarySubjects,
        qualified_subjects: legacySubjects,
        classes_taught: Array.isArray(duties.classes_taught) ? duties.classes_taught : [],
        max_periods_per_week: extra?.maxPeriods || Number(duties.max_periods_per_week) || 30,
      };
    });

    const liveContext = `
ACTIVE CALLER SESSION CONTEXT:
- Role Level: ${userRole.toUpperCase()} (${context.roleTitle || context.role || userRole})
- Active Institution: ${callerTenant?.name || institutions[0]?.name || 'Educational Institution'} (ID: ${callerInstId || 'default'})
- Current Page Path: ${context.currentPath || '/'}

CURRENT DATABASE RECORDS:
Institution Status:
${JSON.stringify(institutions, null, 2)}

Active Examinations (${examinations.length}):
${JSON.stringify(examinations, null, 2)}

Recent Student Mark Evaluations (${recentMarks.length}):
${JSON.stringify(recentMarks, null, 2)}

Student Distribution & Metrics by Class:
${JSON.stringify(studentBreakdown, null, 2)}

Staff Distribution by Department:
${JSON.stringify(staffBreakdown, null, 2)}

Active Teaching Faculty, Departments & Subject Qualifications (${facultyRosterSummary.length}):
${JSON.stringify(facultyRosterSummary, null, 2)}

Campus Classes & Rooms (${infraSpaces.length}):
${JSON.stringify(infraSpaces, null, 2)}

Class Subject Curriculum Mappings (${classSubjectsRows.length}):
${JSON.stringify(classSubjectsRows, null, 2)}

Bell Schedule Period Slots (${periodSlotsRows.length}):
${JSON.stringify(periodSlotsRows, null, 2)}

Master Timetable Rules Config, Staged Draft & Live Status:
${JSON.stringify({ config: timetableConfigRows[0] || null, stagedDraft: timetableDraftRows[0] || null, liveMaster: liveMasterCountRows || [] }, null, 2)}

Campus Daily Event Feed (${schedules.length}):
${JSON.stringify(schedules, null, 2)}

Active Circulars & Notices (${notices.length}):
${JSON.stringify(notices, null, 2)}
${plans.length > 0 ? `\nPlatform Subscription Tiers:\n${JSON.stringify(plans, null, 2)}` : ''}
`;

    const chatMessages = [
      { role: 'system', content: `${systemPrompt}\n\n${liveContext}` },
      ...messages,
    ];

    // Inference with Groq API
    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen/qwen3.8-27b',
        messages: chatMessages,
        temperature: 0.2,
        max_tokens: 2800,
      }),
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error('Groq inference error:', errText);
      return NextResponse.json(
        { success: false, error: 'AI inference upstream error: ' + errText },
        { status: groqRes.status >= 400 && groqRes.status < 500 ? 400 : 502 }
      );
    }

    const groqData = await groqRes.json();
    let replyContent = groqData.choices?.[0]?.message?.content || 'No response generated.';

    const extractFirstJsonSubstring = (raw: string, startIndex: number): string => {
      const openChar = raw[startIndex];
      const closeChar = openChar === '[' ? ']' : '}';
      let depth = 0;
      let inString = false;
      let escape = false;
      for (let i = startIndex; i < raw.length; i++) {
        const ch = raw[i];
        if (escape) {
          escape = false;
          continue;
        }
        if (ch === '\\' && inString) {
          escape = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (inString) continue;
        if (ch === openChar) depth++;
        else if (ch === closeChar) {
          depth--;
          if (depth === 0) return raw.slice(startIndex, i + 1);
        }
      }
      return raw.slice(startIndex);
    };

    // Execute parsed actions on Supabase PostgreSQL
    let actionResult = null;
    if (replyContent.includes('ACTION_JSON:')) {
      const parts = replyContent.split('ACTION_JSON:');
      const textPart = parts[0].trim();
      const executedList: any[] = [];

      for (let p = 1; p < parts.length; p++) {
        const jsonSegment = parts[p].trim();
        const startObj = jsonSegment.indexOf('{');
        const startArr = jsonSegment.indexOf('[');
        let startIdx = -1;
        if (startObj !== -1 && startArr !== -1) {
          startIdx = Math.min(startObj, startArr);
        } else {
          startIdx = Math.max(startObj, startArr);
        }

        if (startIdx !== -1) {
          const jsonStr = extractFirstJsonSubstring(jsonSegment, startIdx);
          try {
            const parsed = JSON.parse(jsonStr);
            if (Array.isArray(parsed)) {
              for (const act of parsed) {
                if (act.action) {
                  const res = await executeAction(act.action, act.params || {}, userRole, callerInstId);
                  executedList.push(res);
                }
              }
            } else if (parsed.actions && Array.isArray(parsed.actions)) {
              for (const act of parsed.actions) {
                if (act.action) {
                  const res = await executeAction(act.action, act.params || {}, userRole, callerInstId);
                  executedList.push(res);
                }
              }
            } else if (parsed.action) {
              const res = await executeAction(parsed.action, parsed.params || {}, userRole, callerInstId);
              executedList.push(res);
            }
          } catch (jsonErr) {
            console.error('Action JSON parse error:', jsonErr);
          }
        }
      }

      replyContent = textPart;
      if (executedList.length === 1) {
        actionResult = executedList[0];
      } else if (executedList.length > 1) {
        const allOk = executedList.every((r) => r?.success);
        actionResult = {
          success: allOk,
          action: 'BATCH_OPERATIONS_COMPLETED',
          message: `Executed ${executedList.length} database operations (${executedList.filter((r) => r?.success).length} succeeded).`,
          details: executedList,
        };
      }

      // Append ground-truth server diagnostics for timetable operations so admin gets verified counts/warnings
      if (actionResult?.success && actionResult.action === 'TIMETABLE_DRAFT_GENERATED' && actionResult.details) {
        const d = actionResult.details;
        const lines: string[] = [
          `\n\n**Verified Draft Engine Diagnostics:**`,
          `- **Staged Periods:** ${d.totalDraftSlots} across ${(d.workingDays || []).join(', ')}`,
          `- **Hard Clashes:** ${d.conflicts} • **Fallback Assignments:** ${d.unqualifiedAssignments}`,
        ];
        if (Array.isArray(d.shortfalls) && d.shortfalls.length > 0) {
          lines.push(`- **Capacity Notices:** ${d.shortfalls.join(' | ')}`);
        }
        if (Array.isArray(d.conflictDetails) && d.conflictDetails.length > 0) {
          lines.push(`- **Solver Notes:** ${d.conflictDetails.slice(0, 4).join(' | ')}`);
        }
        lines.push(`- **Next Step:** Review in **Master Timetable -> Draft Preview**, ask me to tweak/swap any period, or say **"Publish draft timetable"** to push live.`);
        replyContent = `${replyContent}${lines.join('\n')}`;
      } else if (actionResult && !actionResult.success && actionResult.error) {
        replyContent = `${replyContent}\n\n**Execution Blocked:** ${actionResult.error}`;
      }
    }

    // Resilient fallback intent execution:
    // If the user explicitly instructed to delete an institution, but LLM missed the JSON action tag:
    if (!actionResult && (userRole === 'superadmin' || userRole === 'institution_admin')) {
      const userText = messages
        .filter((m: any) => m.role === 'user')
        .map((m: any) => m.content || '')
        .join(' ')
        .toLowerCase();

      const isDeleteInstitutionIntent =
        /(delete|wipe|purge|remove|erase|destroy|decommission)\s+.*(institution|school|tenant|campus)/i.test(userText) ||
        /(delete|remove|wipe)\s+(this|the|our)\s+(institution|school|campus)/i.test(userText);

      if (isDeleteInstitutionIntent) {
        let matchedName: string | undefined;
        for (const instItem of institutions) {
          if (instItem.name && userText.includes(instItem.name.toLowerCase())) {
            matchedName = instItem.name;
            break;
          }
        }
        const delRes = await executeAction(
          'delete_institution',
          { institution_name: matchedName },
          userRole,
          callerInstId
        );
        if (delRes.success) {
          actionResult = delRes;
          replyContent = delRes.message;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: replyContent,
      actionResult,
    });
  } catch (error: any) {
    console.error('AI assistant route error:', error);
    const status = getHttpErrorStatus(error);
    return NextResponse.json(
      {
        success: false,
        error:
          error?.message ||
          'Database or upstream AI service is temporarily unavailable. Please try again.',
      },
      { status }
    );
  }
}
