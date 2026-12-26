import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveEffectiveModules, validateModulePatch } from '@/lib/auth/module-registry';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('School A and School B module states are completely isolated with non-destructive merge semantics', () => {
  const schoolA = resolveEffectiveModules({
    admissions: true,
    finance: true,
    library: true,
    transport: false,
    hostel: false,
  });
  const schoolB = resolveEffectiveModules({
    admissions: true,
    finance: true,
    library: false,
    transport: true,
    hostel: true,
  });

  assert.equal(schoolA.library, true);
  assert.equal(schoolA.transport, false);
  assert.equal(schoolA.hostel, false);

  assert.equal(schoolB.library, false);
  assert.equal(schoolB.transport, true);
  assert.equal(schoolB.hostel, true);

  // Unspecified ERP modules default to disabled
  assert.equal(schoolA.smart_id, false);
  assert.equal(schoolB.student_web_portal, false);
});

test('modules PATCH route uses atomic JSONB merge, validateModulePatch, perm_version bump, and cache invalidation', () => {
  const src = read('src/app/api/institutions/[id]/modules/route.ts');
  assert.match(src, /requireSuperAdmin\(request\)/);
  assert.match(src, /validateModulePatch\(rawPatch\)/);
  assert.match(src, /COALESCE\(features, '\{\}'::jsonb\) \|\| \$1::jsonb/);
  assert.match(src, /bumpInstitutionPermVersion\(id\)/);
  assert.match(src, /api_inst_profile_public_/);
  assert.match(src, /api_institution_data_/);
  assert.match(src, /INSTITUTION_MODULES_UPDATED/);
});

test('superadmin hardening enforces root owner on AI mutations & provision-fresh and strict audit tenant lookup', () => {
  const ai = read('src/app/api/ai/assistant/route.ts');
  const provision = read('src/app/api/institution/provision-fresh/route.ts');
  const profile = read('src/app/api/institutions/[id]/profile/route.ts');
  const status = read('src/app/api/institutions/[id]/status/route.ts');

  assert.match(ai, /ROOT_ONLY_AI_ACTIONS/);
  assert.match(ai, /!isRootOwnerEmail\(actorEmail\)/);
  assert.match(provision, /requireRootOwner\(request\)/);
  assert.doesNotMatch(profile, /details ILIKE '%' \|\| \$2 \|\| '%'/);
  assert.match(status, /suspended_reason/);
  assert.match(status, /UPDATE auth_refresh_tokens SET revoked_at = NOW\(\)/);
});

test('validateModulePatch blocks invalid keys and non-booleans', () => {
  assert.equal(validateModulePatch({ fake_flag: true }).ok, false);
  assert.equal(validateModulePatch({ library: 1 }).ok, false);
  assert.equal(validateModulePatch({ admissions: true, library: false }).ok, true);
});
