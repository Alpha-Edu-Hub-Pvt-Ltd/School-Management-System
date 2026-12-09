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

## Execution Status
- `npx prisma generate`: **Passed** (`v5.22.0`).
- Live PostgreSQL migration application & rollback rehearsal: **UNVERIFIED** locally (`psql` is not installed and Docker daemon is not running).

## Backward-Compatibility & Rollback Notes
- `007_soft_archive_columns.sql` uses `ADD COLUMN IF NOT EXISTS` with safe defaults (`'active'`, `NOW()`), so it can be applied online prior to deploying application code.
- Rollback (if required):
  ```sql
  ALTER TABLE institutional_notices
    DROP COLUMN IF EXISTS status,
    DROP COLUMN IF EXISTS updated_at;
  ```
