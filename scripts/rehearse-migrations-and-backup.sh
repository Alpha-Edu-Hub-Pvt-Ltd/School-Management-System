#!/usr/bin/env bash
set -euo pipefail

export PGPASSWORD=staging_local_password_only
REPO=/mnt/c/Users/pc/Downloads/alphaEduHub

service postgresql start >/dev/null 2>&1 || true
service redis-server start >/dev/null 2>&1 || true

# 1. Apply operational SQL migrations in sequence
for f in "$REPO"/prisma/operational/*.sql; do
  echo "Applying $(basename "$f")..."
  psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db -v ON_ERROR_STOP=1 -f "$f"
done

# 2. Verify repeated execution idempotency of 007_soft_archive_columns.sql
echo "Re-applying 007_soft_archive_columns.sql (idempotency check)..."
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db -v ON_ERROR_STOP=1 -f "$REPO/prisma/operational/007_soft_archive_columns.sql"

# 3. Seed two isolated synthetic schools & all roles
echo "Seeding synthetic two-school data..."
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db -v ON_ERROR_STOP=1 -f "$REPO/prisma/seeds/two-school-synthetic.sql"

echo "Source staging DB counts:"
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db -c \
  "SELECT (SELECT count(*) FROM institutions) AS insts,
          (SELECT count(*) FROM platform_users) AS pusers,
          (SELECT count(*) FROM institutional_staff) AS staff,
          (SELECT count(*) FROM institutional_students) AS students,
          (SELECT count(*) FROM institutional_classes) AS classes;"

# 4. Real pg_dump backup and pg_restore into separate disposable DB
echo "Creating pg_dump backup..."
pg_dump -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db --format=custom --no-owner --no-acl -f /tmp/alpha_staging_backup.dump

echo "Restoring into alpha_staging_restore_db..."
pg_restore -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_restore_db --clean --if-exists --no-owner --no-acl /tmp/alpha_staging_backup.dump

echo "Restored DB counts:"
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_restore_db -c \
  "SELECT (SELECT count(*) FROM institutions) AS insts,
          (SELECT count(*) FROM platform_users) AS pusers,
          (SELECT count(*) FROM institutional_staff) AS staff,
          (SELECT count(*) FROM institutional_students) AS students,
          (SELECT count(*) FROM institutional_classes) AS classes;"

# 5. Rehearse forced institution password reset script on restored DB (with synthetic JSON note)
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_restore_db -c \
  "UPDATE institutions SET notes = '{\"temporary_password\":\"OldTemp123!\",\"onboarding_note\":\"Keep this preserved\"}' WHERE id = '11111111-1111-4111-8111-111111111111';"

echo "Running force-institution-password-reset.sql on restored DB..."
psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_restore_db -v ON_ERROR_STOP=1 -f "$REPO/scripts/force-institution-password-reset.sql"

psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_restore_db -c \
  "SELECT id, must_reset_password, notes FROM institutions ORDER BY id;"
