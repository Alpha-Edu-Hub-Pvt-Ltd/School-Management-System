import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evaluatePermissionPrecedence } from '@/lib/auth/permissions';
import {
  getDefaultLandingRoute,
  inferLegacyStaffJwtRole,
  resolveAuthorizedWorkspaces,
} from '@/lib/auth/workspace';
import { isInstitutionFeatureEnabled } from '@/lib/auth/features';
import { ROLE_PERMISSIONS } from '@/lib/auth/rbac';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('evaluatePermissionPrecedence enforces explicit deny > explicit allow > role > default deny', () => {
  // Default deny
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:approve',
      roleGrants: ['finance:view'],
      explicitAllows: [],
      explicitDenies: [],
    }),
    false
  );
  // Role grant allows
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:view',
      roleGrants: ['finance:view'],
      explicitAllows: [],
      explicitDenies: [],
    }),
    true
  );
  // Explicit allow overrides missing role grant
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:approve',
      roleGrants: ['finance:view'],
      explicitAllows: ['finance:approve'],
      explicitDenies: [],
    }),
    true
  );
  // Explicit deny always beats both role grant and explicit allow
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'finance:approve',
      roleGrants: ['finance:*'],
      explicitAllows: ['finance:approve'],
      explicitDenies: ['finance:approve'],
    }),
    false
  );
  // Module wildcard deny beats exact allow
  assert.equal(
    evaluatePermissionPrecedence({
      required: 'payroll:edit',
      roleGrants: ['*'],
      explicitAllows: ['payroll:edit'],
      explicitDenies: ['payroll:*'],
    }),
    false
  );
  // Mode 'all' requires every requested code
  assert.equal(
    evaluatePermissionPrecedence({
      required: ['hr:view', 'payroll:view'],
      roleGrants: ['hr:view'],
      explicitAllows: [],
      explicitDenies: [],
      mode: 'all',
    }),
    false
  );
});

test('workspace resolver hides disabled modules and routes multi-role staff accurately', () => {
  const onlyLibrary = resolveAuthorizedWorkspaces(
    ['teacher', 'librarian'],
    { library: true, finance: false, core_academics: true }
  );
  assert.deepEqual(
    onlyLibrary.map((w) => w.key).sort(),
    ['library', 'teacher']
  );

  // Disabled module removes workspace even for institution_admin
  const adminWithLibraryOff = resolveAuthorizedWorkspaces(
    ['institution_admin'],
    { library: false, finance: true, admissions: true }
  );
  assert.ok(!adminWithLibraryOff.some((w) => w.key === 'library'));
  assert.ok(adminWithLibraryOff.some((w) => w.key === 'finance'));
  assert.ok(!adminWithLibraryOff.some((w) => w.key === 'student'));

  assert.equal(
    getDefaultLandingRoute(['accountant'], { finance: true }),
    '/institution/fees'
  );
  assert.equal(
    getDefaultLandingRoute(['teacher', 'librarian'], { library: true }, 'library'),
    '/institution/library'
  );
});

test('legacy staff JWT role inference resolves Accountants without trusting raw client JSON', () => {
  assert.equal(inferLegacyStaffJwtRole({ designation: 'Senior Accountant' }), 'ACCOUNTANT');
  assert.equal(inferLegacyStaffJwtRole({ department: 'Accounts Officer' }), 'ACCOUNTANT');
  assert.equal(inferLegacyStaffJwtRole({ role_slug: 'payroll_officer' }), 'ACCOUNTANT');
  assert.equal(inferLegacyStaffJwtRole({ designation: 'Physics Teacher' }), 'TEACHER');
  assert.ok(ROLE_PERMISSIONS.accountant.includes('fees:manage'));
  assert.ok(!ROLE_PERMISSIONS.accountant.includes('staff:write'));
});

test('isInstitutionFeatureEnabled fails closed for new ERP modules when institution ID is invalid', async () => {
  assert.equal(await isInstitutionFeatureEnabled('not-a-uuid', 'library'), false);
  assert.equal(await isInstitutionFeatureEnabled(null, 'admissions'), false);
  assert.equal(await isInstitutionFeatureEnabled(null, 'student_web_portal'), false);
  assert.equal(await isInstitutionFeatureEnabled(null, 'ai_mcq'), true);
});

test('Day 3 migrations 016-018 are additive, idempotent, and zero-PII for Smart ID', () => {
  const m16 = read('prisma/operational/016_admissions_and_finance_erp.sql');
  const m17 = read('prisma/operational/017_library_and_smart_id.sql');
  const m18 = read('prisma/operational/018_attendance_corrections.sql');
  for (const sql of [m16, m17, m18]) {
    assert.doesNotMatch(sql, /\bDROP\s+TABLE\b/i);
  }
  assert.match(m17, /token_hash CHAR\(64\) NOT NULL UNIQUE/);
  assert.doesNotMatch(m17, /qr_payload.*student_name/i);
  assert.match(m16, /fee_refund_requests/);
  assert.match(m18, /attendance_correction_requests/);
});

test('approval decision API enforces maker-checker segregation of duties', () => {
  const decision = read('src/app/api/institution/approvals/[id]/decision/route.ts');
  assert.match(decision, /reqRow\.requested_by_id === auth\.actor\.userId && !auth\.actor\.isSuperAdmin/);
  assert.match(decision, /status = 'pending'/);
});
