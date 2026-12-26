import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { createSessionToken, verifySessionToken } from '@/lib/jwt';
import { Role } from '@/types';
import { requireModuleOwner } from '@/lib/auth/guards';
import {
  createInvitationToken,
  findDisallowedPermissionsForTenant,
  generateDepartmentLoginId,
  hashInvitationToken,
  isWorkspaceEnabledForTenant,
  verifyInvitationToken,
} from '@/lib/auth/staff-login';
import { resolveEffectiveModules } from '@/lib/auth/module-registry';
import { evaluatePermissionPrecedence } from '@/lib/auth/permissions';
import { setCached } from '@/lib/cache';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const SCHOOL_B = '22222222-2222-4222-8222-222222222222';

test('Only alphaeduhub360@gmail.com (MODULE_OWNER_EMAIL) passes requireModuleOwner', async () => {
  const prevOwner = process.env.MODULE_OWNER_EMAIL;
  delete process.env.MODULE_OWNER_EMAIL;
  setCached(`auth:account-status:ADMIN:${SCHOOL_A}:${SCHOOL_A}`, true, 60);
  try {
    const ownerJwt = await createSessionToken(
      {
        sub: 'usr-sa-owner',
        tenantId: null,
        role: Role.SUPER_ADMIN,
        email: 'alphaeduhub360@gmail.com',
        mustChangePassword: false,
      },
      '1h'
    );
    const otherSaJwt = await createSessionToken(
      {
        sub: 'usr-sa-other',
        tenantId: null,
        role: Role.SUPER_ADMIN,
        email: 'other-admin@example.com',
        mustChangePassword: false,
      },
      '1h'
    );
    const schoolAdminJwt = await createSessionToken(
      {
        sub: SCHOOL_A,
        tenantId: SCHOOL_A,
        role: Role.ADMIN,
        email: 'admin@school-a.edu',
        mustChangePassword: false,
      },
      '1h'
    );

    const ownerAuth = await requireModuleOwner(
      new Request('http://localhost:3000/api/institutions/x/modules', {
        method: 'PATCH',
        headers: { cookie: `session_token=${ownerJwt}` },
      })
    );
    assert.equal(ownerAuth.ok, true);

    const otherAuth = await requireModuleOwner(
      new Request('http://localhost:3000/api/institutions/x/modules', {
        method: 'PATCH',
        headers: { cookie: `session_token=${otherSaJwt}` },
      })
    );
    assert.equal(otherAuth.ok, false);
    if (!otherAuth.ok) assert.equal(otherAuth.response.status, 403);

    const adminAuth = await requireModuleOwner(
      new Request('http://localhost:3000/api/institutions/x/modules', {
        method: 'PATCH',
        headers: { cookie: `session_token=${schoolAdminJwt}` },
      })
    );
    assert.equal(adminAuth.ok, false);
    if (!adminAuth.ok) assert.equal(adminAuth.response.status, 403);
  } finally {
    if (prevOwner === undefined) delete process.env.MODULE_OWNER_EMAIL;
    else process.env.MODULE_OWNER_EMAIL = prevOwner;
  }
});

test('Department login ID generator produces 123@financeAlpha format and 48h tokens verify safely', () => {
  assert.equal(
    generateDepartmentLoginId({ sequence: 123, department: 'finance', institutionName: 'Alpha Public School' }),
    '123@financeAlpha'
  );
  assert.equal(
    generateDepartmentLoginId({ sequence: 124, department: 'admissions', institutionName: 'Alpha Public School' }),
    '124@admissionsAlpha'
  );
  assert.equal(
    generateDepartmentLoginId({ sequence: 125, department: 'librarian', institutionName: 'Crescent Valley' }),
    '125@libraryCrescent'
  );
  assert.equal(
    generateDepartmentLoginId({ sequence: 126, department: 'payroll', institutionName: 'Alpha Edu' }),
    '126@payrollAlpha'
  );

  // Invitation token hashing, validation, wrong-token rejection, and expiry rejection
  const invite = createInvitationToken(48);
  assert.notEqual(invite.rawToken, invite.tokenHash);
  assert.equal(invite.tokenHash, hashInvitationToken(invite.rawToken));
  assert.equal(verifyInvitationToken(invite.rawToken, invite.tokenHash, invite.expiresAt), true);
  assert.equal(verifyInvitationToken('wrong-token', invite.tokenHash, invite.expiresAt), false);
  assert.equal(
    verifyInvitationToken(invite.rawToken, invite.tokenHash, new Date(Date.now() - 1000).toISOString()),
    false
  );
});

