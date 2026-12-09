# Backup & Restore Report

## Execution Status — PASSED (PostgreSQL 18.7 in WSL Ubuntu)
Executed via `scripts/rehearse-migrations-and-backup.sh` against isolated databases `alpha_staging_db` and `alpha_staging_restore_db` (`127.0.0.1:5433`):

1. **Migrations & Synthetic Two-School Seed (`alpha_staging_db`)**:
   - Applied `001_initial_schema.sql` through `007_soft_archive_columns.sql` cleanly, then re-ran `007_soft_archive_columns.sql` to verify idempotency (exit code `0`).
   - Seeded `prisma/seeds/two-school-synthetic.sql`.
   - **Pre-Backup Counts**: `institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2`.
2. **Backup (`pg_dump`) & Restore (`pg_restore`) into `alpha_staging_restore_db`**:
   - Created custom-format dump (`/tmp/alpha_staging_backup.dump`) and restored cleanly with `--clean --if-exists --no-owner --no-acl`.
   - **Post-Restore Counts**: `institutions: 2`, `platform_users: 3`, `institutional_staff: 2`, `institutional_students: 3`, `institutional_classes: 2` (100% match).
3. **Forced Institution Password Reset Rehearsal (`scripts/force-institution-password-reset.sql`)**:
   - Updated synthetic school `11111111-...` with `notes = '{"temporary_password":"OldTemp123!","onboarding_note":"Keep this preserved"}'`.
   - Executed `force-institution-password-reset.sql` on `alpha_staging_restore_db`:
     - `institution_rows_changed: 1`
     - `11111111-...`: `must_reset_password = t`, `notes = {"onboarding_note": "Keep this preserved", "temporary_password": ""}` (unrelated note preserved; temporary password cleared)
     - `22222222-...`: `must_reset_password = f` (unaffected school untouched).
