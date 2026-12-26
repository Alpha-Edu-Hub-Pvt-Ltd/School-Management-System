/**
 * Idempotent ERP RBAC Seed Script (Operational PostgreSQL schema)
 *
 * Seeds canonical `permissions`, system `roles` (institution_id IS NULL),
 * and default `role_permissions` mappings. Optionally seeds standard `departments`
 * for every existing institution when `--seed-departments` is passed.
 *
 * Usage:
 *   DATABASE_URL="postgres://..." npx tsx scripts/seed-erp-rbac.ts [--seed-departments]
 *
 * Safety:
 * - Fully idempotent (ON CONFLICT DO NOTHING / DO UPDATE).
 * - Never run automatically against production without explicit change approval.
 */

import { getDbPool } from '../src/lib/db';
import { ERP_MODULE_KEYS, LEGACY_FEATURE_KEYS } from '../src/lib/auth/module-registry';

export const RBAC_ACTIONS = [
  'view',
  'create',
  'edit',
  'archive',
  'approve',
  'reject',
  'export',
  'print',
  'publish',
  'manage',
] as const;

export type RbacAction = (typeof RBAC_ACTIONS)[number];

const SENSITIVE_ACTIONS = new Set<RbacAction>(['archive', 'approve', 'reject', 'publish', 'manage']);

export interface SystemRoleSeed {
  slug: string;
  name: string;
  description: string;
  workspaceKey: string;
  departmentCode: string | null;
  grants: string[]; // 'module:action' or 'module:*' or '*'
}

export const DEFAULT_DEPARTMENTS = [
  { code: 'administration', name: 'Administration', moduleKey: null },
  { code: 'principal', name: 'Principal Office', moduleKey: 'principal_dashboard' },
  { code: 'academics', name: 'Academic Department', moduleKey: 'core_academics' },
  { code: 'admissions', name: 'Admission Department', moduleKey: 'admissions' },
  { code: 'finance', name: 'Finance & Accounts', moduleKey: 'finance' },
  { code: 'examinations', name: 'Examination Department', moduleKey: 'examinations' },
  { code: 'hr', name: 'Human Resources', moduleKey: 'hr' },
  { code: 'payroll', name: 'Payroll', moduleKey: 'payroll' },
  { code: 'attendance', name: 'Attendance Cell', moduleKey: 'attendance' },
  { code: 'library', name: 'Library Department', moduleKey: 'library' },
  { code: 'smart_id', name: 'ID & Campus Access', moduleKey: 'smart_id' },
  { code: 'transport', name: 'Transport Department', moduleKey: 'transport' },
  { code: 'hostel', name: 'Hostel Management', moduleKey: 'hostel' },
  { code: 'reception', name: 'Reception & Front Office', moduleKey: 'reception' },
  { code: 'inventory', name: 'Inventory & Assets', moduleKey: 'inventory' },
] as const;

