import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PORTAL_REGISTRY } from '@/lib/auth/portals';
import { DEMO_PORTAL_DATA, DEMO_SCHOOL_MODULES, DEMO_SMART_ID_SCOPES } from '@/data/demo-portals';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('every portal in PORTAL_REGISTRY has a complete interactive demo dataset', () => {
  assert.equal(PORTAL_REGISTRY.length, 12);
  for (const portal of PORTAL_REGISTRY) {
    const data = DEMO_PORTAL_DATA[portal.key];
    assert.ok(data, `Missing demo data for portal: ${portal.key}`);
    assert.equal(data.key, portal.key);
    assert.ok(data.workspaceTitle.length > 0);
    assert.ok(data.metrics.length >= 4, `Expected >= 4 KPI metrics for ${portal.key}`);
    assert.ok(data.bars.length >= 4, `Expected >= 4 chart bars for ${portal.key}`);
    assert.ok(data.rows.length >= 4, `Expected >= 4 table rows for ${portal.key}`);
    assert.ok(data.highlights.length >= 3, `Expected >= 3 highlights for ${portal.key}`);
  }
  assert.ok(DEMO_SCHOOL_MODULES.length >= 10);
  assert.ok(DEMO_SMART_ID_SCOPES.teacher && DEMO_SMART_ID_SCOPES.accountant && DEMO_SMART_ID_SCOPES.librarian);
});

test('demo sandbox files never call live APIs, query databases, or mutate auth cookies', () => {
  const demoFiles = [
    'src/data/demo-portals.ts',
    'src/components/demo/DemoPortalHub.tsx',
    'src/components/demo/DemoDashboardWorkspace.tsx',
    'src/app/demo/page.tsx',
    'src/app/demo/[portal]/page.tsx',
  ];

  for (const rel of demoFiles) {
    const src = read(rel);
    assert.doesNotMatch(src, /\bfetch\s*\(/, `${rel} must not call fetch()`);
    assert.doesNotMatch(src, /\bdocument\.cookie\b/, `${rel} must not mutate cookies`);
    assert.doesNotMatch(src, /@\/lib\/db/, `${rel} must not import DB client`);
    assert.doesNotMatch(src, /\/api\//, `${rel} must not hit live API routes`);
  }
});

test('middleware allows /demo publicly while keeping all real dashboards and APIs strictly protected', () => {
  const middleware = read('src/middleware.ts');
  assert.match(middleware, /'\/demo\(\.\*\)'/);
  assert.match(middleware, /isSuperAdminRoute\(request\) && session\.role !== 'SUPER_ADMIN'/);
  assert.match(middleware, /isStudentWebRoute\(request\) && session\.role !== 'STUDENT'/);
  assert.match(middleware, /isInstitutionRoute\(request\)/);
  assert.match(middleware, /isNewTeacherRoute\(request\)/);
});

test('landing CTAs, PortalSelector, login, and unauthorized pages link to /demo', () => {
  assert.match(read('src/components/landing/FinalCtaSection.tsx'), /href="\/demo"/);
  const roleSection = read('src/components/landing/RoleSection.tsx');
  assert.match(roleSection, /href="\/demo\/teacher"/);
  assert.match(roleSection, /href="\/demo\/institution-admin"/);
  assert.match(roleSection, /href="\/demo\/student"/);
  assert.match(read('src/app/unauthorized/page.tsx'), /href="\/demo"/);
  assert.match(read('src/components/auth/PortalSelector.tsx'), /href="\/demo"/);
  assert.match(read('src/app/login/page.tsx'), /\/demo\//);
});
