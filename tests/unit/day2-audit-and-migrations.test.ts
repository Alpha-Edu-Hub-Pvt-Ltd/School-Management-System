import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeAuditMetadata } from '@/lib/security/audit';
import { isModuleEnabledFromMap } from '@/components/shared/ModuleGate';
import { checkGranularPermissions } from '@/components/shared/PermissionGate';
import { buildCanonicalPermissions, SYSTEM_ROLE_SEEDS } from '../../scripts/seed-erp-rbac';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('migrations 014 and 015 are additive, idempotent, and paired with rollback scripts', () => {
  const m14 = read('prisma/operational/014_schema_reconciliation_and_hardening.sql');
  const m15 = read('prisma/operational/015_dynamic_rbac_and_approvals.sql');
  const r14 = read('prisma/operational/rollback/014_rollback.sql');
  const r15 = read('prisma/operational/rollback/015_rollback.sql');

  assert.doesNotMatch(m14, /\bDROP\s+TABLE\b/i);
  assert.doesNotMatch(m15, /\bDROP\s+TABLE\b/i);
  assert.match(m14, /ADD COLUMN IF NOT EXISTS features JSONB/i);
  assert.match(m14, /CREATE TABLE IF NOT EXISTS institutional_designations/i);
  assert.match(m14, /CREATE TABLE IF NOT EXISTS auth_refresh_tokens/i);
  assert.match(m14, /ADD COLUMN IF NOT EXISTS institution_id UUID/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS departments/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS roles/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS permissions/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS staff_role_assignments/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS staff_permission_overrides/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS approval_requests/i);
  assert.match(m15, /CREATE TABLE IF NOT EXISTS institution_counters/i);
  assert.ok(r14.length > 50 && r15.length > 50);
});

test('institution-deletion, backups, and root-controls use real operational tables and SAVEPOINTs', () => {
  const deletion = read('src/lib/institution-deletion.ts');
  const backups = read('src/app/api/superadmin/backups/route.ts');
  const rootControls = read('src/app/api/superadmin/root-controls/route.ts');

  assert.match(deletion, /SAVEPOINT sp_opt_del/);
  assert.doesNotMatch(deletion, /institutional_calendar_events.*catch\(\(\) => \{\}\)/);
  assert.match(deletion, /institutional_exam_seating/);
  assert.match(deletion, /institutional_exam_duties/);
  assert.match(deletion, /institutional_fee_receipts/);

  for (const src of [backups, rootControls]) {
    assert.match(src, /FROM institutional_students/);
    assert.match(src, /FROM institutional_staff/);
    assert.match(src, /FROM institutional_fee_receipts/);
    assert.doesNotMatch(src, /FROM\s+students\s+WHERE/i);
    assert.doesNotMatch(src, /FROM\s+teachers\s+WHERE/i);
    assert.doesNotMatch(src, /FROM\s+fee_records\s+WHERE/i);
  }
});

test('sanitizeAuditMetadata recursively redacts credentials and secrets', () => {
  const clean = sanitizeAuditMetadata({
    module: 'finance',
    password_hash: 'secret-hash',
    nested: { apiKey: 'abc', safeValue: 42, session_token: 'jwt' },
  });
  assert.equal(clean.module, 'finance');
  assert.equal(clean.password_hash, '[REDACTED]');
  assert.deepEqual(clean.nested, {
    apiKey: '[REDACTED]',
    safeValue: 42,
    session_token: '[REDACTED]',
  });
});

test('RBAC seed defines separate HR and Payroll roles and covers canonical permissions', () => {
  const perms = buildCanonicalPermissions();
  assert.ok(perms.length >= 200);
  const hrRole = SYSTEM_ROLE_SEEDS.find((r) => r.slug === 'hr_manager');
  const payrollRole = SYSTEM_ROLE_SEEDS.find((r) => r.slug === 'payroll_officer');
  assert.ok(hrRole && payrollRole);
  assert.ok(!hrRole.grants.some((g) => g.startsWith('payroll:')));
  assert.ok(!payrollRole.grants.some((g) => g === 'hr:edit' || g === 'hr:approve' || g === 'hr:archive'));
});

test('ModuleGate and PermissionGate helpers fail closed on new ERP modules and missing grants', () => {
  assert.equal(isModuleEnabledFromMap('library', {}), false);
  assert.equal(isModuleEnabledFromMap('library', null), false);
  assert.equal(isModuleEnabledFromMap('library', { library: true }), true);
  assert.equal(isModuleEnabledFromMap('ai_mcq', {}), true);

  assert.equal(checkGranularPermissions('finance:approve', []), false);
  assert.equal(checkGranularPermissions('finance:approve', ['finance:view']), false);
  assert.equal(checkGranularPermissions('finance:approve', ['finance:approve']), true);
  assert.equal(checkGranularPermissions('finance:approve', ['finance:*']), true);
  assert.equal(checkGranularPermissions(['finance:view', 'finance:approve'], ['finance:view'], 'all'), false);
  assert.equal(checkGranularPermissions(['finance:view', 'finance:approve'], ['finance:view'], 'any'), true);
});