export const SYSTEM_ROLE_SEEDS: SystemRoleSeed[] = [
  {
    slug: 'institution_admin',
    name: 'Institution Admin',
    description: 'Full control over enabled modules and staff RBAC within their institution.',
    workspaceKey: 'institution',
    departmentCode: 'administration',
    grants: ['*'],
  },
  {
    slug: 'principal',
    name: 'Principal',
    description: 'Executive school overview, analytics, AI insights, and approvals.',
    workspaceKey: 'principal',
    departmentCode: 'principal',
    grants: [
      'principal_dashboard:*',
      'approval_workflows:view',
      'approval_workflows:approve',
      'approval_workflows:reject',
      'core_academics:view',
      'admissions:view',
      'admissions:approve',
      'admissions:reject',
      'finance:view',
      'finance:approve',
      'finance:reject',
      'finance:export',
      'examinations:view',
      'examinations:approve',
      'examinations:publish',
      'attendance:view',
      'attendance:approve',
      'attendance:export',
      'hr:view',
      'hr:approve',
      'payroll:view',
      'payroll:approve',
      'library:view',
      'smart_id:view',
    ],
  },
  {
    slug: 'admission_officer',
    name: 'Admission Officer',
    description: 'Manages enquiries, applications, verification, enrollment, and finance handoff.',
    workspaceKey: 'admissions',
    departmentCode: 'admissions',
    grants: [
      'admissions:view',
      'admissions:create',
      'admissions:edit',
      'admissions:archive',
      'admissions:export',
      'admissions:print',
      'core_academics:view',
      'smart_id:view',
    ],
  },
  {
    slug: 'accountant',
    name: 'Accountant',
    description: 'Fee structures, collection, receipts, discounts, refund requests, and reconciliation.',
    workspaceKey: 'finance',
    departmentCode: 'finance',
    grants: [
      'finance:view',
      'finance:create',
      'finance:edit',
      'finance:export',
      'finance:print',
      'online_fees:view',
      'online_fees:create',
      'smart_id:view',
      'admissions:view',
    ],
  },
  {
    slug: 'academic_coordinator',
    name: 'Academic Coordinator',
    description: 'Classes, sections, subjects, teacher allocation, timetable, and academic calendar.',
    workspaceKey: 'academics',
    departmentCode: 'academics',
    grants: [
      'core_academics:*',
      'attendance:view',
      'attendance:export',
      'examinations:view',
      'study_materials:*',
    ],
  },
  {
    slug: 'exam_controller',
    name: 'Exam Controller',
    description: 'Exam scheduling, rooms, seating, hall tickets, invigilation, grading, and result publishing.',
    workspaceKey: 'examinations',
    departmentCode: 'examinations',
    grants: ['examinations:*', 'core_academics:view', 'smart_id:view'],
  },
  {
    slug: 'hr_manager',
    name: 'HR Manager',
    description: 'Staff records, attendance, leave approvals, and duties (isolated from Payroll).',
    workspaceKey: 'hr',
    departmentCode: 'hr',
    grants: [
      'hr:view',
      'hr:create',
      'hr:edit',
      'hr:archive',
      'hr:approve',
      'hr:reject',
      'hr:export',
      'leave_management:*',
    ],
  },
  {
    slug: 'payroll_officer',
    name: 'Payroll Officer',
    description: 'Salary structures, payroll processing, and payslip generation (isolated from HR edits).',
    workspaceKey: 'payroll',
    departmentCode: 'payroll',
    grants: [
      'payroll:view',
      'payroll:create',
      'payroll:edit',
      'payroll:export',
      'payroll:print',
      'hr:view',
    ],
  },
  {
    slug: 'librarian',
    name: 'Librarian',
    description: 'Book catalog, physical copies, issue/return loans, overdue fines, and QR scans.',
    workspaceKey: 'library',
    departmentCode: 'library',
    grants: ['library:*', 'smart_id:view'],
  },
  {
    slug: 'attendance_clerk',
    name: 'Attendance Coordinator',
    description: 'Daily attendance, late entries, correction reviews, and absence reports.',
    workspaceKey: 'attendance',
    departmentCode: 'attendance',
    grants: ['attendance:*', 'core_academics:view', 'smart_id:view'],
  },
  {
    slug: 'receptionist',
    name: 'Receptionist',
    description: 'Front office identity verification and visitor enquiries.',
    workspaceKey: 'reception',
    departmentCode: 'reception',
    grants: ['reception:view', 'reception:create', 'reception:edit', 'admissions:view', 'smart_id:view'],
  },
  {
    slug: 'teacher',
    name: 'Teacher',
    description: 'Assigned classes, timetable, attendance, assignments, marks entry, and personal payslips.',
    workspaceKey: 'teacher',
    departmentCode: 'academics',
    grants: [
      'core_academics:view',
      'attendance:view',
      'attendance:create',
      'examinations:view',
      'examinations:create',
      'examinations:edit',
      'study_materials:view',
      'study_materials:create',
      'study_materials:edit',
      'ai_mcq:view',
      'ai_mcq:create',
      'leave_management:view',
      'leave_management:create',
      'smart_id:view',
    ],
  },
  {
    slug: 'student',
    name: 'Student',
    description: 'Self-service student portal access scoped strictly to own records.',
    workspaceKey: 'student',
    departmentCode: null,
    grants: [
      'student_web_portal:view',
      'core_academics:view',
      'attendance:view',
      'examinations:view',
      'study_materials:view',
      'online_fees:view',
      'online_fees:create',
      'library:view',
      'smart_id:view',
    ],
  },
];

