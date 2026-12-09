# Backup & Restore Report

## Execution Status
- **Result**: **UNVERIFIED** locally (`psql`/`pg_dump`/`pg_restore` not installed; Docker Desktop daemon not running).

## Required Staging Rehearsal Procedure
Before deploying to production:
1. Take a snapshot/dump of the source database (never modify production):
   ```bash
   pg_dump "$SOURCE_READONLY_URL" --format=custom --no-owner --no-acl -f backup_pre_release.dump
   ```
2. Restore into an isolated staging PostgreSQL 16+ database:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$STAGING_DATABASE_URL" backup_pre_release.dump
   ```
3. Run migrations and forced password reset rehearsal:
   ```bash
   npx prisma migrate deploy
   bash scripts/migrate-operational.sh
   psql "$STAGING_DATABASE_URL" -f prisma/operational/007_soft_archive_columns.sql
   psql "$STAGING_DATABASE_URL" -f scripts/force-institution-password-reset.sql
   ```
4. Verify:
   - Row counts across `institutions`, `institutional_students`, `institutional_staff`, `institutional_exam_marks`, `institutional_fee_receipts` match pre-migration counts.
   - Non-`temporary_password` JSON keys inside `institutions.notes` are preserved.
   - Affected admins receive a reset OTP and can complete password reset + login.
