# Alpha Edu Hub

Multi-tenant school management for institution administrators, faculty, and platform operators. The web application uses Next.js 14, React, TypeScript, Prisma, and PostgreSQL. Students and parents use the mobile portal.

## Local setup

Use Node.js 22 LTS, npm, and PostgreSQL 16 or later with the `psql` and `pg_dump` clients. Create an empty PostgreSQL database and a role that can run migrations and install `pgcrypto` and `uuid-ossp`. Use a local or disposable database for development and tests.

1. Run `npm ci` and copy `.env.example` to `.env`.
2. Point `DATABASE_URL` and `DIRECT_URL` at the local database. `SUPABASE_DATABASE_URL` is the operational application's override. For a single local database, use the same connection string for all three.
3. Set `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `SESSION_SECRET` to separate random values. Generate each value with `openssl rand -hex 32`. Set `NEXT_PUBLIC_APP_URL=http://localhost:3000` and `NEXT_PUBLIC_APP_DOMAIN=localhost:3000`.
4. Export the local database URLs in your shell. Ensure any inherited variables refer to the same local database before running the following commands in order.

```sh
npm run db:migrate
./scripts/migrate-operational.sh
npm run db:seed
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login). The readiness probe is at `/api/health/ready`. The seed provides plans. Provision institutions and login accounts through enrollment or the administrative console. To sign in as a platform administrator, configure Supabase Google OAuth and add your verified Google account to `SUPERADMIN_GOOGLE_EMAILS`.

## Tests

With the local environment exported, run:

```sh
npm test
npm run type-check
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npx playwright test --project=mobile-chrome
```

The Playwright journeys use API fixtures. Use an isolated PostgreSQL installation and synthetic accounts to test persistence and authenticated flows. Avoid running separate Playwright commands against the same artifact directory concurrently.

## Upgrading existing data and resetting institution passwords

1. Schedule a maintenance window and verify you have permission to access the target. Take a full, access-restricted `pg_dump` of each populated database before applying migrations. Verify the dump with `pg_restore --list` and retain it according to your credential-handling policy. Backups made before the cleanup can contain legacy credentials.
2. Apply the Prisma migrations and then the operational scripts in the order under Local setup. If your deployment has a separately managed or partially baselined schema, compare it against the migrations on a restored copy first. Existing duplicate class or marks keys need review before adding their unique indexes.
3. Set new signing secrets on every app instance and ensure OTP email delivery is configured. Disable traffic to old application instances during the transition so they cannot write legacy credentials again.
4. After confirming the backup, apply the forced-reset script to the operational database. The query prints the exact number of rows it updated.

```sh
PGDATABASE="$SUPABASE_DATABASE_URL" psql -X -v ON_ERROR_STOP=1 --single-transaction --file scripts/force-institution-password-reset.sql
```

An affected administrator must use **Forgot Password** to set a new password. The script preserves institution rows and non-password note fields. A repeat run reports zero updates once all plaintext values are blanked.

Use verified TLS for remote database connections. Set `DATABASE_CA_CERT` if the operational PostgreSQL pool needs a private CA. For multi-instance deployments, configure Redis and enable `REDIS_FAIL_CLOSED=true` for shared session revocation. Set `GOOGLE_OAUTH_CLIENT_ID` when using the direct Google ID-token endpoint. Configure verified SMTP or Resend delivery, and supply Razorpay or Groq credentials only when those integrations are enabled.
