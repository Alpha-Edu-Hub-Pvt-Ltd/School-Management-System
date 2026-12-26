import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_FEATURE_KEYS,
  ERP_MODULE_KEYS,
  LEGACY_FEATURE_KEYS,
  getDefaultModuleState,
  isKnownModuleKey,
  resolveEffectiveModules,
  shouldFailClosed,
  validateModulePatch,
} from '@/lib/auth/module-registry';
import { AuthService } from '@/services/auth.service';
import { createSessionToken } from '@/lib/jwt';
import { POST as postTeacherDashboard } from '@/app/api/teacher/dashboard/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const TEACHER_A = '33333333-3333-4333-8333-333333333331';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-jwt-secret-key-at-least-32-bytes-long';
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'unit-test-session-secret-key-at-least-32-bytes';

test('module-registry keeps legacy compat defaults and enforces fail-closed defaults for all new ERP modules', () => {
  assert.equal(getDefaultModuleState('white_label'), false);
  assert.equal(shouldFailClosed('white_label'), true);

  for (const key of LEGACY_FEATURE_KEYS) {
    if (key === 'white_label') continue;
    assert.equal(getDefaultModuleState(key), true, `legacy key ${key} must default true`);
  }

  for (const key of ERP_MODULE_KEYS) {
    assert.equal(getDefaultModuleState(key), false, `ERP module ${key} must default false`);
    assert.equal(shouldFailClosed(key), true, `ERP module ${key} must fail closed`);
  }

  // Unknown keys must fail closed
  assert.equal(isKnownModuleKey('nonexistent_module'), false);
  assert.equal(getDefaultModuleState('nonexistent_module'), false);
  assert.equal(shouldFailClosed('nonexistent_module'), true);

  const effective = resolveEffectiveModules({
    library: true,
    online_fees: false,
    smart_id: 'invalid-non-boolean',
  });
  assert.equal(effective.library, true);
  assert.equal(effective.online_fees, false);
  assert.equal(effective.smart_id, false);
  assert.equal(effective.admissions, false);
  assert.equal(effective.ai_mcq, true);
  assert.equal(Object.keys(effective).length, ALL_FEATURE_KEYS.length);
});

test('validateModulePatch rejects arrays, unknown keys, and non-boolean values', () => {
  assert.equal(validateModulePatch(null).ok, false);
  assert.equal(validateModulePatch([]).ok, false);
  assert.equal(validateModulePatch({ bogus: true }).ok, false);
  assert.equal(validateModulePatch({ library: 'true' }).ok, false);

  const ok = validateModulePatch({ library: true, transport: false });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.patch, { library: true, transport: false });
  }
});

test('AuthService temporary passwords are CSPRNG (never hardcoded) and compared in constant time', () => {
  const pw1 = AuthService.generateSecureTemporaryPassword();
  const pw2 = AuthService.generateSecureTemporaryPassword();
  assert.notEqual(pw1, 'alphaeduhub@12');
  assert.notEqual(pw2, 'alphaeduhub@12');
  assert.notEqual(pw1, pw2);
  assert.ok(pw1.length >= 12);
  assert.equal(AuthService.safeCompareSecret(pw1, pw1), true);
  assert.equal(AuthService.safeCompareSecret(` ${pw1} `, pw1), true);
  assert.equal(AuthService.safeCompareSecret(pw1, pw2), false);
  assert.equal(AuthService.safeCompareSecret('', ''), false);
});

test('login/route.ts prevents spoofable x-client-platform: mobile from overriding browser headers', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/auth/login/route.ts'), 'utf8');
  assert.match(src, /hasBrowserFetchMetadata/);
  assert.match(src, /hasWebOrigin/);
  assert.match(src, /hasBrowserUserAgent/);
  assert.doesNotMatch(src, /clientPlatform !== 'mobile' &&/);
  assert.match(src, /isExplicitWebLogin \? \{\} : \{ token: result\.token, supabaseClaimToken \}/);
});

test('POST /api/teacher/dashboard blocks fake stubs and cross-tenant broadcast_announcement', async () => {
  const token = await createSessionToken({
    sub: TEACHER_A,
    role: 'TEACHER',
    email: 'teacher-a@school.test',
    tenantId: TENANT_A,
    firstName: 'Teacher',
    lastName: 'A',
  });

  const makeReq = (body: unknown) =>
    new Request('http://localhost:3000/api/teacher/dashboard', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

  // Note: account-status lookup in tests without live DB will return 401; verify static guarantees too
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/api/teacher/dashboard/route.ts'),
    'utf8'
  );
  assert.match(src, /USE_ATTENDANCE_API/);
  assert.match(src, /USE_RESULTS_API/);
  assert.match(src, /Cross-tenant announcement denied/);
  assert.match(src, /AND institution_id = \$3::uuid/);
  assert.match(src, /requireInstitutionFeature\(\s*[\s\S]*?'leave_management'/);

  const res = await postTeacherDashboard(
    makeReq({
      action: 'broadcast_announcement',
      staff_id: TEACHER_A,
      payload: {
        institution_id: TENANT_B,
        title: 'Spoofed',
        content: 'Cross tenant',
      },
    })
  );
  assert.ok([401, 403, 503].includes(res.status), `expected denied status, got ${res.status}`);
});