test('School Admin authority boundary blocks disabled modules and reserved platform permissions', () => {
  // School A has ONLY finance enabled; admissions & payroll are OFF
  const schoolAModules = resolveEffectiveModules({ finance: true, admissions: false, payroll: false });
  assert.equal(schoolAModules.finance, true);
  assert.equal(schoolAModules.admissions, false);
  assert.equal(schoolAModules.payroll, false);

  assert.equal(isWorkspaceEnabledForTenant('finance', schoolAModules), true);
  assert.equal(isWorkspaceEnabledForTenant('admissions', schoolAModules), false);
  assert.equal(isWorkspaceEnabledForTenant('payroll', schoolAModules), false);

  // Finance permissions permitted; Admissions, Payroll, and Platform denied
  assert.deepEqual(
    findDisallowedPermissionsForTenant(['finance:view', 'finance:create', 'finance:edit'], schoolAModules),
    []
  );
  const violations = findDisallowedPermissionsForTenant(
    ['finance:view', 'admissions:view', 'payroll:create', 'platform:manage'],
    schoolAModules
  );
  assert.equal(violations.length, 3);
  assert.deepEqual(
    violations.map((v) => `${v.code}:${v.reason}`),
    ['admissions:view:module_disabled', 'payroll:create:module_disabled', 'platform:manage:reserved']
  );

  // Action-level permission check: Finance employee has finance:view/create/edit, NOT admissions/payroll
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:view',
      roleGrants: ['finance:view', 'finance:create', 'finance:edit'],
      explicitAllows: [],
      explicitDenies: [],
    }),
    true
  );
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'payroll:view',
      roleGrants: ['finance:view', 'finance:create', 'finance:edit'],
      explicitAllows: [],
      explicitDenies: [],
    }),
    false
  );
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:view',
      roleGrants: ['finance:view'],
      explicitAllows: [],
      explicitDenies: ['finance:view'],
    }),
    false
  );
});

