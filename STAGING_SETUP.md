# Staging & Environment Setup Guide

## Required Environment Variables (Do Not Commit Secret Values)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL pooler connection string |
| `DIRECT_URL` | Direct PostgreSQL connection string for Prisma migrations |
| `SUPABASE_DATABASE_URL` | PostgreSQL connection string used by `src/lib/db.ts` |
| `DATABASE_CA_CERT` | Supabase Root CA PEM certificate (`-----BEGIN CERTIFICATE-----...`) |
| `JWT_SECRET` | Random secret >= 32 characters for root session JWTs |
| `JWT_REFRESH_SECRET` | Random secret >= 32 characters for refresh tokens |
| `SESSION_SECRET` | Random secret >= 32 characters for `alpha_session` HMAC signing |
| `SUPERADMIN_GOOGLE_EMAILS` | Comma-separated allowlist of authorized Super Admin Google emails |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project HTTPS URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/publishable key |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase admin key |
| `REDIS_URL` | Shared Redis URL for cross-instance session revocation & rate limiting |
| `REDIS_FAIL_CLOSED` | Set to `true` in staging/production so unverifiable sessions fail closed during Redis outage |
| `RAZORPAY_KEY_ID` | Razorpay test/live Key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay test/live Key Secret |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC-SHA256 secret |
| `NEXT_PUBLIC_APP_URL` | Deployment origin URL (e.g. `https://staging.alphaeduhub.in`) |
| `NEXT_PUBLIC_APP_DOMAIN` | Deployment hostname (e.g. `staging.alphaeduhub.in`) |
| `ENABLE_GOOGLE_OAUTH` / `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH` | Keep `false` (default) in production until Google OAuth staging verification passes |
| `ENABLE_RAZORPAY_CHECKOUT` / `NEXT_PUBLIC_ENABLE_RAZORPAY_CHECKOUT` | Keep `false` (default) in production until live Razorpay `rzp_test_*` sandbox verification passes |

## Native Free WSL Ubuntu Staging Setup (Zero Docker)
PostgreSQL 18.7 (`127.0.0.1:5433`) and Redis 8.0.5 (`127.0.0.1:6380`) are configured in WSL Ubuntu via `scripts/staging-wsl-setup.sh`.

1. Start/verify native WSL Postgres & Redis (note: Windows suspends WSL Ubuntu when zero WSL processes remain open, so keep a WSL shell or sleep process active while Windows Node/Playwright processes connect to `127.0.0.1:5433` / `6380`):
   ```powershell
   wsl -d Ubuntu -u root -- bash /mnt/c/Users/pc/Downloads/alphaEduHub/scripts/staging-wsl-setup.sh
   # Optional keepalive handle in a separate PowerShell window while testing from Windows:
   # wsl -d Ubuntu -u root -- exec sleep 600
   ```
2. Run migrations, two-school synthetic seeding, and backup/restore rehearsal:
   ```powershell
   wsl -d Ubuntu -u root -- bash /mnt/c/Users/pc/Downloads/alphaEduHub/scripts/rehearse-migrations-and-backup.sh
   ```
3. Run live DB + Redis integration suite + Playwright desktop/mobile E2E (`TEST_BASE_URL=http://localhost:3015` avoids port `3000` collisions):
   ```powershell
   $env:RUN_LIVE_STAGING_TESTS="true"
   $env:DATABASE_URL="postgresql://alpha_staging:staging_local_password_only@127.0.0.1:5433/alpha_staging_db"
   $env:SUPABASE_DATABASE_URL=$env:DATABASE_URL
   $env:REDIS_URL="redis://:staging_local_redis_pass@127.0.0.1:6380"
   $env:JWT_SECRET="test-jwt-secret-at-least-32-characters-long-123456"
   $env:SESSION_SECRET="test-session-secret-at-least-32-characters-long-12"
   node -r tsconfig-paths/register --import tsx --test --test-force-exit tests/unit/*.test.ts tests/integration/*.test.ts
   npx playwright test --project=chromium-desktop --project=mobile-chrome
   ```

## Multi-Instance Logout Verification
1. Start Instance A on port `3001` and Instance B on port `3002`, both pointing to the same `REDIS_URL`.
2. Sign in on Instance A (`3001`) and verify an authenticated API request succeeds on Instance B (`3002`).
3. Call `POST /api/auth/logout` on Instance A (`3001`).
4. Confirm the old token is immediately rejected (`401`) on Instance B (`3002`).
5. Stop `alpha-redis` with `REDIS_FAIL_CLOSED=true` and confirm requests fail closed instead of accepting unverified tokens.
