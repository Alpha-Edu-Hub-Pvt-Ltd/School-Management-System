import { getDbPool } from './db';
import { invalidateCache } from './cache';

export interface DeleteInstitutionCounts {
  students: number;
  staff: number;
  examinations: number;
  examMarks: number;
  resultAudits: number;
  gradingScales: number;
  timetableMaster: number;
  periodSlots: number;
  schedules: number;
  assignments: number;
  notices: number;
  infrastructure: number;
  supportQueries: number;
  billingRecords: number;
  platformActivities: number;
  onboardingMeetings: number;
}

export interface DeleteInstitutionResult {
  success: boolean;
  institution: any | null;
  counts: DeleteInstitutionCounts;
  totalRecordsDeleted: number;
  error?: string;
}

/**
 * Completely cascades and permanently deletes an institution and all its child
 * records across every dependent table in PostgreSQL in strict foreign-key order.
 */
export async function deleteInstitutionCascade(institutionId: string): Promise<DeleteInstitutionResult> {
  const emptyCounts: DeleteInstitutionCounts = {
    students: 0,
    staff: 0,
    examinations: 0,
    examMarks: 0,
    resultAudits: 0,
    gradingScales: 0,
    timetableMaster: 0,
    periodSlots: 0,
    schedules: 0,
    assignments: 0,
    notices: 0,
    infrastructure: 0,
    supportQueries: 0,
    billingRecords: 0,
    platformActivities: 0,
    onboardingMeetings: 0,
  };

  if (!institutionId || institutionId === '00000000-0000-0000-0000-000000000000') {
    return {
      success: false,
      institution: null,
      counts: emptyCounts,
      totalRecordsDeleted: 0,
      error: 'Invalid or missing institution ID for deletion.',
    };
  }

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Fetch institution details before deletion
    const instRes = await client.query('SELECT * FROM institutions WHERE id = $1 FOR UPDATE', [institutionId]);
    if (!instRes.rows.length) {
      await client.query('ROLLBACK');
      return {
        success: false,
        institution: null,
        counts: emptyCounts,
        totalRecordsDeleted: 0,
        error: `Institution with ID "${institutionId}" was not found in the database.`,
      };
    }
    const targetInst = instRes.rows[0];

    // Helper for optional/extended tenant tables inside the same transaction
    // Always uses SAVEPOINT so a missing table never aborts the PG transaction (25P02).
    const safeSavepointDelete = async (sql: string, params: unknown[]) => {
      await client.query('SAVEPOINT sp_opt_del');
      try {
        const res = await client.query(sql, params);
        await client.query('RELEASE SAVEPOINT sp_opt_del');
        return res.rowCount || 0;
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT sp_opt_del');
        return 0;
      }
    };

    // 2. Cascade delete all dependent relational tables in strict foreign key order
    // Leaf exam marks, seating, duties, papers, rooms, audits first
    await safeSavepointDelete('DELETE FROM institutional_exam_seating WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_exam_duties WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_exam_papers WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_exam_rooms WHERE institution_id = $1', [institutionId]);
    const auditRes = await client.query('DELETE FROM institutional_result_audits WHERE institution_id = $1', [institutionId]);
    const marksRes = await client.query('DELETE FROM institutional_exam_marks WHERE institution_id = $1', [institutionId]);
    const examsRes = await client.query('DELETE FROM institutional_examinations WHERE institution_id = $1', [institutionId]);
    const scalesRes = await client.query('DELETE FROM institutional_grading_scales WHERE institution_id = $1', [institutionId]);

    // Timetable, calendar, and periods
    await safeSavepointDelete('DELETE FROM institutional_timetable_drafts WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_timetable_configs WHERE institution_id = $1', [institutionId]);
    const timetableRes = await client.query('DELETE FROM institutional_timetable_master WHERE institution_id = $1', [institutionId]);
    const slotsRes = await client.query('DELETE FROM institutional_period_slots WHERE institution_id = $1', [institutionId]);
    const schedRes = await client.query('DELETE FROM institutional_schedules WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_calendar_events WHERE institution_id = $1', [institutionId]);

    // Assignments, submissions, study materials, AI conversations, notices, facilities
    await safeSavepointDelete('DELETE FROM institutional_assignment_submissions WHERE institution_id = $1', [institutionId]);
    const assignRes = await client.query('DELETE FROM institutional_assignments WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_study_materials WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete(
      'DELETE FROM institutional_ai_messages WHERE conversation_id IN (SELECT id FROM institutional_ai_conversations WHERE institution_id = $1)',
      [institutionId]
    );
    await safeSavepointDelete('DELETE FROM institutional_ai_conversations WHERE institution_id = $1', [institutionId]);
    const noticesRes = await client.query('DELETE FROM institutional_notices WHERE institution_id = $1', [institutionId]);
    const infraRes = await client.query('DELETE FROM institutional_infrastructure WHERE institution_id = $1', [institutionId]);

    // Purge active tokens, push tokens, attendance, fees, leaves, payroll, admissions, ERP RBAC/library/Smart ID
    await safeSavepointDelete(
      `DELETE FROM auth_refresh_tokens WHERE tenant_id::text = $1
       OR subject_id IN (SELECT id::text FROM institutional_students WHERE institution_id = $1)
       OR subject_id IN (SELECT id::text FROM institutional_staff WHERE institution_id = $1)
       OR subject_id = $1`,
      [institutionId]
    );
    await safeSavepointDelete(
      `DELETE FROM refresh_tokens WHERE tenant_id::text = $1
       OR user_id::text IN (SELECT id::text FROM institutional_students WHERE institution_id = $1)
       OR user_id::text IN (SELECT id::text FROM institutional_staff WHERE institution_id = $1)
       OR user_id::text = $1`,
      [institutionId]
    );
    await safeSavepointDelete(
      `DELETE FROM user_push_tokens WHERE institution_id::text = $1
       OR user_id::text IN (SELECT id::text FROM institutional_students WHERE institution_id = $1)
       OR user_id::text IN (SELECT id::text FROM institutional_staff WHERE institution_id = $1)
       OR user_id::text = $1`,
      [institutionId]
    );
    await safeSavepointDelete('DELETE FROM id_card_scan_logs WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM student_id_cards WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM library_loans WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM library_copies WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM library_books WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM attendance_correction_requests WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM admission_followups WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM admission_applications WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM fee_refund_requests WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM fee_discounts WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_admissions WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_attendance_records WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_staff_attendance WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_fee_receipts WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_fee_structures WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_leave_applications WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_salary_slips WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_staff_duties WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_class_enrollments WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_class_subjects WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_staff_subjects WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_class_invitations WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_designations WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_subjects WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institutional_classes WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM staff_permission_overrides WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM staff_role_assignments WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM approval_requests WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM institution_counters WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM roles WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM departments WHERE institution_id = $1', [institutionId]);
    await safeSavepointDelete('DELETE FROM private.institutional_payment_secrets WHERE institution_id = $1', [institutionId]);

    // Students and Staff (permanently purge all credentials & profile rows)
    const stuRes = await client.query('DELETE FROM institutional_students WHERE institution_id = $1', [institutionId]);
    const staffRes = await client.query('DELETE FROM institutional_staff WHERE institution_id = $1', [institutionId]);

    // Support queries and billing
    const supportRes = await client.query('DELETE FROM institution_support_queries WHERE institution_id = $1', [institutionId]);
    const billRes = await client.query('DELETE FROM subscriptions_billing WHERE institution_id = $1', [institutionId]);
    const actRes = await client.query('DELETE FROM platform_activities WHERE institution_id = $1', [institutionId]);

    // Cleanup onboarding meetings by institution name if any
    const meetingsRes = await client.query('DELETE FROM onboarding_meetings WHERE institution_name ILIKE $1', [targetInst.name]);

    // Finally delete institution itself
    await client.query('DELETE FROM institutions WHERE id = $1', [institutionId]);

    // Record deletion event in audit logs
    await client.query(
      `INSERT INTO audit_logs (actor_name, actor_email, action, entity, entity_id, details, severity)
       VALUES ('Alpha AI Engine / Super Admin', 'admin@alphaeduhub.com', 'INSTITUTION_CASCADE_DELETED', $1, $2, $3, 'warning');`,
      [
        targetInst.name,
        institutionId,
        JSON.stringify({
          name: targetInst.name,
          slug: targetInst.slug,
          domain: targetInst.domain,
          deletedAt: new Date().toISOString(),
        }),
      ]
    );

    await client.query('COMMIT');

    // Invalidate all server-side caches
    invalidateCache('api_institutions');
    invalidateCache('api_dashboard');
    invalidateCache(`api_institution_data_${institutionId}`);
    invalidateCache('tenant_ctx_');

    const counts: DeleteInstitutionCounts = {
      students: stuRes.rowCount || 0,
      staff: staffRes.rowCount || 0,
      examinations: examsRes.rowCount || 0,
      examMarks: marksRes.rowCount || 0,
      resultAudits: auditRes.rowCount || 0,
      gradingScales: scalesRes.rowCount || 0,
      timetableMaster: timetableRes.rowCount || 0,
      periodSlots: slotsRes.rowCount || 0,
      schedules: schedRes.rowCount || 0,
      assignments: assignRes.rowCount || 0,
      notices: noticesRes.rowCount || 0,
      infrastructure: infraRes.rowCount || 0,
      supportQueries: supportRes.rowCount || 0,
      billingRecords: billRes.rowCount || 0,
      platformActivities: actRes.rowCount || 0,
      onboardingMeetings: meetingsRes.rowCount || 0,
    };

    const totalRecordsDeleted = Object.values(counts).reduce((acc, curr) => acc + curr, 0) + 1; // +1 for the institution row itself

    return {
      success: true,
      institution: targetInst,
      counts,
      totalRecordsDeleted,
    };
  } catch (err: any) {
    await client.query('ROLLBACK');
    console.error('[deleteInstitutionCascade ERROR]:', err);
    return {
      success: false,
      institution: null,
      counts: emptyCounts,
      totalRecordsDeleted: 0,
      error: err.message || 'Database error occurred during cascade deletion.',
    };
  } finally {
    client.release();
  }
}
