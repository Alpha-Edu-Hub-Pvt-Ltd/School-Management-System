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

## Isolated Local Staging via Docker (Recommended)
```bash
docker run -d --name alpha-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=alpha_staging -p 5432:5432 postgres:16
docker run -d --name alpha-redis -p 6379:6379 redis:7-alpine
npx prisma migrate deploy
bash scripts/migrate-operational.sh
psql "postgresql://postgres:postgres@localhost:5432/alpha_staging" -f prisma/operational/007_soft_archive_columns.sql
```

## Multi-Instance Logout Verification
1. Start Instance A on port `3001` and Instance B on port `3002`, both pointing to the same `REDIS_URL`.
2. Sign in on Instance A (`3001`) and verify an authenticated API request succeeds on Instance B (`3002`).
3. Call `POST /api/auth/logout` on Instance A (`3001`).
4. Confirm the old token is immediately rejected (`401`) on Instance B (`3002`).
5. Stop `alpha-redis` with `REDIS_FAIL_CLOSED=true` and confirm requests fail closed instead of accepting unverified tokens.
