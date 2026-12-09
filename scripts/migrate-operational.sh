#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
database_url=${SUPABASE_DATABASE_URL:-${DIRECT_URL:-${DATABASE_URL:-}}}
if [[ -z "$database_url" ]]; then
  echo 'Export the operational PostgreSQL URL before running migrations.' >&2
  exit 1
fi

for migration in prisma/operational/*.sql; do
  printf 'Applying %s\n' "$migration"
  PGDATABASE="$database_url" psql -X -v ON_ERROR_STOP=1 --single-transaction --file "$migration"
done
