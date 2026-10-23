#!/bin/bash
# Runs once on first DB init (docker-entrypoint-initdb.d). Sets passwords for service login roles.
set -euo pipefail
psql -v ON_ERROR_STOP=1 -U supabase_admin -d postgres <<SQL
ALTER USER authenticator WITH PASSWORD '${POSTGRES_PASSWORD}';
ALTER USER supabase_auth_admin WITH PASSWORD '${POSTGRES_PASSWORD}';
ALTER USER supabase_storage_admin WITH PASSWORD '${POSTGRES_PASSWORD}';
SQL
