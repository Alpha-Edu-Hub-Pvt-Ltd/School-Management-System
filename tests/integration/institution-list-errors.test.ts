import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '@/app/api/institutions/route';
import { createSessionToken } from '@/lib/jwt';
import { Role } from '@/types';

import { getRootOwnerEmail } from '@/lib/auth/superadmin';

test('a database connection failure returns 503 without caching an empty campus list', async (t) => {
  const prevDb = process.env.SUPABASE_DATABASE_URL;
  process.env.SUPABASE_DATABASE_URL = 'postgresql://127.0.0.1:1/test';
  t.after(() => {
    if (prevDb === undefined) delete process.env.SUPABASE_DATABASE_URL;
    else process.env.SUPABASE_DATABASE_URL = prevDb;
  });
  const token = await createSessionToken({
    sub: 'qa-super-admin', tenantId: null, role: Role.SUPER_ADMIN, email: getRootOwnerEmail(),
  });
  const result = await GET(new Request('http://localhost/api/institutions?search=qa-db-unavailable', {
    headers: { authorization: `Bearer ${token}` },
  }));
  assert.equal(result.status, 503);
  assert.equal(result.headers.get('X-Cache'), null);
  assert.deepEqual(await result.json(), { success: false, error: 'Failed to fetch institutions' });
});
