import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  GET as getPlatformUsers,
  POST as invitePlatformUser,
  PATCH as updatePlatformUser,
} from '@/app/api/platform-users/route';
import { GET as getDashboard } from '@/app/api/dashboard/route';
import { GET as getInstitutions } from '@/app/api/institutions/route';
import { DELETE as deleteInstitution } from '@/app/api/institutions/[id]/route';
import { POST as rotateCredentials } from '@/app/api/institutions/[id]/rotate-credentials/route';
import { GET as getAuditLogs } from '@/app/api/audit-logs/route';
import { GET as getSession } from '@/app/api/auth/session/route';
import { GET as getSubscriptions } from '@/app/api/subscriptions/route';
import { GET as getOnboarding } from '@/app/api/onboarding/route';
import { GET as getSystemHealth } from '@/app/api/system-health/route';
import { GET as getContact } from '@/app/api/contact/route';
import { POST as switchInstitution } from '@/app/api/institution/switch/route';
import { canUseAccount, getPlatformUserAccess } from '@/lib/auth/account-status';
import { createSessionToken } from '@/lib/jwt';
import { invalidateCacheAsync } from '@/lib/cache';
import { resetMemoryRevocationStore } from '@/lib/session-revocation';
import { getToolsForRole, executeTool } from '@/ai/tools';
import { InsightService } from '@/ai/insights/insight.service';
import { buildAIDashboardContext } from '@/ai/core/context';
import { PLATFORM_PERMISSIONS } from '@/lib/auth/platform-users';

const ROOT_EMAIL = 'anupamyadav6477@gmail.com';
const OPS_EMAIL = 'ops@alphaeduhub.com';
const OPS_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ROOT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INST_ID = '11111111-1111-4111-8111-111111111111';

interface MockPlatformRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  avatar_initials: string;
  access_scope: string | null;
  permissions: string[];
  status: string;
  last_active: string | null;
  invited_by_email: string | null;
  invited_at: string | null;
  permissions_initialized_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MockAuditRow {
  id: string;
  actor_name: string;
  actor_email: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string;
  severity: string;
}

