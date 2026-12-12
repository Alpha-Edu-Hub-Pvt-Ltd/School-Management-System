import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '@/app/api/auth/session/route';

test('session endpoint leaves unauthenticated requests without a persona or permissions', async () => {
  const result = await GET(new Request('http://localhost/api/auth/session'));
  assert.deepEqual(await result.json(), { success: true, authenticated: false, user: null, permissions: [], refreshAvailable: false });
});

test('session endpoint advertises refresh only when an HttpOnly refresh cookie is present', async () => {
  const result = await GET(new Request('http://localhost/api/auth/session', {
    headers: { cookie: 'theme=dark; refresh_token=opaque-secret' },
  }));
  const body = await result.json();
  assert.equal(body.authenticated, false);
  assert.equal(body.refreshAvailable, true);
});
