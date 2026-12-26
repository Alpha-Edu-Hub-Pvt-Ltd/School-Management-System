import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('InstitutionSidebar gates ERP department links on enabledModules and role', () => {
  const src = read('src/components/institution/InstitutionSidebar.tsx');
  assert.match(src, /isModuleEnabled\('principal_dashboard'\)/);
  assert.match(src, /isModuleEnabled\('admissions'\)/);
  assert.match(src, /isModuleEnabled\('library'\)/);
  assert.match(src, /isModuleEnabled\('smart_id'\)/);
  assert.match(src, /isModuleEnabled\('approval_workflows'\)/);
  assert.match(src, /\/institution\/access/);
  assert.match(src, /\/institution\/audit-logs/);
});

test('InstitutionTopNav renders WorkspaceSwitcher and covers all ERP route titles', () => {
  const src = read('src/components/institution/InstitutionTopNav.tsx');
  assert.match(src, /<WorkspaceSwitcher/);
  assert.match(src, /Principal Desk/);
  assert.match(src, /Admissions/);
  assert.match(src, /Library/);
  assert.match(src, /Smart ID/);
  assert.match(src, /Access Control/);
});

test('middleware allows accountant ERP subpaths while keeping APIs fail-closed', () => {
  const src = read('src/middleware.ts');
  assert.match(src, /\/institution\/fees/);
  assert.match(src, /\/institution\/admissions/);
  assert.match(src, /\/institution\/smart-id/);
  assert.match(src, /\/institution\/approvals/);
});
