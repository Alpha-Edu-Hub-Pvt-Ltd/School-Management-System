# Database Migration Report

## Migration Inventory
1. **Prisma Schema & Migrations**:
   - `prisma/schema.prisma`
   - `prisma/migrations/20261209000100_sync_application_models/migration.sql`
2. **Operational SQL Migrations (`prisma/operational/`)**:
   - `001_initial_schema.sql`
   - `002_institution_password_reset.sql`
   - `003_module_tables.sql`
   - `004_module_columns.sql`
   - `005_payment_receipt_details.sql`
   - `006_assignment_roster.sql`
   - `007_soft_archive_columns.sql` *(added on `security/production-readiness-v2` — adds `status` and `updated_at` to `institutional_notices` with `ADD COLUMN IF NOT EXISTS`)*
3. **Migration Runner**: `scripts/migrate-operational.sh`
4. **Forced Institution Password Reset Script**: `scripts/force-institution-password-reset.sql` (requires PostgreSQL 16+ for `IS JSON OBJECT`).

## Execution Status — PASSED (PostgreSQL 18.7 in WSL Ubuntu)
- `npx prisma generate`: **Passed** (`v5.22.0`).
- **Operational SQL Migration Rehearsal (`scripts/rehearse-migrations-and-backup.sh` on `127.0.0.1:5433` `alpha_staging_db`)**: **Passed** — applied `001_initial_schema.sql` through `007_soft_archive_columns.sql` cleanly, then re-ran `007_soft_archive_columns.sql` to verify idempotency (exit code `0`).
- **Synthetic Two-School Seeding (`prisma/seeds/two-school-synthetic.sql`)**: **Passed** (`institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2`).
- **Backup & Restore into `alpha_staging_restore_db`**: **Passed** (`pg_dump` + `pg_restore --clean --if-exists --no-owner --no-acl` yielded identical `2|3|2|3|2` row counts).
- **Forced Institution Password Reset (`scripts/force-institution-password-reset.sql`)**: **Passed** on `alpha_staging_restore_db` (`institution_rows_changed: 1`, `must_reset_password = t`, unrelated JSON `onboarding_note` preserved, unaffected second school untouched).

## Backward-Compatibility & Rollback Notes
- `007_soft_archive_columns.sql` uses `ADD COLUMN IF NOT EXISTS` with safe defaults (`'active'`, `NOW()`), so it can be applied online prior to deploying application code.
- Rollback (if required):
  ```sql
  ALTER TABLE institutional_notices
    DROP COLUMN IF EXISTS status,
    DROP COLUMN IF EXISTS updated_at;
  ```
