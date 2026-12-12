import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '@/app/api/auth/session/route';

test('session endpoint leaves unauthenticated requests without a persona or permissions', async () => {
  const result = await GET(new Request('http://localhost/api/auth/session'));
  assert.deepEqual(await result.json(), { success: true, authenticated: false, user: null, permissions: [], refreshAvailable: false });
});
