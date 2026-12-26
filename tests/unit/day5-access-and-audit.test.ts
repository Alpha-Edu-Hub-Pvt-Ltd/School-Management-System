import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('audit-logs enforces strict institution_id scoping without fuzzy ILIKE fallback', () => {
  const src = read('src/app/api/audit-logs/route.ts');
  assert.match(src, /institution_id = \$1::uuid OR entity_id = \$2/);
  assert.doesNotMatch(src, /ILIKE/);
  assert.match(src, /isValidUUID\(requestedInstId\)/);
});

test('staff/[id] PUT blocks raw JSONB assigned_role and permissions bypasses', () => {
  const src = read('src/app/api/institution/staff/[id]/route.ts');
  assert.doesNotMatch(src, /assigned_role: String\(account_access\.assigned_role\)/);
  assert.doesNotMatch(src, /permissions: account_access\.permissions/);
});

test('Institution Admin access, approvals, and audit-logs pages exist and use shared gates', () => {
  const access = read('src/app/institution/access/page.tsx');
  const approvals = read('src/app/institution/approvals/page.tsx');
  const auditLogs = read('src/app/institution/audit-logs/page.tsx');

  assert.match(access, /PermissionGate permission="rbac:view"/);
  assert.match(access, /RoleMatrixEditor/);
  assert.match(access, /StaffRolesDrawer/);
  assert.match(approvals, /ModuleGate moduleKey="approval_workflows"/);
  assert.match(auditLogs, /PermissionGate permission="audit_logs:view"/);
});
