# Test Results (`security/production-readiness-v2`)

All automated checks below were executed on branch `security/production-readiness-v2` after upgrading to Next.js `16.5.1`, React `19.3.1`, Clerk `7.12.4`, Zod `4.6.7`, ESLint `10.16.0`, and `fflate@0.8.4`.

## 1. Unit & Integration Test Suite — Offline CI (`npm test`)
- **Command**:
  ```powershell
  $env:NODE_ENV="production"
  $env:JWT_SECRET="test-jwt-secret-at-least-32-characters-long-123456"
  $env:SESSION_SECRET="test-session-secret-at-least-32-characters-long-12"
  npm test
  ```
- **Result**: **Passed — 64 passed, 0 failed, 6 skipped** (`tests: 70`, `duration_ms: 7475.90`). The 6 skipped tests are `RUN_LIVE_STAGING_TESTS`-gated tests in `tests/integration/live-db-redis-staging.test.ts` (covered below).
- Includes `tests/unit/excel-ooxml.test.ts` (3/3 passed) and `tests/integration/deferred-gates.test.ts` (1/1 passed confirming customer-facing Google OAuth and Razorpay checkout default disabled).

## 2. Live WSL PostgreSQL 18.7 & Redis 8.0.5 Integration Suite
- **Command** *(while WSL Ubuntu PostgreSQL `127.0.0.1:5433` and Redis `127.0.0.1:6380` are active)*:
  ```powershell
  $env:RUN_LIVE_STAGING_TESTS="true"
  $env:DATABASE_URL="postgresql://alpha_staging:staging_local_password_only@127.0.0.1:5433/alpha_staging_db"
  $env:SUPABASE_DATABASE_URL=$env:DATABASE_URL
  $env:REDIS_URL="redis://:staging_local_redis_pass@127.0.0.1:6380"
  node -r tsconfig-paths/register --import tsx --test --test-force-exit tests/unit/*.test.ts tests/integration/*.test.ts
  ```
- **Result**: **Passed — 69 passed, 0 failed, 1 skipped** (`tests: 70`, `duration_ms: 8874.71`).
  - Only skip: `fail-closed mode rejects sessions and throws on revocation during Redis outage` (unit offline-Redis simulation, skipped intentionally when `REDIS_URL` is configured — passed in offline CI run above in `1.27 ms`).
  - Verified live: cross-instance Redis revocation (`189.14 ms`), two-school PostgreSQL isolation (`149.31 ms`), soft-archive + historical marks preservation + notice restore (`503.87 ms`), concurrent duplicate Razorpay webhooks + replay (`142.03 ms`), bcrypt password sign-in / OTP reset rejection / all 6 roles (`1080.94 ms`), and distributed Redis AI confirmation nonce replay + `/api/institutions/[id]` soft-archive/restore (`2051.65 ms`).

## 3. Two-Process HTTP Cross-Instance Logout (`127.0.0.1:3010` ↔ `127.0.0.1:3011`)
- **Command**: Two independent Next.js `16.5.1` production servers (`next start -H 127.0.0.1 -p 3010` and `-p 3011`) connected to WSL PostgreSQL `5433` and Redis `6380` (`REDIS_FAIL_CLOSED=true`).
- **Result**: **Passed**
  - `BEFORE_LOGOUT: 200 200`
  - `LOGOUT_ON_A: 200`
  - `AFTER_LOGOUT_ON_B: 401`
  - `HOME_STATUS: 200`, `STAGING_HSTS: max-age=63072000; includeSubDomains; preload`, `STAGING_CSP_NO_EVAL: true`, `STAGING_XFRAME: DENY`.

## 4. Playwright Browser E2E Suite (Next.js 16 + React 19)
- **Command** *(against compiled `next start -p 3015`, `TEST_SKIP_WEBSERVER=1`, `TEST_BASE_URL=http://localhost:3015`)*:
  ```powershell
  npx playwright test --project=chromium-desktop --project=mobile-chrome
  ```
- **Result**: **Passed — 10 passed (0 failed, `32.5s`)** across `chromium-desktop` (`1440×900`) and `mobile-chrome` (`Pixel 7`).

## 5. TypeScript Type Check, ESLint 10 & Production Build
- `npm run type-check` (`tsc --noEmit`): **Passed — 0 errors**.
- `npm run lint` (`eslint src tests`): **Passed — 0 errors, 0 warnings**.
- `npm run build` (`prisma generate && next build`): **Passed — 0 errors** (`Prisma Client v5.22.0`, `Next.js 16.5.1 (Turbopack)`, `58` static pages generated cleanly).

