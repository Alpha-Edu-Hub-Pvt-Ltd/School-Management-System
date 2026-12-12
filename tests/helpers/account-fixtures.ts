import type { TestContext } from 'node:test';
import { DatabaseUnavailableError } from '@/lib/db';

type Fixture = { userId: string; tenantId: string; type: 'student' | 'staff' | 'institution' };

/** These guard tests use signed, synthetic principals without a real database. */
export function useActiveAccountFixtures(t: TestContext, fixtures: Fixture[]) {
  if (process.env.RUN_LIVE_STAGING_TESTS === 'true') return;
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: string[]) {
      const relation = /^SELECT status FROM (institutions|institutional_students|institutional_staff) WHERE /.exec(sql)?.[1];
      if (!relation) throw new DatabaseUnavailableError();
      const type = relation === 'institutions' ? 'institution' : relation === 'institutional_students' ? 'student' : 'staff';
      const exists = fixtures.some((fixture) =>
        fixture.type === type && fixture.userId === params[0] && fixture.tenantId === params[1],
      );
      return { rows: exists ? [{ status: 'active' }] : [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });
}