function setupEnv(t: TestContext) {
  const prevRoot = process.env.ROOT_OWNER_EMAIL;
  const prevAllow = process.env.SUPERADMIN_GOOGLE_EMAILS;
  const prevRefresh = process.env.AUTH_REFRESH_TOKENS_ENABLED;
  const prevRedis = process.env.REDIS_URL;
  const prevJwt = process.env.JWT_SECRET;

  process.env.ROOT_OWNER_EMAIL = ROOT_EMAIL;
  process.env.SUPERADMIN_GOOGLE_EMAILS = `${ROOT_EMAIL},${OPS_EMAIL},auditor@alphaeduhub.com,newbie@alphaeduhub.com`;
  process.env.AUTH_REFRESH_TOKENS_ENABLED = 'false';
  process.env.JWT_SECRET = 'test-jwt-secret-for-issue-96-platform-users-suite';
  delete process.env.REDIS_URL;

  resetMemoryRevocationStore();

  t.after(() => {
    if (prevRoot === undefined) delete process.env.ROOT_OWNER_EMAIL;
    else process.env.ROOT_OWNER_EMAIL = prevRoot;
    if (prevAllow === undefined) delete process.env.SUPERADMIN_GOOGLE_EMAILS;
    else process.env.SUPERADMIN_GOOGLE_EMAILS = prevAllow;
    if (prevRefresh === undefined) delete process.env.AUTH_REFRESH_TOKENS_ENABLED;
    else process.env.AUTH_REFRESH_TOKENS_ENABLED = prevRefresh;
    if (prevRedis === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = prevRedis;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
    resetMemoryRevocationStore();
  });
}

function installMockPool(
  t: TestContext,
  initialRows: MockPlatformRow[],
  options?: { failPlatformQueries?: boolean; simulateConcurrentDuplicate?: boolean }
) {
  const rows = initialRows.map((r) => ({ ...r, permissions: [...r.permissions] }));
  const audits: MockAuditRow[] = [];
  const executedSql: string[] = [];

  const handleQuery = async (sqlText: string, params: unknown[] = []) => {
    const sql = String(sqlText);
    executedSql.push(sql);

    if (options?.failPlatformQueries && sql.includes('FROM platform_users')) {
      throw new Error('simulated database outage');
    }

    if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }

    // Platform user live access check
    if (sql.includes('SELECT id, email, status, permissions') && sql.includes('FROM platform_users')) {
      const idParam = String(params[0] ?? '');
      const emailParam = String(params[1] ?? '').toLowerCase();
      const match = rows.find(
        (r) => r.id === idParam || (emailParam && r.email.toLowerCase().trim() === emailParam)
      );
      return { rows: match ? [{ ...match }] : [], rowCount: match ? 1 : 0 };
    }

    // GET list platform_users
    if (sql.includes('FROM platform_users') && sql.includes('ORDER BY created_at')) {
      return { rows: rows.map((r) => ({ ...r })), rowCount: rows.length };
    }

    // Duplicate check
    if (sql.includes('SELECT id FROM platform_users WHERE LOWER(TRIM(email)) = $1')) {
      const email = String(params[0] ?? '').toLowerCase().trim();
      const match = rows.find((r) => r.email.toLowerCase().trim() === email);
      return { rows: match ? [{ id: match.id }] : [], rowCount: match ? 1 : 0 };
    }

    // SELECT ... FOR UPDATE on PATCH
    if (sql.includes('FROM platform_users') && sql.includes('FOR UPDATE')) {
      const id = String(params[0] ?? '');
      const match = rows.find((r) => r.id === id);
      return { rows: match ? [{ ...match }] : [], rowCount: match ? 1 : 0 };
    }

    // INSERT platform_users
    if (sql.includes('INSERT INTO platform_users')) {
      const email = String(params[2] ?? '').toLowerCase().trim();
      if (
        options?.simulateConcurrentDuplicate ||
        rows.some((r) => r.email.toLowerCase().trim() === email)
      ) {
        const err = new Error('duplicate key value violates unique constraint') as any;
        err.code = '23505';
        throw err;
      }
      const newRow: MockPlatformRow = {
        id: String(params[0]),
        full_name: String(params[1]),
        email,
        role: String(params[3]),
        avatar_initials: String(params[4]),
        access_scope: String(params[5]),
        permissions: JSON.parse(String(params[6] || '[]')),
        status: 'invited',
        last_active: null,
        invited_by_email: String(params[7]),
        invited_at: new Date().toISOString(),
        permissions_initialized_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      rows.push(newRow);
      return { rows: [{ ...newRow }], rowCount: 1 };
    }

    // UPDATE platform_users
    if (sql.includes('UPDATE platform_users')) {
      const id = String(params[0]);
      const target = rows.find((r) => r.id === id);
      if (!target) return { rows: [], rowCount: 0 };
      target.role = String(params[1]);
      target.status = String(params[2]);
      target.permissions = JSON.parse(String(params[3] || '[]'));
      target.access_scope = String(params[4]);
      target.permissions_initialized_at = target.permissions_initialized_at || new Date().toISOString();
      target.updated_at = new Date().toISOString();
      return { rows: [{ ...target }], rowCount: 1 };
    }

    // INSERT audit_logs
    if (sql.includes('INSERT INTO audit_logs')) {
      const row: MockAuditRow = {
        id: String(params[0]),
        actor_name: String(params[1]),
        actor_email: String(params[2]),
        action: String(params[3]),
        entity: String(params[4]),
        entity_id: params[5] ? String(params[5]) : null,
        details: String(params[6]),
        severity: String(params[7]),
      };
      audits.push(row);
      return { rows: [row], rowCount: 1 };
    }

    // Dashboard queries
    if (sql.includes('FROM institutions;') && sql.includes('total_revenue')) {
      return {
        rows: [{
          total_count: '5',
          active_count: '4',
          pending_count: '1',
          total_students: '1200',
          total_staff: '80',
          total_revenue: '50000',
        }],
        rowCount: 1,
      };
    }
    if (sql.includes('WITH months AS')) {
      return {
        rows: [{
          id: 1,
          month_label: 'Jan',
          month_index: 1,
          year: 2027,
          active_institutions: 4,
          total_students: 1200,
          monthly_revenue: 50000,
        }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM institutions') && sql.includes('LIMIT 10')) {
      return {
        rows: [{ id: INST_ID, name: 'Demo School', status: 'active', monthly_fee: 10000 }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM platform_activities')) {
      return {
        rows: [{ id: 'act-1', type: 'security', title: 'Audit event', description: 'ok', color: 'sky', created_at: new Date().toISOString() }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM platform_system_health')) {
      return {
        rows: [{ id: 'sh-1', service_name: 'Postgres', status: 'healthy', latency_ms: 12, uptime_percentage: 99.9, last_checked: new Date().toISOString() }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM subscription_plans')) {
      return {
        rows: [{ id: 'plan-1', name: 'Pro', monthly_price: 10000, student_limit: 500, staff_limit: 50, is_active: true }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM institutions') && sql.includes('WHERE id = $1')) {
      return {
        rows: [{ id: INST_ID, name: 'Demo School', slug: 'demo-school', domain: null, status: 'active' }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM audit_logs')) {
      return { rows: [], rowCount: 0 };
    }
    if (sql.includes('SELECT COUNT(*)::int AS cnt FROM institutions')) {
      return { rows: [{ cnt: 4 }], rowCount: 1 };
    }
    if (sql.includes('FROM institution_contact_inquiries') || sql.includes('CREATE TABLE IF NOT EXISTS')) {
      return { rows: [], rowCount: 0 };
    }

    return { rows: [], rowCount: 0 };
  };

  const fakePool = {
    query: handleQuery,
    connect: async () => ({
      query: handleQuery,
      release: () => {},
    }),
  };

  const g = globalThis as any;
  const prevPool = g.__supabaseDbPool;
  g.__supabaseDbPool = fakePool;
  t.after(() => {
    g.__supabaseDbPool = prevPool;
  });

  return { rows, audits, executedSql };
}

async function makeToken(opts: { sub: string; email: string; role?: string; name?: string }) {
  return createSessionToken({
    sub: opts.sub,
    tenantId: null,
    role: (opts.role || 'SUPER_ADMIN') as any,
    email: opts.email,
    firstName: opts.name || 'Test',
    lastName: 'Admin',
    mustChangePassword: false,
  }, '1h');
}

function makeRequest(url: string, token?: string, init?: RequestInit): Request {
  const headers = new Headers(init?.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return new Request(url, { ...init, headers });
}

function baseRows(): MockPlatformRow[] {
  return [
    {
      id: ROOT_ID,
      full_name: 'Root Owner',
      email: ROOT_EMAIL,
      role: 'super_admin',
      avatar_initials: 'RO',
      access_scope: 'Full Access (All Tenants & Infrastructure)',
      permissions: [...PLATFORM_PERMISSIONS],
      status: 'active',
      last_active: new Date().toISOString(),
      invited_by_email: null,
      invited_at: null,
      permissions_initialized_at: new Date().toISOString(),
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: OPS_ID,
      full_name: 'Ops Admin',
      email: OPS_EMAIL,
      role: 'admin',
      avatar_initials: 'OA',
      access_scope: 'Tenant Provisioning & Support',
      permissions: ['institutions:manage', 'audit:read'],
      status: 'active',
      last_active: new Date().toISOString(),
      invited_by_email: ROOT_EMAIL,
      invited_at: '2026-01-02T00:00:00.000Z',
      permissions_initialized_at: '2026-01-02T00:00:00.000Z',
      created_at: '2026-01-02T00:00:00.000Z',
      updated_at: '2026-01-02T00:00:00.000Z',
    },
  ];
}

test('platform-users API enforces Root Owner only (401 unauth, 403 non-root)', async (t) => {
  setupEnv(t);
  installMockPool(t, baseRows());
  const opsToken = await makeToken({ sub: OPS_ID, email: OPS_EMAIL });

  assert.equal((await getPlatformUsers(makeRequest('http://localhost/api/platform-users'))).status, 401);
  assert.equal((await getPlatformUsers(makeRequest('http://localhost/api/platform-users', opsToken))).status, 403);
  assert.equal(
    (await invitePlatformUser(makeRequest('http://localhost/api/platform-users', opsToken, {
      method: 'POST',
      body: JSON.stringify({ fullName: 'X Y', email: 'newbie@alphaeduhub.com', role: 'auditor', permissions: ['audit:read'] }),
    }))).status,
    403
  );
  assert.equal(
    (await updatePlatformUser(makeRequest('http://localhost/api/platform-users', opsToken, {
      method: 'PATCH',
      body: JSON.stringify({ id: OPS_ID, permissions: ['payments:manage'] }),
    }))).status,
    403
  );
});

test('Root Owner invite persists explicit permissions as invited, rejects escalation, duplicates, and Root modification', async (t) => {
  setupEnv(t);
  const db = installMockPool(t, baseRows());
  const rootToken = await makeToken({ sub: ROOT_ID, email: ROOT_EMAIL, name: 'Root' });

  // Missing explicit permissions -> 400
  const missingPerms = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({ fullName: 'No Perms', email: 'noperms@alphaeduhub.com', role: 'super_admin' }),
  }));
  assert.equal(missingPerms.status, 400);

  // Unknown wildcard permission -> 400
  const wildcard = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({ fullName: 'Wild Card', email: 'wild@alphaeduhub.com', role: 'super_admin', permissions: ['*'] }),
  }));
  assert.equal(wildcard.status, 400);

  // Root owner email invite -> 403
  const rootInvite = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({ fullName: 'Spoof Root', email: ROOT_EMAIL.toUpperCase(), role: 'auditor', permissions: [] }),
  }));
  assert.equal(rootInvite.status, 403);

  // Valid invite with explicit least-privilege permissions
  const createdRes = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'New Auditor',
      email: 'AUDITOR@alphaeduhub.com',
      role: 'auditor',
      permissions: ['audit:read'],
    }),
  }));
  assert.equal(createdRes.status, 201);
  const created = await createdRes.json();
  assert.equal(created.emailSent, false);
  assert.equal(created.user.status, 'invited');
  assert.deepEqual(created.user.permissions, ['audit:read']);
  assert.equal(created.user.password, undefined);
  assert.equal(created.user.token, undefined);
  assert.match(created.message, /No email was sent automatically/i);
  assert.ok(db.audits.some((a) => a.action === 'PLATFORM_USER_INVITED' && a.actor_email === ROOT_EMAIL));

  // Duplicate email (case-insensitive) -> 409
  const dupRes = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Dup Auditor',
      email: 'auditor@alphaeduhub.com',
      role: 'auditor',
      permissions: ['audit:read'],
    }),
  }));
  assert.equal(dupRes.status, 409);

  // Root Owner account cannot be suspended or demoted via PATCH
  const rootPatch = await updatePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'PATCH',
    body: JSON.stringify({ id: ROOT_ID, status: 'suspended', permissions: [] }),
  }));
  assert.equal(rootPatch.status, 403);
});