## 6. Operational Migrations, Backup/Restore & Forced Password Reset (`scripts/rehearse-migrations-and-backup.sh`)
- **Result**: **Passed (`exit 0`)** against WSL Ubuntu PostgreSQL `18.7`.
  - Applied `001_initial_schema.sql` through `007_soft_archive_columns.sql` + repeated `007` idempotency check.
  - Seeded two synthetic schools (`institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2`).
  - `pg_dump` + `pg_restore` into `alpha_staging_restore_db` yielded identical row counts (`2|3|2|3|2`).
  - `scripts/force-institution-password-reset.sql` updated `1` synthetic school (`institution_rows_changed: 1`) while preserving unrelated `onboarding_note` JSON.

## 7. Dependency Audit (`npm audit --json`) & Production Headers Check
- `npm audit --json`: **`{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`** across `602` packages.
- `Invoke-WebRequest -Uri "https://alphaeduhub.in" -Method Head`: **Passed — HTTP 200** over valid TLS (live production still serves `main` commit `fe5307f`).

## 8. Deferred External Flows (Gated Disabled for Customers Until Verified)
- Interactive staging Google OAuth consent (`1` pt) & live external `api.razorpay.com` `rzp_test_*` sandbox API calls (`3` pts) are deferred by release policy and verified disabled by default (`503` / disabled UI states) in `tests/integration/deferred-gates.test.ts`.

---

