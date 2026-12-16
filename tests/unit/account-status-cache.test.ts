import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'crypto';

import { canUseAccount } from '@/lib/auth/account-status';

test('account-status lookups are deduplicated by a short-lived server cache', async (t) => {
  const runtime = globalThis as typeof globalThis & { __supabaseDbPool?: any };
  const previousPool = runtime.__supabaseDbPool;
  let queryCount = 0;

  runtime.__supabaseDbPool = {
    async query() {
      queryCount += 1;
      return { rows: [{ status: 'active', inst_status: 'active' }] };
    },
  };

  t.after(() => {
    runtime.__supabaseDbPool = previousPool;
  });

  const userId = randomUUID();
  const tenantId = randomUUID();

  assert.equal(await canUseAccount(userId, 'TEACHER', tenantId), true);
  assert.equal(await canUseAccount(userId, 'TEACHER', tenantId), true);
  assert.equal(queryCount, 1);
});
