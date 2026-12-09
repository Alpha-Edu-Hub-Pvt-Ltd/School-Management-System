# Performance Report

## Measured Build & Bundle Metrics (`npm run build` on `security/production-readiness-v2`)
- **Framework**: Next.js 14.2.35 (`swcMinify: true`, `compress: true`)
- **Shared First Load JS**: `93.2 kB`
- **Edge Middleware**: `33.3 kB`
- **Heaviest App Routes (First Load JS)**:
  - `/institution/classes`: `280 kB` (route JS `31.6 kB`)
  - `/institution/students`: `262 kB` (route JS `13.7 kB`)
  - `/institution/results`: `260 kB` (route JS `20.5 kB`)
  - `/institution/staff`: `260 kB` (route JS `11.6 kB`)
  - `/institution/examinations/studio`: `134 kB` (route JS `16.5 kB`)
  - `/new-superadmin` / `/teacher`: `134 kB`
- **Production Test Execution (`npm test`)**: 59 unit & integration tests completed in `5191.71 ms`.

## Code & Query Safeguards Verified
- **React Hook Memoization**: Stabilized `useMemo` dependencies in `src/app/institution/examinations/studio/page.tsx` and `src/components/teacher/TeacherPortalView.tsx` to avoid unnecessary re-computation across renders.
- **PostgreSQL Pool Limits (`src/lib/db.ts`)**: Pool configured with `max: 20`, `min: 0`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`, `query_timeout: 8000`, `statement_timeout: 8000`, `allowExitOnIdle: true`.
- **In-Flight & TTL Caching (`src/lib/cache.ts`)**: Used on read-heavy institutional endpoints with cache invalidation on writes.

## Unverified Runtime Measurements
- Live P50/P95 API latency, database `EXPLAIN ANALYZE` query profiling under multi-thousand-row synthetic school load, and concurrent Redis/PostgreSQL load tests remain **UNVERIFIED** locally because no live Postgres/Redis instance is running in this environment.
