import { query, fallbackOnOptionalError } from '@/lib/db';
import type { AIUserContext } from '../core/types';

export interface ProactiveInsight {
  id: string;
  category: 'ATTENDANCE' | 'ACADEMIC' | 'EXAM' | 'ASSIGNMENT' | 'OPERATIONS' | 'FEES';
  title: string;
  summary: string;
  severity: 'positive' | 'info' | 'warning' | 'urgent';
  metrics?: Array<{ label: string; value: string | number }>;
  action?: { label: string; path: string };
}

export class InsightService {
  /**
   * Generates proactive operational insights backed directly by live PostgreSQL tables.
   */
  static async getProactiveInsights(context: AIUserContext): Promise<ProactiveInsight[]> {
    const { role, userId, tenantId } = context;

    switch (role) {
      case 'SUPER_ADMIN': {
        const canSeeInstitutions =
          Boolean(context.isRootOwner) || context.permissions.includes('institutions:manage');
        const canSeeOnboarding =
          Boolean(context.isRootOwner) || context.permissions.includes('onboarding:manage');
        if (!canSeeInstitutions && !canSeeOnboarding) return [];
        return this.getSuperAdminInsights({ canSeeInstitutions, canSeeOnboarding });
      }
      case 'ADMIN':
        return tenantId ? this.getAdminInsights(tenantId) : [];
      case 'TEACHER':
        return tenantId ? this.getTeacherInsights(userId, tenantId) : [];
      case 'STUDENT':
      case 'PARENT':
        return [
          {
            id: 'student-mobile-app-notice',
            category: 'OPERATIONS',
            title: 'Mobile App Experience',
            summary: 'Student and parent dashboards are served via the Alpha Edu Hub (stu-Teach) mobile app.',
            severity: 'info',
            action: { label: 'App Access Info', path: '/login?studentApp=1' },
          },
        ];
      default:
        return [];
    }
  }

  private static async getSuperAdminInsights(scope: {
    canSeeInstitutions: boolean;
    canSeeOnboarding: boolean;
  }): Promise<ProactiveInsight[]> {
    const [activeRows, pendingRows] = await Promise.all([
      scope.canSeeInstitutions
        ? query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutions WHERE status = 'active'`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          )
        : Promise.resolve([{ cnt: 0 }]),
      scope.canSeeOnboarding
        ? query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutions WHERE status = 'pending'`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          )
        : Promise.resolve([{ cnt: 0 }]),
    ]);

    const insights: ProactiveInsight[] = [];
    const activeCount = Number(activeRows[0]?.cnt || 0);
    const pendingCount = Number(pendingRows[0]?.cnt || 0);

    if (scope.canSeeInstitutions) {
      const metrics: Array<{ label: string; value: string | number }> = [
        { label: 'Active Institutions', value: activeCount },
      ];
      if (scope.canSeeOnboarding) {
        metrics.push({ label: 'Pending Approvals', value: pendingCount });
      }
      insights.push({
        id: 'superadmin-active-tenants',
        category: 'OPERATIONS',
        title: 'Platform Tenant Overview',
        summary: `${activeCount} educational institutions are currently active on the platform.`,
        severity: 'info',
        metrics,
        action: { label: 'Platform Overview', path: '/new-superadmin' },
      });
    }

    if (scope.canSeeOnboarding && pendingCount > 0) {
      insights.push({
        id: 'superadmin-pending-onboarding',
        category: 'OPERATIONS',
        title: `${pendingCount} Pending Institution Application(s)`,
        summary: `${pendingCount} onboarding request(s) are awaiting Super Admin verification.`,
        severity: 'warning',
        metrics: [{ label: 'Queue Size', value: pendingCount }],
        action: { label: 'Review Onboarding', path: '/new-superadmin' },
      });
    }

