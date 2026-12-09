# Test Results (`security/production-readiness-v2`)

All automated checks below were executed on branch `security/production-readiness-v2` after all remediation edits.

## 1. Unit & Integration Test Suite — Offline CI (`npm test`)
- **Command**:
  ```powershell
  $env:NODE_ENV="production"
  $env:JWT_SECRET="test-jwt-secret-at-least-32-characters-long-123456"
  $env:SESSION_SECRET="test-session-secret-at-least-32-characters-long-12"
  npm test
  ```
- **Result**: **Passed — 60 passed, 0 failed, 5 skipped** (`tests: 65`, `duration_ms: 4872.46`). The 5 skipped tests are `RUN_LIVE_STAGING_TESTS`-gated tests in `tests/integration/live-db-redis-staging.test.ts` (covered below).

## 2. Live WSL PostgreSQL 18.7 & Redis 8.0.5 Integration Suite
- **Command** *(while WSL Ubuntu PostgreSQL `127.0.0.1:5433` and Redis `127.0.0.1:6380` are running via `scripts/staging-wsl-setup.sh`)*:
  ```powershell
  $env:RUN_LIVE_STAGING_TESTS="true"
  $env:DATABASE_URL="postgresql://alpha_staging:staging_local_password_only@127.0.0.1:5433/alpha_staging_db"
  $env:SUPABASE_DATABASE_URL=$env:DATABASE_URL
  $env:REDIS_URL="redis://:staging_local_redis_pass@127.0.0.1:6380"
  node -r tsconfig-paths/register --import tsx --test --test-force-exit tests/unit/*.test.ts tests/integration/*.test.ts
  ```
- **Result**: **Passed — 64 passed, 0 failed, 1 skipped** (`tests: 65`, `duration_ms: 6913.51`).
  - Only skip: `fail-closed mode rejects sessions and throws on revocation during Redis outage` (unit offline-Redis simulation, skipped intentionally when `REDIS_URL` is configured — verified passing in offline CI run above in `0.99 ms`).
  - Verified live: cross-instance Redis revocation (`201.47 ms`), two-school PostgreSQL isolation (`189.10 ms`), soft-archive + historical marks preservation + notice restore (`579.50 ms`), concurrent duplicate Razorpay webhooks + mismatched amount replay `409` (`229.01 ms`), and bcrypt password sign-in / OTP reset rejection / all 6 roles (`954.73 ms`).

## 3. Two-Process HTTP Cross-Instance Logout (`127.0.0.1:3010` ↔ `127.0.0.1:3011`)
- **Command**: Spawned two independent Next.js production servers (`next start -H 127.0.0.1 -p 3010` and `-p 3011`) connected to WSL PostgreSQL `5433` and Redis `6380` (`REDIS_FAIL_CLOSED=true`).
- **Result**: **Passed**
  - `BEFORE_LOGOUT: 200 200` (same JWT accepted on both `3010` and `3011`)
  - `LOGOUT_ON_A: 200` (`POST /api/auth/logout` on `3010` with matching `Origin`)
  - `AFTER_LOGOUT_ON_B: 401` (immediate revocation on `3011` via Redis)
  - `HOME_STATUS: 200`, `STAGING_HSTS: max-age=63072000; includeSubDomains; preload`, `STAGING_CSP_NO_EVAL: true`, `STAGING_XFRAME: DENY`.

## 4. Playwright Browser E2E Suite
- **Command** *(against compiled `next start -p 3015`, `TEST_SKIP_WEBSERVER=1`, `TEST_BASE_URL=http://localhost:3015`)*:
  ```powershell
  npx playwright test --project=chromium-desktop --project=mobile-chrome
  ```
- **Result**: **Passed — 10 passed (0 failed, `19.8s`)** across `chromium-desktop` (`1440×900`) and `mobile-chrome` (`Pixel 7`).

## 5. TypeScript Type Check, ESLint & Production Build
- `npm run type-check` (`tsc --noEmit`): **Passed — 0 errors**.
- `npm run lint` (`next lint`): **Passed — 0 errors, 0 warnings** (`✔ No ESLint warnings or errors`; all 26 React hook warnings resolved).
- `npm run build` (`prisma generate && next build`): **Passed — 0 errors**. Prisma Client `v5.22.0` generated; Next.js `14.2.35` compiled and prerendered 60 static routes (`First Load JS: 93.2 kB`, `Middleware: 33.5 kB`).

## 6. Operational Migrations, Backup/Restore & Forced Password Reset (`scripts/rehearse-migrations-and-backup.sh`)
- **Result**: **Passed (`exit 0`)** against WSL Ubuntu PostgreSQL `18.7`.
  - Applied `001_initial_schema.sql` through `007_soft_archive_columns.sql` + repeated `007` idempotency check.
  - Seeded two synthetic schools (`institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2`).
  - `pg_dump` + `pg_restore` into `alpha_staging_restore_db` yielded exact matching counts (`2|3|2|3|2`).
  - `scripts/force-institution-password-reset.sql` updated `1` synthetic school while preserving unrelated `onboarding_note` JSON.

## 7. Dependency Audit & Live Production Public Headers
- `npm audit --json`: **Completed** (`npm audit fix` patched 11 advisories; **25 advisories remain**: `1` Critical `next@14.2.35`, `15` High including `xlsx@0.18.5`/`@clerk/nextjs`/`zod`/`exceljs`, `9` Moderate).
- `Invoke-WebRequest -Uri "https://alphaeduhub.in" -Method Head`: **Passed — HTTP 200** over valid TLS with security headers present (production still serves `'unsafe-eval'` from older `main` release).

## 8. Remaining External Sandbox Checks (Blocked on Credentials)
- Live interactive Google OAuth consent round-trip in staging (`GOOGLE_OAUTH` test credentials required).
- Live external `api.razorpay.com` sandbox order/payment-link & provider webhook retry verification (`rzp_test_*` keys required).
