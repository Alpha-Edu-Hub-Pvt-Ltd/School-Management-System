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

## Windows Local Docker Diagnosis & Startup Checklist
- **Diagnosed state**: `C:\Program Files\Docker\Docker\Docker Desktop.exe` is installed, but Windows service `com.docker.service` is `Stopped` (`StartType: Manual`), `psql` and `redis-server` are not installed natively on PATH, and Playwright Chromium browsers are not installed under `%LOCALAPPDATA%\ms-playwright`.
- **Manual steps to bring up isolated local staging**:
  1. Launch Docker Desktop as Administrator (or start the service in an elevated PowerShell):
     ```powershell
     Start-Service com.docker.service
     Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
     ```
  2. Wait until `docker info` succeeds, then start the disposable staging Postgres (port `5433`) and Redis (port `6380`):
     ```powershell
     docker compose -f docker-compose.staging.yml up -d
     ```
  3. Copy `.env.staging.example` to `.env.local` (never using production credentials) and apply schema + synthetic two-school seed:
     ```powershell
     Copy-Item .env.staging.example .env.local
     npx prisma migrate deploy
     Get-Content prisma/operational/001_initial_schema.sql,prisma/operational/002_institution_password_reset.sql,prisma/operational/003_module_tables.sql,prisma/operational/004_module_columns.sql,prisma/operational/005_payment_receipt_details.sql,prisma/operational/006_assignment_roster.sql,prisma/operational/007_soft_archive_columns.sql,prisma/seeds/two-school-synthetic.sql | docker exec -i alpha_staging_postgres psql -U alpha_staging -d alpha_staging_db
     ```
  4. Install Playwright Chromium and run E2E tests:
     ```powershell
     npx playwright install chromium
     npm run test:e2e
     ```

## Multi-Instance Logout Verification
1. Start Instance A on port `3001` and Instance B on port `3002`, both pointing to the same `REDIS_URL`.
2. Sign in on Instance A (`3001`) and verify an authenticated API request succeeds on Instance B (`3002`).
3. Call `POST /api/auth/logout` on Instance A (`3001`).
4. Confirm the old token is immediately rejected (`401`) on Instance B (`3002`).
5. Stop `alpha-redis` with `REDIS_FAIL_CLOSED=true` and confirm requests fail closed instead of accepting unverified tokens.