    return insights;
  }

  private static async getTeacherInsights(userId: string, tenantId: string): Promise<ProactiveInsight[]> {
    const [staffRows, upcomingExams] = await Promise.all([
      query<{ id: string; department: string | null; designation: string | null }>(
        `SELECT id, department, designation
         FROM institutional_staff
         WHERE institution_id::text = $1 AND id::text = $2
         LIMIT 1;`,
        [tenantId, userId]
      ).catch(fallbackOnOptionalError([])),
      query<{ id: string; title: string; start_date: string }>(
        `SELECT id, title, start_date
         FROM institutional_examinations
         WHERE institution_id::text = $1 AND status IN ('Scheduled', 'Published', 'Ongoing')
         ORDER BY start_date ASC NULLS LAST
         LIMIT 2;`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
    ]);

    const insights: ProactiveInsight[] = [];
    const staff = staffRows[0];
    if (staff) {
      insights.push({
        id: 'teacher-faculty-overview',
        category: 'ACADEMIC',
        title: 'Faculty Workspace Ready',
        summary: `Active in ${staff.department || 'Academic'} department (${staff.designation || 'Faculty'}).`,
        severity: 'info',
        metrics: [
          { label: 'Department', value: staff.department || 'General' },
          { label: 'Upcoming Exams', value: upcomingExams.length },
        ],
        action: { label: 'Open Teacher Portal', path: '/teacher' },
      });
    }

    if (upcomingExams.length > 0) {
      const nextExam = upcomingExams[0];
      insights.push({
        id: 'teacher-upcoming-exam',
        category: 'EXAM',
        title: `Examination: ${nextExam.title}`,
        summary: `Scheduled assessment cycle (${nextExam.title}) is active for evaluation & invigilation.`,
        severity: 'info',
        action: { label: 'Manage Marks', path: '/teacher' },
      });
    }

    return insights;
  }

  private static async getAdminInsights(tenantId: string): Promise<ProactiveInsight[]> {
    const [studentStats, pendingLeaves, scheduledExams] = await Promise.all([
      query<{
        total_students: number;
        low_attendance_count: number;
        overdue_fees_count: number;
        total_fee_due: number;
      }>(
        `SELECT COUNT(*)::int AS total_students,
                COUNT(*) FILTER (WHERE COALESCE(attendance_percentage, 100) < 75)::int AS low_attendance_count,
                COUNT(*) FILTER (WHERE COALESCE(fee_amount_due, 0) > 0)::int AS overdue_fees_count,
                COALESCE(SUM(GREATEST(COALESCE(fee_amount_due, 0), 0)), 0)::numeric AS total_fee_due
         FROM institutional_students
         WHERE institution_id::text = $1 AND status = 'active';`,
        [tenantId]
      ).catch(fallbackOnOptionalError([])),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM institutional_leave_applications
         WHERE institution_id::text = $1 AND LOWER(COALESCE(status, 'pending')) = 'pending';`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
      query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt
         FROM institutional_examinations
         WHERE institution_id::text = $1 AND status IN ('Draft', 'Scheduled', 'Evaluating');`,
        [tenantId]
      ).catch(fallbackOnOptionalError([{ cnt: 0 }])),
    ]);

    const insights: ProactiveInsight[] = [];
    const stats = studentStats[0];

    if (stats && Number(stats.low_attendance_count) > 0) {
      insights.push({
        id: 'admin-low-attendance',
        category: 'ATTENDANCE',
        title: `${stats.low_attendance_count} Student(s) Below 75% Attendance`,
        summary: `${stats.low_attendance_count} of ${stats.total_students} active students require attendance follow-up.`,
        severity: 'warning',
        metrics: [
          { label: 'At-Risk', value: stats.low_attendance_count },
          { label: 'Enrolled', value: stats.total_students },
        ],
        action: { label: 'Review Attendance', path: '/institution/attendance' },
      });
    }

    if (stats && Number(stats.overdue_fees_count) > 0) {
      const totalDue = Math.round(Number(stats.total_fee_due || 0));
      insights.push({
        id: 'admin-fee-dues',
        category: 'FEES',
        title: 'Pending Student Fee Collections',
        summary: `${stats.overdue_fees_count} student account(s) carry ₹${totalDue.toLocaleString('en-IN')} in pending dues.`,
        severity: 'urgent',
        metrics: [
          { label: 'Pending Accounts', value: stats.overdue_fees_count },
          { label: 'Due Total', value: `₹${totalDue.toLocaleString('en-IN')}` },
        ],
        action: { label: 'Manage Fees', path: '/institution/fees' },
      });
    }

    const leavesCount = Number(pendingLeaves[0]?.cnt || 0);
    if (leavesCount > 0) {
      insights.push({
        id: 'admin-pending-leaves',
        category: 'OPERATIONS',
        title: `${leavesCount} Pending Leave Request(s)`,
        summary: `${leavesCount} staff/student leave request(s) await approval.`,
        severity: 'info',
        metrics: [{ label: 'Pending Approvals', value: leavesCount }],
        action: { label: 'Review Leaves', path: '/institution/leaves' },
      });
    }

    const examsCount = Number(scheduledExams[0]?.cnt || 0);
    if (examsCount > 0) {
      insights.push({
        id: 'admin-active-exams',
        category: 'EXAM',
        title: `${examsCount} Active Examination Cycle(s)`,
        summary: `${examsCount} examination workflow(s) are currently scheduled or in evaluation.`,
        severity: 'info',
        action: { label: 'Open Examinations', path: '/institution/examinations' },
      });
    }

    return insights;
  }
}
