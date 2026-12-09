# Performance Report

## Measured Build & Bundle Metrics (`npm run build` on `security/production-readiness-v2`)
- **Framework**: Next.js 14.2.35 (`swcMinify: true`, `compress: true`)
- **Shared First Load JS**: `93.2 kB`
- **Edge Middleware**: `33.5 kB`
- **Heaviest App Routes (First Load JS)**:
  - `/institution/classes`: `280 kB` (route JS `31.6 kB`)
  - `/institution/students`: `262 kB` (route JS `13.7 kB`)
  - `/institution/results`: `260 kB` (route JS `20.6 kB`)
  - `/institution/staff`: `260 kB` (route JS `11.7 kB`)
  - `/institution/examinations/studio`: `134 kB` (route JS `16.6 kB`)
  - `/new-superadmin` / `/teacher`: `134 kB`
- **Test & E2E Execution Timings**:
  - Offline CI `npm test` (`65` tests: `60` pass, `5` live-staging skipped): `4872.46 ms`
  - Live WSL PostgreSQL 18.7 & Redis 8.0.5 suite (`65` tests: `64` pass, `1` offline-Redis skip): `6913.51 ms`
    - Concurrent duplicate Razorpay webhook idempotency (4 parallel signed calls + replay `409`): `229.01 ms`
    - Cross-instance Redis revocation check: `201.47 ms`
    - Two-school PostgreSQL tenant isolation check: `189.10 ms`
    - Soft-archive + mark preservation + restore workflow: `579.50 ms`
  - Playwright E2E (`10` flows across Chromium Desktop `1440×900` and Mobile Pixel 7 against compiled `next start`): `19.8 s`

## Code & Query Safeguards Verified
- **React Hook Memoization**: Stabilized `useMemo` and `useEffect` hook dependencies across all 18 previously flagged UI files (`npm run lint`: `0 errors, 0 warnings`).
- **PostgreSQL Pool Limits (`src/lib/db.ts`)**: Pool configured with `max: 20`, `min: 0`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`, `query_timeout: 8000`, `statement_timeout: 8000`, `allowExitOnIdle: true`.
- **In-Flight & TTL Caching (`src/lib/cache.ts`)**: Used on read-heavy institutional endpoints with cache invalidation on writes.

## Remaining Benchmarking Scope
- High-volume PostgreSQL `EXPLAIN ANALYZE` latency profiling under multi-thousand-row production-scale school datasets (current verified WSL dataset uses the synthetic two-school fixture).
