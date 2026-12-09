#!/usr/bin/env bash
set -euo pipefail

# Native WSL Ubuntu Staging Setup (Zero Docker, 100% Free)
# Configures PostgreSQL on 127.0.0.1:5433 and Redis on 127.0.0.1:6380

PG_CONF=$(ls /etc/postgresql/*/main/postgresql.conf | head -n 1)
sed -i 's/^port = .*/port = 5433/' "$PG_CONF"
sed -i "s/^#*listen_addresses = .*/listen_addresses = '127.0.0.1,::1'/" "$PG_CONF"

sed -i 's/^port .*/port 6380/' /etc/redis/redis.conf
sed -i 's/^# *requirepass .*/requirepass staging_local_redis_pass/' /etc/redis/redis.conf
if ! grep -q '^requirepass ' /etc/redis/redis.conf; then
  echo 'requirepass staging_local_redis_pass' >> /etc/redis/redis.conf
fi

service postgresql restart
service redis-server restart

su - postgres -c "psql -p 5433 -tc \"SELECT 1 FROM pg_roles WHERE rolname='alpha_staging'\" | grep -q 1 || psql -p 5433 -c \"CREATE ROLE alpha_staging WITH LOGIN PASSWORD 'staging_local_password_only' SUPERUSER;\""
su - postgres -c "psql -p 5433 -tc \"SELECT 1 FROM pg_database WHERE datname='alpha_staging_db'\" | grep -q 1 || psql -p 5433 -c \"CREATE DATABASE alpha_staging_db OWNER alpha_staging;\""
su - postgres -c "psql -p 5433 -tc \"SELECT 1 FROM pg_database WHERE datname='alpha_staging_restore_db'\" | grep -q 1 || psql -p 5433 -c \"CREATE DATABASE alpha_staging_restore_db OWNER alpha_staging;\""

PGPASSWORD=staging_local_password_only psql -h 127.0.0.1 -p 5433 -U alpha_staging -d alpha_staging_db -c "SELECT version();"
redis-cli -h 127.0.0.1 -p 6380 -a staging_local_redis_pass ping
