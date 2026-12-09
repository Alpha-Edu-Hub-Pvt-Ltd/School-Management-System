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
- [x] `npm test` (60/60 passed), `tsc --noEmit` (0 errors), `next lint` (0 errors, 0 warnings), `npm run build` (passed)
- [x] Native WSL Ubuntu PostgreSQL 18.7 & Redis 8.0.5 staging setup (`scripts/staging-wsl-setup.sh`, zero Docker)
- [x] Real `pg_dump` / `pg_restore`, `001`–`007` operational SQL migrations, `007` idempotency, and `force-institution-password-reset.sql` rehearsal passed
- [x] Two-process HTTP cross-instance logout (`3010` ↔ `3011`) backed by live Redis 8 passed (plus `ensureRedisConnected` `lazyConnect` fix)
- [x] Live Postgres multi-school isolation, soft-archive/restore, and concurrent duplicate Razorpay webhook crediting verified (64/65 live tests passed, 0 failed)
- [x] Playwright Chromium E2E passed (`10/10` across desktop `1440×900` and mobile `Pixel 7`)
- [x] `npm audit --json` completed and `npm audit fix` patched 11 non-breaking vulnerabilities (`36 → 25`)
- [x] Live read-only HTTPS & header verification on `https://alphaeduhub.in` passed

## Remaining Blockers Before Merging to `main` & Production Deploy
- [ ] Upgrade/remediate remaining 25 semver-major/`xlsx` advisories (`next@14.2.35` Critical, `xlsx@0.18.5` High, `@clerk/nextjs`, `zod`, `exceljs`) or formally track risk acceptance
- [ ] Execute interactive Google OAuth consent sign-in test against a staging Google test account & Supabase redirect URL
- [ ] Execute live Razorpay Sandbox API calls (`api.razorpay.com`) using `rzp_test_*` credentials on staging
- [ ] Confirm all required Vercel environment variables are set (see `STAGING_SETUP.md`)
