#!/bin/bash
# Idempotent: gives Supabase service roles the POSTGRES_PASSWORD and ensures a `postgres` role exists.
# Runs (1) once on first init as /docker-entrypoint-initdb.d/zz-noxcloud-roles.sh (after the image's own
# migrate.sh created the roles) and (2) on every deploy via `docker exec noxcloud_db bash /noxcloud-roles.sh`
# so an already initialized volume is repaired in place. Never drops or resets anything.
set -euo pipefail
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD missing}"
psql -v ON_ERROR_STOP=1 -v pw="$POSTGRES_PASSWORD" -U supabase_admin -d postgres <<'SQL'
SELECT format('CREATE ROLE postgres LOGIN SUPERUSER CREATEDB CREATEROLE PASSWORD %L', :'pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') \gexec
ALTER ROLE supabase_admin WITH PASSWORD :'pw';
ALTER ROLE postgres WITH LOGIN PASSWORD :'pw';
ALTER ROLE authenticator WITH LOGIN PASSWORD :'pw';
ALTER ROLE supabase_auth_admin WITH LOGIN PASSWORD :'pw';
ALTER ROLE supabase_storage_admin WITH LOGIN PASSWORD :'pw';
SQL
echo "[roles] service role passwords set"