test('Concurrent unique violation (23505) returns 409 without exposing raw DB error', async (t) => {
  setupEnv(t);
  installMockPool(t, baseRows(), { simulateConcurrentDuplicate: true });
  const rootToken = await makeToken({ sub: ROOT_ID, email: ROOT_EMAIL });

  const res = await invitePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Race User',
      email: 'race@alphaeduhub.com',
      role: 'auditor',
      permissions: ['audit:read'],
    }),
  }));
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.doesNotMatch(body.error, /constraint|23505/i);
});

test('Institution deletion and credential rotation are restricted to Root Owners even with all 5 permissions', async (t) => {
  setupEnv(t);
  const rows = baseRows();
  rows[1].permissions = [...PLATFORM_PERMISSIONS];
  installMockPool(t, rows);

  const nonRootAllPermsToken = await makeToken({ sub: OPS_ID, email: OPS_EMAIL });
  const params = { params: Promise.resolve({ id: INST_ID }) };

  const delRes = await deleteInstitution(
    makeRequest(`http://localhost/api/institutions/${INST_ID}`, nonRootAllPermsToken, { method: 'DELETE' }),
    params
  );
  assert.equal(delRes.status, 403);

  const rotRes = await rotateCredentials(
    makeRequest(`http://localhost/api/institutions/${INST_ID}/rotate-credentials`, nonRootAllPermsToken, { method: 'POST' }),
    params
  );
  assert.equal(rotRes.status, 403);
});

