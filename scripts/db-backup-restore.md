# Database Backup & Selective Restore Runbook

## 1. Automated Backups (Cloudflare R2)
- Workflow: `.github/workflows/db-backup-r2.yml`
- Schedule: Every **6 hours** (`0 */6 * * *` UTC) + manual trigger via GitHub Actions (`workflow_dispatch`).
- Format: Compressed PostgreSQL custom archive (`pg_dump --format=custom --compress=9`), verified with `pg_restore --list` before upload.
- Retention: **30 days** in Cloudflare R2 (`alpha-eduhub-storage/backups/`).

### Required GitHub Repository Secrets
Add these under **GitHub → Repo → Settings → Secrets and variables → Actions**:
- `DIRECT_URL` (Supabase direct connection string on port `5432`)
- `R2_ENDPOINT` (`https://d056ee027ebfd758adbfc37eb04c822a.r2.cloudflarestorage.com`)
- `R2_BUCKET_NAME` (`alpha-eduhub-storage`)
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

---

## 2. Selective Restore for ONE Institution (Without Overwriting Live Production)

Never restore a full `.dump` directly over the live production database if other schools have newer transactions.

1. **Download the target backup from R2:**
   ```bash
   aws s3 cp "s3://alpha-eduhub-storage/backups/alphaeduhub_YYYY-MM-DD_HH-MM.dump" ./restore.dump \
     --endpoint-url "$R2_ENDPOINT"
   ```

2. **Restore into a temporary/staging Postgres database:**
   ```bash
   pg_restore --no-owner --no-acl --dbname="$TEMP_DATABASE_URL" ./restore.dump
   ```

3. **Extract & re-insert ONLY the affected school (`<INSTITUTION_ID>`):**
   Query `$TEMP_DATABASE_URL` for the lost `institution_id` rows (starting with `institutions`, then `institutional_classes`, `institutional_staff`, `institutional_students`, `institutional_fee_receipts`, `institutional_examinations`, etc.) and insert them into production with `ON CONFLICT DO NOTHING`.

4. **Soft-deleted Institutions / Students (No backup needed):**
   - Institutions: `UPDATE institutions SET status = 'active' WHERE id = '<INSTITUTION_ID>';`
   - Students: `UPDATE institutional_students SET deleted_at = NULL WHERE id = '<STUDENT_ID>';`
