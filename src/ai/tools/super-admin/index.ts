import { query, fallbackOnOptionalError } from '@/lib/db';
import {
  hasPlatformPermissionValue,
  type PlatformPermissionRequirement,
} from '@/lib/auth/platform-users';
import type { AITool, ToolExecutionResult } from '../types';
import type { AIUserContext } from '../../core/types';

function verifySuperAdminSession(
  context: AIUserContext,
  requiredPermission: PlatformPermissionRequirement
) {
  if (context.role !== 'SUPER_ADMIN') {
    throw new Error('Unauthorized: Super Admin tools are restricted to platform administrators.');
  }
  if (!hasPlatformPermissionValue(context.permissions, requiredPermission, Boolean(context.isRootOwner))) {
    throw new Error('Forbidden: Missing required platform permission for this operation.');
  }
}

export const superAdminTools: AITool[] = [
  {
    name: 'getPlatformOverview',
    description: 'Retrieves multi-tenant platform statistics, total registered schools, and pending onboarding applications.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['SUPER_ADMIN'],
    requiredPlatformPermission: 'institutions:manage',
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifySuperAdminSession(context, 'institutions:manage');

        const [instRows, staffRows, studentRows] = await Promise.all([
          query<{ total: number; active: number; pending: number }>(
            `SELECT
               COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE LOWER(status) = 'active')::int AS active,
               COUNT(*) FILTER (WHERE LOWER(status) = 'pending')::int AS pending
             FROM institutions;`
          ),
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutional_staff;`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          ),
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutional_students;`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          ),
        ]);

        const totalTenants = Number(instRows[0]?.total || 0);
        const activeTenants = Number(instRows[0]?.active || 0);
        const pendingApplications = Number(instRows[0]?.pending || 0);
        const totalUsers = Number(staffRows[0]?.cnt || 0) + Number(studentRows[0]?.cnt || 0);

        return {
          success: true,
          data: {
            totalRegisteredInstitutions: totalTenants,
            activeInstitutions: activeTenants,
            pendingOnboardingRequests: pendingApplications,
            totalPlatformUsers: totalUsers,
          },
          uiCard: {
            type: 'generic',
            title: 'Alpha Platform Overview',
            badge: `${activeTenants}/${totalTenants} Active`,
            metrics: [
              { label: 'Total Schools', value: totalTenants },
              { label: 'Active Schools', value: activeTenants },
              { label: 'Pending Onboarding', value: pendingApplications, highlight: pendingApplications > 0 },
              { label: 'Total Enrolled Accounts', value: totalUsers },
            ],
          },
          uiActions: [{ label: 'Super Admin Control Panel', path: '/new-superadmin' }],
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getTenantStatistics',
    description: 'Lists school tenants with their status, student counts, and staff counts.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['SUPER_ADMIN'],
    requiredPlatformPermission: 'institutions:manage',
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifySuperAdminSession(context, 'institutions:manage');

        const tenants = await query<{
          name: string;
          slug: string;
          status: string;
          student_count: number;
          staff_count: number;
        }>(
          `SELECT
             i.name,
             i.slug,
             i.status,
             COALESCE((SELECT COUNT(*)::int FROM institutional_students s WHERE s.institution_id = i.id), i.student_count, 0) AS student_count,
             COALESCE((SELECT COUNT(*)::int FROM institutional_staff st WHERE st.institution_id = i.id), i.staff_count, 0) AS staff_count
           FROM institutions i
           ORDER BY i.created_at DESC
           LIMIT 10;`
        );

        return {
          success: true,
          data: tenants.map((t) => ({
            name: t.name,
            slug: t.slug,
            board: 'CBSE',
            isActive: String(t.status || '').toLowerCase() === 'active',
            studentsCount: Number(t.student_count || 0),
            teachersCount: Number(t.staff_count || 0),
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getTenantActivity',
    description: 'Retrieves recent platform audit logs and institution onboarding events.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['SUPER_ADMIN'],
    requiredPlatformPermission: 'audit:read',
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifySuperAdminSession(context, 'audit:read');

        const logs = await query<{ action: string; entity: string; created_at: Date }>(
          `SELECT action, entity, created_at
           FROM audit_logs
           ORDER BY created_at DESC
           LIMIT 8;`
        ).catch(fallbackOnOptionalError([]));

        return {
          success: true,
          data: logs.map((l) => ({
            action: l.action,
            entity: l.entity,
            date: new Date(l.created_at).toISOString(),
          })),
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getPlatformUserStatistics',
    description: 'Aggregates platform users, faculty, and students across all schools (Root Owner only).',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['SUPER_ADMIN'],
    requiredPlatformPermission: 'ROOT_OWNER',
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifySuperAdminSession(context, 'ROOT_OWNER');

        const [adminRows, staffRows, stuRows] = await Promise.all([
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM platform_users;`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          ),
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutional_staff;`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          ),
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM institutional_students;`).catch(
            fallbackOnOptionalError([{ cnt: 0 }])
          ),
        ]);

        return {
          success: true,
          data: {
            PLATFORM_ADMIN: Number(adminRows[0]?.cnt || 0),
            FACULTY: Number(staffRows[0]?.cnt || 0),
            STUDENT: Number(stuRows[0]?.cnt || 0),
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },

  {
    name: 'getPlatformRevenueStatistics',
    description: 'Retrieves platform SaaS subscription tiers, active subscriptions, and school MRR.',
    parameters: { type: 'object', properties: {} },
    allowedRoles: ['SUPER_ADMIN'],
    requiredPlatformPermission: 'payments:manage',
    execute: async (_args, context): Promise<ToolExecutionResult> => {
      try {
        verifySuperAdminSession(context, 'payments:manage');

        const [planRows, instRows] = await Promise.all([
          query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM subscription_plans;`),
          query<{ active_cnt: number; total_mrr: number }>(
            `SELECT
               COUNT(*) FILTER (WHERE LOWER(status) = 'active')::int AS active_cnt,
               COALESCE(SUM(CASE WHEN LOWER(status) = 'active' THEN monthly_fee ELSE 0 END), 0)::numeric AS total_mrr
             FROM institutions;`
          ),
        ]);

        return {
          success: true,
          data: {
            activeSubscribedInstitutions: Number(instRows[0]?.active_cnt || 0),
            availablePlanTiers: Number(planRows[0]?.cnt || 0),
            monthlyRecurringRevenue: Number(instRows[0]?.total_mrr || 0),
            billingStatus: 'Operational',
          },
        };
      } catch (err: any) {
        return { success: false, data: null, error: err.message };
      }
    },
  },
];
