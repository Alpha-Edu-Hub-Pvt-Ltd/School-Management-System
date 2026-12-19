import test from 'node:test';
import assert from 'node:assert/strict';
import { isR2Key, isTenantFolderKey } from '@/lib/storage/keys';
import { publicInstitutionMetadata } from '@/lib/security/institution-response';

const TENANT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

test('isTenantFolderKey accepts only keys inside the tenant folder', () => {
  assert.equal(isTenantFolderKey(`institutions/${TENANT}/logos/1-a-logo.png`, TENANT, 'logos'), true);
  assert.equal(isTenantFolderKey(`institutions/${OTHER}/logos/1-a-logo.png`, TENANT, 'logos'), false);
  assert.equal(isTenantFolderKey(`institutions/${TENANT}/documents/1-a.pdf`, TENANT, 'logos'), false);
  assert.equal(isTenantFolderKey(`institutions/${TENANT}/logos/../documents/a.pdf`, TENANT, 'logos'), false);
});

test('isR2Key separates R2 keys from legacy values', () => {
  assert.equal(isR2Key(`institutions/${TENANT}/logos/a.png`), true);
  assert.equal(isR2Key('data:image/png;base64,AAAA'), false);
  assert.equal(isR2Key(null), false);
});

test('logo_key passes the metadata whitelist and unknown fields are dropped', () => {
  const out = publicInstitutionMetadata({ logo_key: `institutions/${TENANT}/logos/a.png`, secret: 'x' });
  assert.equal(out.logo_key, `institutions/${TENANT}/logos/a.png`);
  assert.equal('secret' in out, false);
});