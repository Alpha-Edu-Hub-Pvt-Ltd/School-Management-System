import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isKnownModuleKey } from '@/lib/auth/module-registry';
import {
  INSTITUTION_NAV_ITEMS,
  NAV_SECTIONS,
  filterNavigation,
  getNavigationForRoute,
} from '@/config/navigation';

function collectInstitutionPageRoutes(dir: string, prefix = '/institution'): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const routes: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      routes.push(...collectInstitutionPageRoutes(fullPath, `${prefix}/${entry.name}`));
    } else if (entry.name === 'page.tsx') {
      routes.push(prefix);
    }
  }
  return routes.sort();
}

test('next.config.js enables camera=(self) while keeping microphone and geolocation locked', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'next.config.js'), 'utf8');
  assert.match(src, /Permissions-Policy.*camera=\(self\),\s*microphone=\(\),\s*geolocation=\(\)/);
});

test('src/components/ui/index.ts re-exports BrandLoader, ErrorState, ModalPortal, and PortalBoundary helpers', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ui/index.ts'), 'utf8');
  assert.match(src, /export\s*\{\s*default as BrandLoader,\s*type BrandLoaderProps\s*\}\s*from\s*'\.\/BrandLoader'/);
  assert.match(src, /export\s*\{\s*default as ErrorState,\s*type ErrorStateProps\s*\}\s*from\s*'\.\/ErrorState'/);
  assert.match(src, /export\s*\{\s*default as ModalPortal\s*\}\s*from\s*'\.\/ModalPortal'/);
  assert.match(src, /export\s*\{\s*PortalLoadingSkeleton,\s*PortalRouteError\s*\}\s*from\s*'\.\/PortalBoundary'/);
});

test('navigation.ts covers every existing /institution/**/page.tsx route and uses only registered module keys', () => {
  const institutionDir = path.resolve(process.cwd(), 'src/app/institution');
  const pageRoutes = collectInstitutionPageRoutes(institutionDir);
  assert.ok(pageRoutes.length >= 24, `expected >= 24 institution pages, found ${pageRoutes.length}`);

  const specHrefs = new Set(INSTITUTION_NAV_ITEMS.map((item) => item.href));
  for (const route of pageRoutes) {
    assert.ok(specHrefs.has(route), `missing navigation spec entry for route: ${route}`);
  }

  const sectionKeys = new Set(NAV_SECTIONS.map((s) => s.key));
  for (const item of INSTITUTION_NAV_ITEMS) {
    assert.ok(sectionKeys.has(item.section), `unknown section "${item.section}" on ${item.id}`);
    if (item.moduleKey) {
      assert.ok(
        isKnownModuleKey(item.moduleKey),
        `unregistered moduleKey "${item.moduleKey}" on ${item.id}`
      );
    }
    if (item.legacyFeatureKey) {
      assert.ok(
        isKnownModuleKey(item.legacyFeatureKey),
        `unregistered legacyFeatureKey "${item.legacyFeatureKey}" on ${item.id}`
      );
    }
  }
});

test('getNavigationForRoute resolves nested and dynamic routes accurately', () => {
  assert.equal(getNavigationForRoute('/institution')?.id, 'dashboard');
  assert.equal(getNavigationForRoute('/institution/examinations/studio')?.id, 'examinations-studio');
  assert.equal(getNavigationForRoute('/institution/staff/onboard')?.id, 'staff-onboard');
  assert.equal(getNavigationForRoute('/institution/staff/123e4567-e89b-12d3-a456-426614174000')?.id, 'staff-detail');
  assert.equal(getNavigationForRoute('/institution/students/onboard')?.id, 'students-onboard');
  assert.equal(getNavigationForRoute('/institution/students/abc-123')?.id, 'students-detail');
});

test('filterNavigation fails closed on disabled/missing modules, missing permissions, and wrong workspace', () => {
  // No modules enabled, no permissions: only ungated core shell items remain
  const emptyCtx = filterNavigation({
    enabledModules: {},
    permissions: [],
    workspace: 'library',
  });
  assert.deepEqual(
    emptyCtx.map((i) => i.id),
    ['dashboard', 'notices', 'support']
  );

  // Library enabled with library:view, but planned=true excluded by default
  const withoutPlanned = filterNavigation({
    enabledModules: { library: true },
    permissions: ['library:view'],
    workspace: 'library',
  });
  assert.equal(withoutPlanned.some((i) => i.id === 'library'), false);

  // With includePlanned=true, library surfaces only for permitted workspace
  const withPlanned = filterNavigation({
    enabledModules: { library: true },
    permissions: ['library:view'],
    workspace: 'library',
    includePlanned: true,
  });
  assert.equal(withPlanned.some((i) => i.id === 'library'), true);

  // HR vs Payroll permission split enforced
  const hrOnly = filterNavigation({
    enabledModules: { hr: true, payroll: true },
    permissions: ['hr:view'],
    workspace: 'admin',
  });
  assert.equal(hrOnly.some((i) => i.id === 'staff'), true);
  assert.equal(hrOnly.some((i) => i.id === 'payroll'), false);
});
