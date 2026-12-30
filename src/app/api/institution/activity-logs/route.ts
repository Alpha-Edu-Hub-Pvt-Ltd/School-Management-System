import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus, fallbackOnOptionalError } from '@/lib/db';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { withCachedQuery } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export type DashboardKey =
  | 'admin'
  | 'finance'
  | 'admissions'
  | 'exams'
  | 'operations'
  | 'faculty'
  | 'rfid';

export interface ActivityLogEntry {
  id: string;
  dashboard: DashboardKey;
  dashboardLabel: string;
  actor: string;
  action: string;
  entity: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export async function GET(request: Request) {
  try {
    // Strictly Admin / Super Admin only — no department overrides
    const auth = await requireInstitutionTenant(request);
    if (!auth.ok) return auth.response;
    const { instId } = auth;

    const { searchParams } = new URL(request.url);
    const filterDashboard = String(searchParams.get('dashboard') || 'all').trim().toLowerCase();

    const cacheKey = `api_institution_activity_logs_${instId}`;
    const { data: snapshot, hit } = await withCachedQuery(cacheKey, 15, async () => {
    const [
      adminAuditRows,
      feeReceiptRows,
      expenseRows,
      waiverRows,
      payrollRows,
      admissionRows,
      examRows,
      busLogRows,
      ticketRows,
      lessonRows,
      noticeRows,
      rfidRows,
    ] = await Promise.all([
      query(
        `SELECT id, actor_name, actor_email, action, entity, entity_id, details, severity, created_at
         FROM audit_logs
         WHERE entity_id = $1 OR details LIKE $2
         ORDER BY created_at DESC
         LIMIT 80;`,
        [instId, `[${instId}]%`]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, receipt_number, student_code, amount_paid, payment_mode, payment_status, created_at
         FROM institutional_fee_receipts
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 50;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, title, category, amount, status, recorded_by_name, created_at
         FROM institutional_finance_expenses
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 50;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT w.id, w.waiver_type, w.amount, w.status, w.approved_by_name, w.created_at,
                s.full_name AS student_name
         FROM institutional_fee_waivers w
         LEFT JOIN institutional_students s ON s.id = w.student_id
         WHERE w.institution_id = $1
         ORDER BY w.created_at DESC
         LIMIT 40;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT p.id, p.billing_month, p.billing_year, p.net_salary, p.payment_status, p.created_at,
                st.full_name AS staff_name
         FROM institutional_salary_slips p
         LEFT JOIN institutional_staff st ON st.id = p.staff_id
         WHERE p.institution_id = $1
         ORDER BY p.created_at DESC
         LIMIT 40;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, applicant_name, target_grade, stage, counselor_name AS assigned_to_name, updated_at, created_at
         FROM institutional_admissions
         WHERE institution_id = $1
         ORDER BY COALESCE(updated_at, created_at) DESC
         LIMIT 60;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, title, term, status, updated_at, created_at
         FROM institutional_examinations
         WHERE institution_id = $1
         ORDER BY COALESCE(updated_at, created_at) DESC
         LIMIT 50;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, bus_number, actor_name, action, checkpoint_name, notes, logged_at
         FROM institutional_bus_activity_logs
         WHERE institution_id = $1
         ORDER BY logged_at DESC
         LIMIT 60;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, ticket_number, subject, category, assigned_department_role, status, updated_at, created_at
         FROM institutional_tickets
         WHERE institution_id = $1
         ORDER BY COALESCE(updated_at, created_at) DESC
         LIMIT 50;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, teacher_name, resolved_subject_name, subject_name, chapter_title, completion_pct, created_at
         FROM institutional_lesson_logs
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 50;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, title, category, author, target_audience, created_at
         FROM institutional_notices
         WHERE institution_id = $1
         ORDER BY created_at DESC
         LIMIT 40;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),

      query(
        `SELECT id, card_uid, holder_type, holder_name, holder_code, source, location, direction, punched_at
         FROM institutional_punch_logs
         WHERE institution_id = $1
         ORDER BY punched_at DESC
         LIMIT 60;`,
        [instId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const entries: ActivityLogEntry[] = [];

    for (const row of adminAuditRows) {
      const entity = String(row.entity || 'system');
      entries.push({
        id: `audit-${row.id}`,
        dashboard: entity === 'rfid' ? 'rfid' : 'admin',
        dashboardLabel: entity === 'rfid' ? 'RFID / Kiosk' : 'Administration',
        actor: row.actor_name || row.actor_email || 'Campus Admin',
        action: String(row.action || 'UPDATED'),
        entity,
        details: String(row.details || '').replace(`[${instId}] `, ''),
        severity:
          row.severity === 'critical' || row.severity === 'warning' ? row.severity : 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of feeReceiptRows) {
      entries.push({
        id: `fee-${row.id}`,
        dashboard: 'finance',
        dashboardLabel: 'Finance',
        actor: 'Finance Desk',
        action: `FEE_${String(row.payment_status || 'RECORDED').toUpperCase()}`,
        entity: 'fee_receipt',
        details: `Receipt #${row.receipt_number} · Student ${row.student_code} · ₹${row.amount_paid} (${row.payment_mode})`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of expenseRows) {
      entries.push({
        id: `exp-${row.id}`,
        dashboard: 'finance',
        dashboardLabel: 'Finance',
        actor: row.recorded_by_name || 'Finance Officer',
        action: `EXPENSE_${String(row.status || 'RECORDED').toUpperCase()}`,
        entity: 'expense',
        details: `${row.title} (${row.category || 'General'}) · ₹${row.amount}`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of waiverRows) {
      entries.push({
        id: `waiv-${row.id}`,
        dashboard: 'finance',
        dashboardLabel: 'Finance',
        actor: row.approved_by_name || 'Finance Officer',
        action: `WAIVER_${String(row.status || 'PENDING').toUpperCase()}`,
        entity: 'fee_waiver',
        details: `${row.student_name || 'Student'} · ${row.waiver_type} · ₹${row.amount}`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of payrollRows) {
      entries.push({
        id: `pay-${row.id}`,
        dashboard: 'finance',
        dashboardLabel: 'Finance',
        actor: 'Finance / Payroll',
        action: `PAYSLIP_${String(row.payment_status || 'GENERATED').toUpperCase()}`,
        entity: 'payroll',
        details: `${row.staff_name || 'Staff'} · ${row.billing_month} ${row.billing_year} · Net ₹${row.net_salary}`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of admissionRows) {
      entries.push({
        id: `adm-${row.id}`,
        dashboard: 'admissions',
        dashboardLabel: 'Admissions',
        actor: row.assigned_to_name || 'Admissions Desk',
        action: `ENQUIRY_${String(row.stage || 'NEW').toUpperCase()}`,
        entity: 'admission_inquiry',
        details: `${row.applicant_name} · Grade ${row.target_grade || '—'}`,
        severity: 'info',
        timestamp: row.updated_at || row.created_at,
      });
    }

    for (const row of examRows) {
      entries.push({
        id: `exam-${row.id}`,
        dashboard: 'exams',
        dashboardLabel: 'Examinations',
        actor: 'Exam Controller',
        action: `EXAM_${String(row.status || 'DRAFT').toUpperCase()}`,
        entity: 'examination',
        details: `${row.title}${row.term ? ` · ${row.term}` : ''}`,
        severity: 'info',
        timestamp: row.updated_at || row.created_at,
      });
    }

    for (const row of busLogRows) {
      entries.push({
        id: `bus-${row.id}`,
        dashboard: 'operations',
        dashboardLabel: 'Operations & Transport',
        actor: row.actor_name || 'Driver / Conductor',
        action: String(row.action || 'BUS_UPDATE'),
        entity: 'transport',
        details: `${row.bus_number}${row.checkpoint_name ? ` · ${row.checkpoint_name}` : ''}${row.notes ? ` · ${row.notes}` : ''}`,
        severity: row.action === 'SOS_ALERT' ? 'critical' : 'info',
        timestamp: row.logged_at,
      });
    }

    for (const row of ticketRows) {
      entries.push({
        id: `tkt-${row.id}`,
        dashboard: 'operations',
        dashboardLabel: 'Operations & Transport',
        actor: row.assigned_department_role || 'Operations Desk',
        action: `TICKET_${String(row.status || 'OPEN').toUpperCase()}`,
        entity: 'grievance',
        details: `#${row.ticket_number} · ${row.subject} (${row.category})`,
        severity: 'info',
        timestamp: row.updated_at || row.created_at,
      });
    }

    for (const row of lessonRows) {
      entries.push({
        id: `lsn-${row.id}`,
        dashboard: 'faculty',
        dashboardLabel: 'Faculty & Academics',
        actor: row.teacher_name || 'Faculty',
        action: 'LESSON_LOGGED',
        entity: 'academics',
        details: `${row.resolved_subject_name || row.subject_name || 'Subject'} · ${row.chapter_title} (${row.completion_pct ?? 0}%)`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of noticeRows) {
      entries.push({
        id: `not-${row.id}`,
        dashboard: 'faculty',
        dashboardLabel: 'Faculty & Academics',
        actor: row.author || 'Campus Staff',
        action: 'NOTICE_PUBLISHED',
        entity: 'notice',
        details: `${row.title} · Audience: ${row.target_audience || 'all'}`,
        severity: 'info',
        timestamp: row.created_at,
      });
    }

    for (const row of rfidRows) {
      entries.push({
        id: `rfid-${row.id}`,
        dashboard: 'rfid',
        dashboardLabel: 'RFID / Kiosk',
        actor: row.holder_name || row.holder_code || row.card_uid,
        action: `PUNCH_${String(row.direction || 'IN').toUpperCase()}`,
        entity: 'rfid',
        details: `${row.holder_type} (${row.holder_code || row.card_uid}) · ${row.location || row.source || 'Gate'}`,
        severity: 'info',
        timestamp: row.punched_at,
      });
    }

    entries.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const counts: Record<string, number> = {
      all: entries.length,
      admin: 0,
      finance: 0,
      admissions: 0,
      exams: 0,
      operations: 0,
      faculty: 0,
      rfid: 0,
    };
    for (const entry of entries) {
      counts[entry.dashboard] = (counts[entry.dashboard] || 0) + 1;
    }

    return { entries, counts };
    });

    const filtered =
      filterDashboard === 'all'
        ? snapshot.entries
        : snapshot.entries.filter((e: ActivityLogEntry) => e.dashboard === filterDashboard);

    return NextResponse.json(
      {
        success: true,
        logs: filtered.slice(0, 150),
        counts: snapshot.counts,
      },
      { headers: { 'X-Cache': hit ? 'HIT' : 'MISS' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load activity logs.' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
