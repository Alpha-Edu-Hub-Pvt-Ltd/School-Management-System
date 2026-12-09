# Production Release Checklist

## Completed on `security/production-readiness-v2`
- [x] Branch created from `fe5307f` without touching `main` or production DB/settings
- [x] Critical AI Assistant `delete_institution`/`purge_institution` & regex auto-delete eliminated
- [x] Student/accountant AI data leakage fixed (`institutional_exam_marks` scoped to `actor.userId` for students)
- [x] Physical `DELETE FROM` workflows converted to soft-archive/deactivation + `007_soft_archive_columns.sql`
- [x] Billing verification client `amount` fallback removed
- [x] CSP `'unsafe-eval'` removed; `alpha_session` cookies hardened (`httpOnly`, `sameSite: 'lax'`, `secure`)
- [x] SMTP `rejectUnauthorized: false` removed; hardcoded Supabase fallback URL/key removed
- [x] Signed single-use HMAC confirmation tokens added for sensitive AI actions (no raw boolean bypass)
- [x] CSRF Origin & `Sec-Fetch-Site` validation enforced in `src/middleware.ts`
- [x] Active `GET` handlers updated to exclude soft-archived records + restore workflow added
- [x] `npm test` (64/70 offline CI passed, 6 live-gated skipped), live WSL tests (`69/70 passed, 0 failed`), `tsc --noEmit` (`0` errors), `eslint src tests` (`0` errors, `0` warnings), `npm run build` (`Next.js 16.5.1` Turbopack passed)
- [x] Native WSL Ubuntu PostgreSQL 18.7 & Redis 8.0.5 staging setup (`scripts/staging-wsl-setup.sh`, zero Docker)
- [x] Real `pg_dump` / `pg_restore`, `001`–`007` operational SQL migrations, `007` idempotency, and `force-institution-password-reset.sql` rehearsal passed
- [x] Two-process HTTP cross-instance logout (`3010` ↔ `3011`) backed by live Redis 8 passed (plus `ensureRedisConnected` `lazyConnect` fix)
- [x] Live Postgres multi-school isolation, soft-archive/restore (`/api/institutions/[id]` + notices + marks preservation), distributed Redis AI confirmation nonce replay, and concurrent duplicate Razorpay webhook crediting verified
- [x] Playwright Chromium E2E passed (`10/10` across desktop `1440×900` and mobile `Pixel 7`)
- [x] All `36` `npm audit` vulnerabilities remediated (`next@16.5.1`, `react@19.3.1`, `@clerk/nextjs@7.12.4`, `zod@4.6.7`, `eslint@10.16.0`, and `fflate@0.8.4` replacing `xlsx`/`exceljs` → **`0` vulnerabilities**)
- [x] Deferred customer-facing Google OAuth & Razorpay checkout gated disabled by default (`ENABLE_GOOGLE_OAUTH=false`, `ENABLE_RAZORPAY_CHECKOUT=false`, verified by `tests/integration/deferred-gates.test.ts`)
- [x] Live read-only HTTPS & header verification on `https://alphaeduhub.in` passed

## Post-Release / Optional Gate Enablement (For 100/100 When Credentials Configured)
- [ ] Run interactive Google OAuth login test against staging before setting `ENABLE_GOOGLE_OAUTH=true` / `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH=true`
- [ ] Run live Razorpay Sandbox API (`rzp_test_*`) tests on staging before setting `ENABLE_RAZORPAY_CHECKOUT=true` / `NEXT_PUBLIC_ENABLE_RAZORPAY_CHECKOUT=true`
- [x] Confirm all required Vercel environment variables are documented (see `STAGING_SETUP.md`)

## Deployment & Rollback Summary
1. **Before Deploying**: Apply idempotent operational SQL (`prisma/operational/001`–`007`) against target PostgreSQL (`007_soft_archive_columns.sql` uses `ADD COLUMN IF NOT EXISTS`).
2. **Deploy**: Merge approved `security/production-readiness-v2` into `main` only upon explicit release approval; keep `ENABLE_GOOGLE_OAUTH` and `ENABLE_RAZORPAY_CHECKOUT` unset/`false` until staged external verification completes.
3. **Rollback**: Redeploy previous Vercel production artifact (`fe5307f`); `007_soft_archive_columns.sql` additive columns (`status`, `updated_at`) remain backward-compatible or can be rolled back per `DATABASE_MIGRATION_REPORT.md`.