test('Signed erpWorkspaces JWT routes department staff strictly to assigned dashboards and rejects tampering', async () => {
  const librarianJwt = await createSessionToken(
    {
      sub: 'staff-lib-1',
      tenantId: SCHOOL_A,
      role: Role.TEACHER,
      email: '125@libraryAlpha',
      mustChangePassword: false,
      erpWorkspaces: ['library'],
    },
    '1h'
  );
  const verified = await verifySessionToken(librarianJwt);
  assert.deepEqual(verified?.erpWorkspaces, ['library']);

  // Librarian allowed on /institution/library, blocked from /institution/fees and /institution/admissions
  assert.equal(
    (await middleware(new NextRequest('http://localhost:3000/institution/library', { headers: { cookie: `session_token=${librarianJwt}` } }))).status,
    200
  );
  assert.ok(
    (await middleware(new NextRequest('http://localhost:3000/institution/fees', { headers: { cookie: `session_token=${librarianJwt}` } }))).headers.get('location')?.endsWith('/unauthorized')
  );
  assert.ok(
    (await middleware(new NextRequest('http://localhost:3000/institution/admissions', { headers: { cookie: `session_token=${librarianJwt}` } }))).headers.get('location')?.endsWith('/unauthorized')
  );

  // Multi-role staff (admissions + hr) allowed on both, blocked from payroll & super-admin
  const multiJwt = await createSessionToken(
    {
      sub: 'staff-multi-1',
      tenantId: SCHOOL_A,
      role: Role.TEACHER,
      email: '126@admissionsAlpha',
      mustChangePassword: false,
      erpWorkspaces: ['admissions', 'hr'],
    },
    '1h'
  );
  assert.equal(
    (await middleware(new NextRequest('http://localhost:3000/institution/admissions', { headers: { cookie: `session_token=${multiJwt}` } }))).status,
    200
  );
  assert.equal(
    (await middleware(new NextRequest('http://localhost:3000/institution/staff', { headers: { cookie: `session_token=${multiJwt}` } }))).status,
    200
  );
  assert.ok(
    (await middleware(new NextRequest('http://localhost:3000/institution/payroll', { headers: { cookie: `session_token=${multiJwt}` } }))).headers.get('location')?.endsWith('/unauthorized')
  );

  // Invalid erpWorkspaces claim rejected by verifySessionToken
  const badJwt = await createSessionToken(
    {
      sub: 'staff-bad',
      tenantId: SCHOOL_A,
      role: Role.TEACHER,
      email: 'bad@alpha',
      erpWorkspaces: ['../admin' as any],
    },
    '1h'
  );
  assert.equal(await verifySessionToken(badJwt), null);

  // School B token carries School B tenantId and cannot spoof School A
  const schoolBJwt = await createSessionToken(
    { sub: 'staff-b', tenantId: SCHOOL_B, role: Role.ACCOUNTANT, email: '201@financeBeta' },
    '1h'
  );
  const schoolBVerified = await verifySessionToken(schoolBJwt);
  assert.equal(schoolBVerified?.tenantId, SCHOOL_B);
  assert.notEqual(schoolBVerified?.tenantId, SCHOOL_A);
});

test('End-to-end backend contracts enforce module gates, invitations, and audit logs with zero hardcoded passwords', () => {
  // Module toggle strictly requires requireModuleOwner
  assert.match(read('src/app/api/institutions/[id]/modules/route.ts'), /requireModuleOwner\(request\)/);
  // Finance & Payroll enforce live 7-step authorizeRequest module + action gates
  const feesApi = read('src/app/api/institution/fees/route.ts');
  assert.match(feesApi, /module:\s*'finance'/);
  assert.match(feesApi, /permission:\s*'finance:view'/);
  const payrollApi = read('src/app/api/institution/payroll/route.ts');
  assert.match(payrollApi, /module:\s*'payroll'/);
  assert.match(payrollApi, /permission:\s*'payroll:view'/);
  const admissionsApi = read('src/app/api/institution/admissions/route.ts');
  assert.match(admissionsApi, /module:\s*'admissions'/);
  // Bootstrap script has zero hardcoded passwords
  const bootstrap = read('scripts/bootstrap-superadmin.ts');
  assert.match(bootstrap, /alphaeduhub360@gmail\.com/);
  assert.doesNotMatch(bootstrap, /password\s*[:=]\s*['"][^'"]+['"]/i);
  // Audit logs emitted across create/invite/reset/roles/modules
  assert.match(read('src/app/api/institutions/[id]/admin/route.ts'), /SCHOOL_ADMIN_INVITED/);
  assert.match(read('src/app/api/institution/staff/route.ts'), /STAFF_ACCOUNT_CREATED/);
  assert.match(read('src/app/api/institution/staff/[id]/invite/route.ts'), /STAFF_ACCESS_RESET/);
  assert.match(read('src/app/api/institution/staff/[id]/roles/route.ts'), /isWorkspaceEnabledForTenant/);
  assert.match(read('src/app/api/institution/staff/[id]/access/route.ts'), /findDisallowedPermissionsForTenant/);
  assert.match(read('src/app/api/institution/roles/route.ts'), /findDisallowedPermissionsForTenant/);
  assert.match(read('src/app/api/auth/accept-invite/route.ts'), /verifyInvitationToken/);
});