test('Revoked permissions take effect immediately on existing JWT and session revocation rejects suspended account', async (t) => {
  setupEnv(t);
  const db = installMockPool(t, baseRows());
  const rootToken = await makeToken({ sub: ROOT_ID, email: ROOT_EMAIL });
  const opsToken = await makeToken({ sub: OPS_ID, email: OPS_EMAIL });

  // Initially allowed on institutions + switch + audit-logs
  assert.equal((await getInstitutions(makeRequest('http://localhost/api/institutions?refresh=1', opsToken))).status, 200);
  assert.equal((await getAuditLogs(makeRequest('http://localhost/api/audit-logs', opsToken))).status, 200);
  assert.equal((await getSystemHealth(makeRequest('http://localhost/api/system-health', opsToken))).status, 200);
  // Missing payments/onboarding/support -> 403
  assert.equal((await getSubscriptions(makeRequest('http://localhost/api/subscriptions', opsToken))).status, 403);
  assert.equal((await getOnboarding(makeRequest('http://localhost/api/onboarding', opsToken))).status, 403);
  assert.equal((await getContact(makeRequest('http://localhost/api/contact', opsToken))).status, 403);

  // /api/auth/session reflects live scoped permissions (not ROLE_PERMISSIONS.super_admin)
  const sessBefore = await (await getSession(makeRequest('http://localhost/api/auth/session', opsToken))).json();
  assert.deepEqual(sessBefore.permissions, ['institutions:manage', 'audit:read']);
  assert.equal(sessBefore.user.isRootOwner, false);

  // Revoke institutions:manage (keep only audit:read)
  const revokeRes = await updatePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'PATCH',
    body: JSON.stringify({ id: OPS_ID, permissions: ['audit:read'] }),
  }));
  assert.equal(revokeRes.status, 200);
  const revokeBody = await revokeRes.json();
  assert.equal(revokeBody.sessionRevoked, true);
  assert.ok(db.audits.some((a) => a.action === 'PLATFORM_USER_PERMISSIONS_UPDATED' && a.entity_id === OPS_ID));

  // Existing token issued BEFORE revocation is now rejected (401 revoked)
  assert.equal((await getInstitutions(makeRequest('http://localhost/api/institutions?refresh=1', opsToken))).status, 401);

  // Even a BRAND NEW token issued AFTER revocation cannot bypass missing permission (403)
  await new Promise((r) => setTimeout(r, 15));
  const freshOpsToken = await makeToken({ sub: OPS_ID, email: OPS_EMAIL });
  assert.equal((await getInstitutions(makeRequest('http://localhost/api/institutions?refresh=1', freshOpsToken))).status, 403);
  assert.equal(
    (await switchInstitution(makeRequest('http://localhost/api/institution/switch', freshOpsToken, {
      method: 'POST',
      body: JSON.stringify({ institutionId: INST_ID }),
    }))).status,
    403
  );
  assert.equal((await getAuditLogs(makeRequest('http://localhost/api/audit-logs', freshOpsToken))).status, 200);

  // Suspend user -> even fresh token rejected (401) and canUseAccount returns false
  const suspendRes = await updatePlatformUser(makeRequest('http://localhost/api/platform-users', rootToken, {
    method: 'PATCH',
    body: JSON.stringify({ id: OPS_ID, status: 'suspended' }),
  }));
  assert.equal(suspendRes.status, 200);
  assert.ok(db.audits.some((a) => a.action === 'PLATFORM_USER_STATUS_UPDATED' && a.entity_id === OPS_ID));

  assert.equal(await canUseAccount(OPS_ID, 'SUPER_ADMIN', null, OPS_EMAIL), false);
  await new Promise((r) => setTimeout(r, 15));
  const postSuspendToken = await makeToken({ sub: OPS_ID, email: OPS_EMAIL });
  assert.equal((await getAuditLogs(makeRequest('http://localhost/api/audit-logs', postSuspendToken))).status, 401);
});

