import test from 'node:test';
import assert from 'node:assert/strict';
import { publicInstitution, publicInstitutionMetadata } from '@/lib/security/institution-response';

test('institution responses contain only approved fields and metadata', () => {
  const result = publicInstitution({
    id: 'campus', private_column: 'internal',
    notes: JSON.stringify({ admin_name: 'Admin', temporary_password: 'legacy', password_hash: 'hash' }),
  });
  assert.equal(result.id, 'campus');
  assert.equal(Object.hasOwn(result, 'notes'), false);
  assert.equal(Object.hasOwn(result, 'private_column'), false);
  assert.deepEqual(result.metadata, { admin_name: 'Admin' });
  assert.deepEqual(publicInstitutionMetadata({ admin_name: { password: 'nested' } }), {});
  assert.deepEqual(publicInstitutionMetadata('invalid JSON'), {});
});
