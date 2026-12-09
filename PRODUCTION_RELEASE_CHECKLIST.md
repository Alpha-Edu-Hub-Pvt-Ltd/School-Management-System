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
- [x] Disposable `docker-compose.staging.yml`, `.env.staging.example`, `prisma/seeds/two-school-synthetic.sql`, and CI security gates added
- [x] Live read-only HTTPS & header verification on `https://alphaeduhub.in` passed

## Remaining Conditions Before Merging to `main` & Production Deploy
- [ ] Run `npm audit --json` in CI/connected host and resolve any High/Critical advisories
- [ ] Execute `BACKUP_RESTORE_REPORT.md` rehearsal against restored staging PostgreSQL 16+ backup
- [ ] Verify Google OAuth login & logout across two staging app instances backed by shared Redis (and test `REDIS_FAIL_CLOSED=true` outage behavior)
- [ ] Verify Razorpay test-mode payment link, order verification, and webhook retry idempotency on staging
- [ ] Execute multi-school runtime tests with synthetic School A & School B accounts across all 6 roles
- [ ] Confirm all required Vercel environment variables are set (see `STAGING_SETUP.md`)
