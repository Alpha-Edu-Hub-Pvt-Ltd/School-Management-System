import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { invalidateCacheAsync, withCachedQuery } from '@/lib/cache';

describe('cache withCachedQuery', () => {
  it('serves cached values by default and bypasses stale L1 entries when bypassCache is true', async () => {
    const key = `test_bypass_cache_${Date.now()}`;
    let count = 0;

    try {
      const first = await withCachedQuery(key, 60, async () => {
        count += 1;
        return { version: count };
      });
      assert.equal(first.hit, false);
      assert.deepEqual(first.data, { version: 1 });

      const cached = await withCachedQuery(key, 60, async () => {
        count += 1;
        return { version: count };
      });
      assert.equal(cached.hit, true);
      assert.deepEqual(cached.data, { version: 1 });

      const refreshed = await withCachedQuery(
        key,
        60,
        async () => {
          count += 1;
          return { version: count };
        },
        { bypassCache: true }
      );
      assert.equal(refreshed.hit, false);
      assert.deepEqual(refreshed.data, { version: 2 });

      const afterRefresh = await withCachedQuery(key, 60, async () => {
        count += 1;
        return { version: count };
      });
      assert.equal(afterRefresh.hit, true);
      assert.deepEqual(afterRefresh.data, { version: 2 });
    } finally {
      await invalidateCacheAsync(key);
    }
  });
});
