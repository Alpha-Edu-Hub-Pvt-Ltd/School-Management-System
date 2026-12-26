import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PORTAL_REGISTRY,
  canAccessPortal,
  getPortalByKey,
  getPortalDashboardUrl,
  resolveAuthorizedPortalKeys,
  resolvePostLoginRedirect,
  sanitizeInternalRedirect,
} from '@/lib/auth/portals';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('PORTAL_REGISTRY contains all 12 required Alpha Edu Hub dashboards with unique keys', () => {
  const keys = PORTAL_REGISTRY.map((p) => p.key);
  assert.equal(new Set(keys).size, 12);
  for (const expected of [
    'super-admin',
    'institution-admin',
    'principal',
    'admissions',
    'finance',
    'academics',
    'attendance',
    'examination',
    'hr-payroll',
    'library',
    'student',
    'teacher',
  ]) {
    assert.ok(getPortalByKey(expected), `Missing portal key: ${expected}`);
  }
});

test('sanitizeInternalRedirect blocks open redirects and accepts safe relative paths', () => {
  assert.equal(sanitizeInternalRedirect('/institution/fees'), '/institution/fees');
  assert.equal(sanitizeInternalRedirect('/student/library'), '/student/library');
  assert.equal(sanitizeInternalRedirect('//evil.example.com'), null);
  assert.equal(sanitizeInternalRedirect('https://evil.example.com'), null);
  assert.equal(sanitizeInternalRedirect('javascript:alert(1)'), null);
  assert.equal(sanitizeInternalRedirect('/\\evil.example.com'), null);
  assert.equal(sanitizeInternalRedirect('institution/fees'), null);
  assert.equal(sanitizeInternalRedirect(''), null);
});

test('canAccessPortal enforces role, fail-closed MODULE_REGISTRY flags, and capability RBAC', () => {
  // Institution Admin cannot see disabled ERP modules (library OFF, admissions ON)
  const adminKeys = resolveAuthorizedPortalKeys({
    role: 'institution_admin',
    enabledModules: { admissions: true, finance: true, library: false },
  });
  assert.ok(adminKeys.includes('institution-admin'));
  assert.ok(adminKeys.includes('admissions'));
  assert.ok(adminKeys.includes('finance'));
  assert.ok(!adminKeys.includes('library'));
  assert.ok(!adminKeys.includes('super-admin'));
  assert.ok(!adminKeys.includes('student'));

  // Multi-role Teacher + Librarian sees teacher and library (when enabled), never finance
  const multiKeys = resolveAuthorizedPortalKeys({
    role: 'faculty',
    roleSlugs: ['teacher', 'librarian'],
    erpPermissions: ['library:view'],
    enabledModules: { library: true, finance: true },
  });
  assert.ok(multiKeys.includes('teacher'));
  assert.ok(multiKeys.includes('library'));
  assert.ok(!multiKeys.includes('finance'));

  // Disabled library hides library even from Librarian
  const librarianDisabled = resolveAuthorizedPortalKeys({
    role: 'faculty',
    roleSlugs: ['librarian'],
    erpPermissions: ['library:view'],
    enabledModules: { library: false },
  });
  assert.ok(!librarianDisabled.includes('library'));

  // Payroll-only officer routes to /institution/payroll when hr is OFF and payroll is ON
  const hrPortal = getPortalByKey('hr-payroll')!;
  const payrollCtx = {
    role: 'accountant' as const,
    roleSlugs: ['payroll_officer'],
    erpPermissions: ['payroll:view'],
    enabledModules: { hr: false, payroll: true },
  };
  assert.equal(canAccessPortal(hrPortal, payrollCtx), true);
  assert.equal(getPortalDashboardUrl(hrPortal, payrollCtx), '/institution/payroll');

  // Student portal requires student_web_portal flag explicitly true AND student capability
  assert.deepEqual(
    resolveAuthorizedPortalKeys({
      role: 'student',
      roleSlugs: ['student'],
      erpPermissions: ['student_web_portal:view'],
      enabledModules: { student_web_portal: false },
    }),
    []
  );
  assert.deepEqual(
    resolveAuthorizedPortalKeys({
      role: 'student',
      roleSlugs: ['student'],
      erpPermissions: ['student_web_portal:view'],
      enabledModules: { student_web_portal: true },
    }),
    ['student']
  );

  // Parent has zero web portals
  assert.deepEqual(
    resolveAuthorizedPortalKeys({ role: 'parent', enabledModules: { student_web_portal: true } }),
    []
  );
});

test('resolvePostLoginRedirect honors requested portal only when authorized and falls back safely', () => {
  const allowed = resolvePostLoginRedirect(
    'finance',
    {
      role: 'accountant',
      roleSlugs: ['accountant'],
      erpPermissions: ['finance:view'],
      enabledModules: { finance: true },
    },
    '/institution'
  );
  assert.equal(allowed.redirectUrl, '/institution/fees');
  assert.equal(allowed.workspaceKey, 'finance');
  assert.equal(allowed.portalDenied, false);

  const denied = resolvePostLoginRedirect(
    'super-admin',
    {
      role: 'institution_admin',
      roleSlugs: ['institution_admin'],
      erpPermissions: ['*'],
      enabledModules: { finance: true },
    },
    '/institution'
  );
  assert.equal(denied.redirectUrl, '/institution');
  assert.equal(denied.workspaceKey, null);
  assert.equal(denied.portalDenied, true);
});

test('login, workspace, session, and middleware wire portal security cleanly without bypassing auth', () => {
  const loginApi = read('src/app/api/auth/login/route.ts');
  const sessionApi = read('src/app/api/auth/session/route.ts');
  const workspaceApi = read('src/app/api/auth/workspace/route.ts');
  const middleware = read('src/middleware.ts');
  const portalsPage = read('src/app/portals/page.tsx');

  assert.match(loginApi, /isInstitutionFeatureEnabled\(\s*result\.user\.tenantId,\s*'student_web_portal',\s*false/);
  assert.match(loginApi, /isExplicitWebLogin \? \{\} : \{ token: result\.token, supabaseClaimToken \}/);
  assert.match(sessionApi, /authorizedPortals/);
  assert.match(workspaceApi, /canAccessPortal\(portal, accessCtx\)/);
  assert.match(middleware, /'\/portals\(\.\*\)'/);
  assert.match(middleware, /isStudentWebRoute\(request\) && session\.role !== 'STUDENT'/);
  assert.match(portalsPage, /PortalSelector/);
});
