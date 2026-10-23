#!/bin/sh
# NoxCloud production schema runner (one-shot container).
# - Applies init_schema.sql ONLY when the database has never been initialised.
# - Then applies deploy/migrations/*.sql files that were not applied before (forward-only, additive).
# - Never drops or truncates anything. Safe to run on every deploy.
set -eu
PSQL="psql -v ON_ERROR_STOP=1 -X -q"

echo "[migrate] waiting for auth and storage schemas (created by their own services)..."
i=0
until [ "$($PSQL -tAc "select (to_regclass('auth.users') is not null and to_regclass('storage.objects') is not null and to_regclass('storage.buckets') is not null)::int")" = "1" ]; do
  i=$((i+1)); [ $i -gt 120 ] && { echo "[migrate] timeout waiting for auth/storage"; exit 1; }
  sleep 5
done

$PSQL -c "CREATE TABLE IF NOT EXISTS public.noxcloud_schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()); REVOKE ALL ON public.noxcloud_schema_migrations FROM anon, authenticated;"

if [ "$($PSQL -tAc "select count(*) from public.noxcloud_schema_migrations where name='init_schema'")" = "0" ]; then
  if [ "$($PSQL -tAc "select (to_regclass('public.companies') is not null)::int")" = "1" ]; then
    echo "[migrate] public.companies already exists but init marker is missing — refusing to touch it."; exit 1
  fi
  echo "[migrate] fresh database: applying init_schema.sql"
  $PSQL -f /migrations/init_schema.sql
  $PSQL -c "INSERT INTO public.noxcloud_schema_migrations(name) VALUES ('init_schema')"
  # init_schema.sql is generated from all drizzle migrations, so incremental copies are already included.
  for f in /migrations/incremental/*.sql; do
    [ -e "$f" ] || continue
    $PSQL -c "INSERT INTO public.noxcloud_schema_migrations(name) VALUES ('$(basename "$f")') ON CONFLICT DO NOTHING"
  done
else
  echo "[migrate] init_schema already applied — skipping"
fi

for f in /migrations/incremental/*.sql; do
  [ -e "$f" ] || continue
  n=$(basename "$f")
  if [ "$($PSQL -tAc "select count(*) from public.noxcloud_schema_migrations where name='$n'")" = "0" ]; then
    echo "[migrate] applying $n"
    $PSQL -1 -f "$f"
    $PSQL -c "INSERT INTO public.noxcloud_schema_migrations(name) VALUES ('$n')"
  fi
done
echo "[migrate] done"
