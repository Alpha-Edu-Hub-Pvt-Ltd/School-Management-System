# Performance Report

## Measured Build & Runtime Metrics (`npm run build` on `security/production-readiness-v2`)
- **Framework**: Next.js `16.5.1` (Turbopack) + React `19.3.1` (`compress: true`, removed legacy `xlsx` / `exceljs` bundle weight in favor of `fflate@0.8.4`)
- **Next.js Build Compilation & Static Generation**:
  - Compiled successfully in `18.1s`
  - TypeScript build validation finished in `27.3s`
  - Generated `58` static pages using `7` workers in `2.5s`
- **Test & E2E Execution Timings**:
  - Offline CI `npm test` (`70` tests: `64` pass, `6` live-staging skipped): `7475.90 ms`
  - Live WSL PostgreSQL 18.7 & Redis 8.0.5 suite (`70` tests: `69` pass, `1` offline-Redis skip): `8874.71 ms`
    - Concurrent duplicate Razorpay webhook idempotency: `142.03 ms`
    - Cross-instance Redis revocation check: `189.14 ms`
    - Two-school PostgreSQL tenant isolation check: `149.31 ms`
    - Soft-archive + mark preservation + restore workflow: `503.87 ms`
    - Distributed AI confirmation nonce replay + institution archive/restore: `2051.65 ms`
  - Playwright E2E (`10` flows across Chromium Desktop `1440×900` and Mobile Pixel 7 against compiled `next start` on Next 16): `32.5 s`

## Code & Query Safeguards Verified
- **React Hook Memoization**: Stabilized `useMemo` and `useEffect` hook dependencies across all 18 UI files (`eslint src tests`: `0 errors, 0 warnings`).
- **PostgreSQL Pool Limits (`src/lib/db.ts`)**: Pool configured with `max: 20`, `min: 0`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`, `query_timeout: 8000`, `statement_timeout: 8000`, `allowExitOnIdle: true`.
- **In-Flight & TTL Caching (`src/lib/cache.ts`)**: Used on read-heavy institutional endpoints with cache invalidation on writes.

## Remaining Benchmarking Scope
- High-volume PostgreSQL `EXPLAIN ANALYZE` latency profiling under multi-thousand-row production-scale school datasets (current verified WSL dataset uses the synthetic two-school fixture).
