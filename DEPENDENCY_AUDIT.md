# Dependency Audit

## Audit Execution Status
- **Command**: `npm audit --json` (executed with a 15-second timeout)
- **Result**: **UNVERIFIED** (`NPM_AUDIT_TIMEOUT` — npm registry audit endpoint did not respond within the timeout in this local environment).

## Observed Package Manifest Highlights (`package.json` / `package-lock.json`)
- **Core Runtime**: `next@14.2.35`, `react@18.3.1`, `@prisma/client@5.18.0`, `pg@8.23.1`, `ioredis@5.4.1`, `jose@5.8.0`, `bcryptjs@2.4.3`, `zod@3.23.8`, `razorpay@2.9.4`, `dompurify@3.1.6`
- **Action Required Before Release**:
  Run `npm audit --json > audit-report.json` in CI (GitHub Actions) or a connected staging runner, review any `high` or `critical` advisories (paying particular attention to transitive dependencies of `xlsx@0.18.5` and `eslint@8.57.0`), and update/patch before promotion.
