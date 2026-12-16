import type { TestContext } from 'node:test';
import { DatabaseUnavailableError } from '@/lib/db';

type Fixture = { userId: string; tenantId: string; type: 'student' | 'staff' | 'institution' };

/** These guard tests use signed, synthetic principals without a real database. */
export function useActiveAccountFixtures(t: TestContext, fixtures: Fixture[]) {
  if (process.env.RUN_LIVE_STAGING_TESTS === 'true') return;
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: string[]) {
      const normalizedSql = sql.replace(/\s+/g, ' ').trim();
      const relation =
        /^SELECT (?:s\.)?status(?:,\s*i\.status AS inst_status)? FROM (institutions|institutional_students|institutional_staff)\b/i.exec(
          normalizedSql
        )?.[1]?.toLowerCase();
      if (!relation) throw new DatabaseUnavailableError();

      // Institution-admin status is looked up by the institution row ID alone.
      // Student/staff status is scoped by both account ID and institution ID.
      const exists = relation === 'institutions'
        ? fixtures.some((fixture) =>
            fixture.type === 'institution' &&
            fixture.userId === params[0] &&
            fixture.tenantId === params[0],
          )
        : fixtures.some((fixture) =>
            fixture.type === (relation === 'institutional_students' ? 'student' : 'staff') &&
            fixture.userId === params[0] &&
            fixture.tenantId === params[1],
          );

      return { rows: exists ? [{ status: 'active', inst_status: 'active' }] : [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });
}
