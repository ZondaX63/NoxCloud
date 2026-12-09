#!/usr/bin/env bash
# Automated PostgreSQL GFS backup (daily/weekly/monthly/yearly) for NoxCloud.
# Records completion into public.system_backups so /ayarlar shows the latest backup time.
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/noxcloud}"
CONTAINER="${DB_CONTAINER:-noxcloud_db}"
STAMP="$(date +%Y%m%d_%H%M%S)"
DOW="$(date +%u)"     # 7 = Sunday
DOM="$(date +%d)"     # 01 = first day of month
DOY="$(date +%m%d)"   # 0101 = Jan 1

mkdir -p "$BACKUP_ROOT"/{daily,weekly,monthly,yearly}

# Runs a Postgres client inside the db container over TCP with the container's own POSTGRES_PASSWORD
# (the unix socket demands a password for supabase_admin; the secret never leaves the container).
dbx() { docker exec "$CONTAINER" sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@"' sh "$@"; }

TMP_FILE="$BACKUP_ROOT/daily/.noxcloud_${STAMP}.dump.gz.tmp"
DAILY_FILE="$BACKUP_ROOT/daily/noxcloud_${STAMP}.dump.gz"

BACKUP_TYPE="daily"
if [ "$DOY" = "0101" ]; then
  BACKUP_TYPE="yearly"
elif [ "$DOM" = "01" ]; then
  BACKUP_TYPE="monthly"
elif [ "$DOW" = "7" ]; then
  BACKUP_TYPE="weekly"
fi

if ! dbx pg_dump -h 127.0.0.1 -U supabase_admin -d postgres -Fc | gzip -c > "$TMP_FILE"; then
  rm -f "$TMP_FILE"
  dbx psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
    -c "INSERT INTO public.system_backups (backup_type, status) VALUES ('${BACKUP_TYPE}', 'failed');" || true
  echo "[$(date -Is)] HATA: Yedekleme başarısız." >&2
  exit 1
fi

mv "$TMP_FILE" "$DAILY_FILE"
SIZE_BYTES="$(wc -c < "$DAILY_FILE" | tr -d ' ')"

[ "$DOW" = "7" ] && cp "$DAILY_FILE" "$BACKUP_ROOT/weekly/noxcloud_${STAMP}.dump.gz"
[ "$DOM" = "01" ] && cp "$DAILY_FILE" "$BACKUP_ROOT/monthly/noxcloud_${STAMP}.dump.gz"
[ "$DOY" = "0101" ] && cp "$DAILY_FILE" "$BACKUP_ROOT/yearly/noxcloud_${STAMP}.dump.gz"

# GFS retention: 7 daily, 4 weekly (28d), 12 monthly (365d), yearly kept permanently
find "$BACKUP_ROOT/daily" -type f -name '*.dump.gz' -mtime +7 -delete
find "$BACKUP_ROOT/weekly" -type f -name '*.dump.gz' -mtime +28 -delete
find "$BACKUP_ROOT/monthly" -type f -name '*.dump.gz' -mtime +365 -delete

dbx psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -c "INSERT INTO public.system_backups (backup_type, status, size_bytes) VALUES ('${BACKUP_TYPE}', 'success', ${SIZE_BYTES});" >/dev/null

echo "[$(date -Is)] OK: ${DAILY_FILE} (${SIZE_BYTES} bayt, tür: ${BACKUP_TYPE})"