export const ALL_RBAC_MODULES = [...LEGACY_FEATURE_KEYS, ...ERP_MODULE_KEYS, 'rbac', 'audit_logs'] as const;

export function buildCanonicalPermissions(): Array<{
  code: string;
  moduleKey: string;
  action: RbacAction;
  description: string;
  isSensitive: boolean;
}> {
  const rows: Array<{
    code: string;
    moduleKey: string;
    action: RbacAction;
    description: string;
    isSensitive: boolean;
  }> = [];
  for (const moduleKey of ALL_RBAC_MODULES) {
    for (const action of RBAC_ACTIONS) {
      rows.push({
        code: `${moduleKey}:${action}`,
        moduleKey,
        action,
        description: `Allow ${action} on ${moduleKey.replace(/_/g, ' ')} module`,
        isSensitive: SENSITIVE_ACTIONS.has(action),
      });
    }
  }
  return rows;
}

function expandGrants(grants: string[], allCodes: string[]): Set<string> {
  const resolved = new Set<string>();
  for (const grant of grants) {
    if (grant === '*') {
      for (const code of allCodes) resolved.add(code);
    } else if (grant.endsWith(':*')) {
      const prefix = grant.slice(0, -1);
      for (const code of allCodes) {
        if (code.startsWith(prefix)) resolved.add(code);
      }
    } else if (allCodes.includes(grant)) {
      resolved.add(grant);
    }
  }
  return resolved;
}

async function main() {
  const seedDepartments = process.argv.includes('--seed-departments');
  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const perms = buildCanonicalPermissions();
    const codeToId = new Map<string, string>();
    for (const p of perms) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO permissions (code, module_key, action, description, is_sensitive)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE
           SET module_key = EXCLUDED.module_key,
               action = EXCLUDED.action,
               description = EXCLUDED.description,
               is_sensitive = EXCLUDED.is_sensitive
         RETURNING id;`,
        [p.code, p.moduleKey, p.action, p.description, p.isSensitive]
      );
      codeToId.set(p.code, res.rows[0].id);
    }

    const allCodes = Array.from(codeToId.keys());

    for (const roleSeed of SYSTEM_ROLE_SEEDS) {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM roles WHERE institution_id IS NULL AND slug = $1 LIMIT 1;`,
        [roleSeed.slug]
      );
      let roleId: string;
      if (existing.rows.length > 0) {
        roleId = existing.rows[0].id;
        await client.query(
          `UPDATE roles SET name = $1, description = $2, workspace_key = $3, is_system = TRUE, is_active = TRUE, updated_at = NOW()
           WHERE id = $4;`,
          [roleSeed.name, roleSeed.description, roleSeed.workspaceKey, roleId]
        );
      } else {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO roles (institution_id, slug, name, description, workspace_key, is_system, is_active)
           VALUES (NULL, $1, $2, $3, $4, TRUE, TRUE)
           RETURNING id;`,
          [roleSeed.slug, roleSeed.name, roleSeed.description, roleSeed.workspaceKey]
        );
        roleId = inserted.rows[0].id;
      }

      const grantedCodes = expandGrants(roleSeed.grants, allCodes);
      for (const code of grantedCodes) {
        const permId = codeToId.get(code);
        if (!permId) continue;
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id)
           VALUES ($1, $2)
           ON CONFLICT (role_id, permission_id) DO NOTHING;`,
          [roleId, permId]
        );
      }
    }

    if (seedDepartments) {
      const institutions = await client.query<{ id: string }>(`SELECT id FROM institutions;`);
      for (const inst of institutions.rows) {
        for (const dept of DEFAULT_DEPARTMENTS) {
          await client.query(
            `INSERT INTO departments (institution_id, code, name, module_key, is_system, is_active)
             VALUES ($1, $2, $3, $4, TRUE, TRUE)
             ON CONFLICT (institution_id, code) DO NOTHING;`,
            [inst.id, dept.code, dept.name, dept.moduleKey]
          );
        }
      }
    }

    await client.query('COMMIT');
    console.log(`Seeded ${perms.length} permissions and ${SYSTEM_ROLE_SEEDS.length} system roles.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to seed ERP RBAC:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  main();
}