## 9. 15-Day ERP Transformation — Day 1 Verification (`feat/erp-15-day-consolidated`)
- **Bilal (PR #57, merged `783efb6`)**: CI + Vercel green.
- **Anupam (PR #58, merged `c154237`)**: CI + Vercel green.
- **Sachin (`451d23c`, from `9e0ca41`)**: `type-check` PASS, `lint` PASS, `npm test` **105 total — 98 pass, 0 fail, 7 skipped**.
- **Sandeep (Day 1 security hardening)**: `type-check` PASS (0 errors), `lint` PASS (0 errors/warnings), `npm test` **108 total — 101 pass, 0 fail, 7 skipped** (`9254 ms`).
  - Verified `tests/unit/sandeep-day1-security.test.ts` (3/3 pass): teacher profile PUT allowlist + `institution_id` scoping, storage presign traversal + `isTenantKey` + folder blocking, student `[id]` cookie self-read + `account_access` allowlist + password strength + soft-delete with token revocation.
  - Note: 7 skipped tests are `RUN_LIVE_STAGING_TESTS`-gated tests requiring live PostgreSQL & Redis (no local `psql`/`redis-server` binary in VM; see `BLOCKERS.md` B-001).

## 10. 15-Day ERP Transformation — Day 2 Verification
- **Anupam (`3d8849a`)**: Migrations `014` & `015` + rollbacks, `scripts/seed-erp-rbac.ts`, `institution-deletion.ts` (`SAVEPOINT`), `backups` & `root-controls` real table names. `type-check` PASS.
- **Bilal (`c71cdac`)**: Structured `audit_logs` columns with `42703` fallback + recursive secret redaction. `type-check` PASS.
- **Sachin (`dbf6d22`)**: Shared `ModuleGate`, `PermissionGate`, `ModuleDisabledState`, `WorkspaceSwitcher`. `type-check` PASS.
- **Sandeep (Day 2 tests)**: `type-check` PASS, `lint` PASS, `npm test` **113 total — 106 pass, 0 fail, 7 skipped** (`8685 ms`). Verified `tests/unit/day2-audit-and-migrations.test.ts` (5/5 pass). Live PG execution deferred to CI (B-001).

## 11. 15-Day ERP Transformation — Day 3 Verification
- **Bilal (`d7420d1`)**: 7-step `permissions.ts`, `workspace.ts`, staff role resolution (`ACCOUNTANT` vs `TEACHER`), `rbac.ts`, fail-closed `features.ts`, hardened `requireStudentAccess`, 9 RBAC/approval/workspace APIs, plus unauthenticated `/api/auth/session` strict backward-compat fix.
- **Anupam (`998e9a3`)**: Migrations `016`, `017`, `018` + rollbacks.
- **Sachin (`874b416`)**: `RoleAuthContext`, `InstitutionContext` cache clearing, `logout.ts` workspace cleanup.
- **Sandeep (Day 3 tests)**: `type-check` PASS, `lint` PASS, `npm test` **119 total — 112 pass, 0 fail, 7 skipped** (`9353 ms`). Verified `tests/unit/day3-rbac-engine.test.ts` (6/6 pass) & `session-response.test.ts`.

## 12. 15-Day ERP Transformation — Day 4 Verification
- **Bilal (`c5e4cce`)**: Root owner enforcement on platform-mutating AI actions.
- **Anupam (`7362879`)**: `/api/institutions/[id]/modules`, `/api/superadmin/module-analytics`, `InstitutionModulesPanel`, `backfill-pilot-module-flags.sql`, `institutions`, `profile`, `status`, `provision-fresh` hardening.
- **Sachin (`5ac4e1d`)**: `/super-admin` redirect + `ERP Modules` tab in `InstitutionProfileView`.
- **Sandeep (Day 4 tests)**: `type-check` PASS, `lint` PASS, `npm test` **123 total — 116 pass, 0 fail, 7 skipped** (`8627 ms`). Verified `tests/unit/erp-module-toggles.test.ts` (4/4 pass).

## 13. 15-Day ERP Transformation — Day 5 Verification
- **Bilal (`57e6567`)**: Strict `institution_id` scoping in `/api/audit-logs`, removed raw `account_access.{assigned_role,permissions}` writes in `staff/[id]`.
- **Sachin (`c99e32b`)**: `/institution/{access,approvals,audit-logs}`, `RoleMatrixEditor`, `StaffRolesDrawer`, `ApprovalInbox`.
- **Anupam (`40b8c1e`)**: Linked campus Access Control from `InstitutionProfileView` ERP Modules tab.
- **Sandeep (Day 5 tests)**: `type-check` PASS, `lint` PASS, `npm test` **126 total — 119 pass, 0 fail, 7 skipped** (`9102 ms`). Verified `tests/unit/day5-access-and-audit.test.ts` (3/3 pass).

## 14. 15-Day ERP Transformation — Day 6 Verification
- **Sachin (`f8eae01`)**: Dynamic module-gated `InstitutionSidebar` + `WorkspaceSwitcher` in `InstitutionTopNav`.
- **Bilal (middleware)**: Expanded verified ERP subpaths for departmental staff while keeping APIs fail-closed.
- **Sandeep (Day 6 tests)**: `type-check` PASS, `lint` PASS, `npm test` **129 total — 122 pass, 0 fail, 7 skipped** (`9368 ms`). Verified `tests/unit/day6-shell-and-routing.test.ts` (3/3 pass).

## 15. 15-Day ERP Transformation — Day 7 Verification
- **Anupam**: `src/lib/db/counters.ts`, refactored `admission.service.ts` (zero runtime DDL, `FOR UPDATE` capacity check), 5 admissions APIs, `total_annual_fee` finance handoff, `/institution/admissions/page.tsx`.
- **Sandeep**: `tests/unit/admissions-finance-handoff.test.ts` (3/3 pass). `type-check` PASS, `lint` PASS, `npm test` **132 total — 125 pass, 0 fail, 7 skipped** (`9829 ms`).

## 16. 15-Day ERP Transformation — Days 8–15 Final Audit (`feat/erp-15-day-consolidated`)
- **TypeScript (`npm run type-check`)**: **Passed — 0 errors**.
- **ESLint (`npm run lint`)**: **Passed — 0 errors, 0 warnings**.
- **Unit & Integration Suite (`npm test`, offline CI env)**: **Passed — 136 total: 129 pass, 0 fail, 7 skipped** (`9424 ms`).
  - Caught & fixed `src/app/api/institution/examinations/[id]/hall-tickets/route.ts` to use `fallbackOnOptionalError([])` (static DB outage propagation check).
  - Caught & fixed `src/app/api/auth/session/route.ts` to preserve exact unauthenticated JSON payload shape.
- **Dependency Audit (`npm audit --audit-level=high`)**: **Passed — 0 vulnerabilities**.
- **Production Build (`npm run build`)**: **Passed — `Next.js 16.5.1 (Turbopack)`, 73/73 static & dynamic pages compiled cleanly** (after adding `ToastProvider`/`RoleAuthProvider`/`InstitutionProvider` to `src/app/student/layout.tsx`).
- **Mobile Repo Isolation (`stu-Teach`)**: Verified `git status -s` completely clean (0 edits).
- **Pending CI Live Verification**: 7 `RUN_LIVE_STAGING_TESTS` tests + live PostgreSQL 16 execution of migrations `014`–`018` and `seed-erp-rbac.ts` (tracked in `BLOCKERS.md` B-001).

## 17. Centralized 12-Portal Selection & One-Click Launch (`6bd3f4d`)
- **TypeScript (`npm run type-check`)**: **Passed — 0 errors**.
- **ESLint (`npm run lint`)**: **Passed — 0 errors, 0 warnings**.
- **Unit & Integration Suite (`npm test`, offline CI env)**: **Passed — 141 total: 134 pass, 0 fail, 7 skipped**.
  - Verified `tests/unit/portal-selection-and-auth.test.ts` (5/5 pass): all 12 portals registered, open-redirect sanitization, fail-closed `MODULE_REGISTRY` + RBAC checks, multi-role workspace switching, payroll-only redirect, `student_web_portal` gate, and preserved mobile Bearer login contract.
- **Production Build (`npm run build`)**: **Passed — `Next.js 16.5.1 (Turbopack)`, 74/74 routes compiled cleanly** (including `/portals`).