test('Dashboard filters sections and isolates cache strictly by assigned permissions', async (t) => {
  setupEnv(t);
  await invalidateCacheAsync('api_dashboard_payload:');

  const rows = baseRows();
  rows.push({
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    full_name: 'Audit Only',
    email: 'auditor@alphaeduhub.com',
    role: 'auditor',
    avatar_initials: 'AO',
    access_scope: 'Audit Trail Only',
    permissions: ['audit:read'],
    status: 'active',
    last_active: new Date().toISOString(),
    invited_by_email: ROOT_EMAIL,
    invited_at: new Date().toISOString(),
    permissions_initialized_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  const db = installMockPool(t, rows);
  const rootToken = await makeToken({ sub: ROOT_ID, email: ROOT_EMAIL });
  const auditorToken = await makeToken({ sub: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'auditor@alphaeduhub.com' });

  // Root populates root cache first
  const rootDash = await (await getDashboard(makeRequest('http://localhost/api/dashboard', rootToken))).json();
  assert.equal(rootDash.data.summary.totalInstitutions, 5);
  assert.equal(rootDash.data.summary.monthlyRevenue, 50000);
  assert.equal(rootDash.data.recentInstitutions.length, 1);

  db.executedSql.length = 0;

  // Auditor MUST NOT hit root cache or see institutions/revenue/plans/pending count
  const auditDashRes = await getDashboard(makeRequest('http://localhost/api/dashboard', auditorToken));
  assert.equal(auditDashRes.status, 200);
  const auditDash = await auditDashRes.json();
  assert.equal(auditDash.data.summary.totalInstitutions, 0);
  assert.equal(auditDash.data.summary.monthlyRevenue, 0);
  assert.equal(auditDash.data.summary.pendingApprovalsCount, 0);
  assert.equal(auditDash.data.summary.institutionsTrend, 'Restricted');
  assert.equal(auditDash.data.summary.monthlyRevenueFormatted, 'Restricted');
  assert.deepEqual(auditDash.data.recentInstitutions, []);
  assert.deepEqual(auditDash.data.subscriptionPlans, []);
  assert.deepEqual(auditDash.data.growthHistory, []);
  assert.equal(auditDash.data.recentActivities.length, 1);
  assert.equal(auditDash.data.systemHealth.length, 1);
  assert.ok(!db.executedSql.some((s) => s.includes('FROM institutions')));

  // Zero-permission non-root user -> 403
  db.rows[2].permissions = [];
  assert.equal((await getDashboard(makeRequest('http://localhost/api/dashboard', auditorToken))).status, 403);
});

test('Non-root fails closed on DB outage while Root Owner retains access', async (t) => {
  setupEnv(t);
  installMockPool(t, baseRows(), { failPlatformQueries: true });

  const opsAccess = await getPlatformUserAccess(OPS_ID, OPS_EMAIL);
  assert.equal(opsAccess.allowed, false);
  assert.deepEqual(opsAccess.permissions, []);

  const rootAccess = await getPlatformUserAccess(ROOT_ID, ROOT_EMAIL);
  assert.equal(rootAccess.allowed, true);
  assert.equal(rootAccess.isRootOwner, true);
  assert.deepEqual(rootAccess.permissions, [...PLATFORM_PERMISSIONS]);
});

test('AI tools, context, and insights enforce platform permissions for non-root SUPER_ADMIN', async (t) => {
  setupEnv(t);
  installMockPool(t, baseRows());

  const auditOnlyCtx = {
    userId: OPS_ID,
    tenantId: null,
    role: 'SUPER_ADMIN',
    email: OPS_EMAIL,
    permissions: ['audit:read'],
    isRootOwner: false,
  };

  const visibleTools = getToolsForRole('SUPER_ADMIN', auditOnlyCtx).map((tool) => tool.name);
  assert.ok(visibleTools.includes('getTenantActivity'));
  assert.ok(!visibleTools.includes('getTenantStatistics'));
  assert.ok(!visibleTools.includes('getPlatformRevenueStatistics'));
  assert.ok(!visibleTools.includes('getPlatformUserStatistics'));

  const blocked = await executeTool('getPlatformRevenueStatistics', {}, auditOnlyCtx);
  assert.equal(blocked.success, false);
  assert.match(blocked.error || '', /permission/i);

  const rootOnlyBlocked = await executeTool('getPlatformUserStatistics', {}, {
    ...auditOnlyCtx,
    permissions: [...PLATFORM_PERMISSIONS],
  });
  assert.equal(rootOnlyBlocked.success, false);

  const allowed = await executeTool('getTenantActivity', {}, auditOnlyCtx);
  assert.equal(allowed.success, true);

  const insights = await InsightService.getProactiveInsights(auditOnlyCtx);
  assert.deepEqual(insights, []);

  const aiCtx = await buildAIDashboardContext(auditOnlyCtx);
  assert.equal(aiCtx.superAdmin, undefined);
});

test('Migration 020 prevents rerun permission restoration and avoids auto-granting legacy super_admin permissions', () => {
  const migrationPath = path.join(process.cwd(), 'prisma/operational/020_platform_users_persistence.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.match(sql, /RAISE EXCEPTION/);
  assert.match(sql, /idx_platform_users_email_lower/);
  assert.match(sql, /permissions_initialized_at IS NULL/);
  assert.match(sql, /LOWER\(TRIM\(COALESCE\(role, ''\)\)\) IN \('admin', 'support_lead', 'auditor'\)/);
  assert.doesNotMatch(sql, /WHEN 'super_admin' THEN '\[/);
});
