#!/usr/bin/env bash
# Disaster-recovery restore for NoxCloud PostgreSQL dumps created by deploy/backup.sh.
# Usage: bash deploy/restore.sh /var/backups/noxcloud/daily/noxcloud_YYYYMMDD_HHMMSS.dump.gz
set -euo pipefail

FILE="${1:-}"
CONTAINER="${DB_CONTAINER:-noxcloud_db}"

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "Kullanım: bash deploy/restore.sh <yedek-dosyasi.dump.gz>" >&2
  exit 1
fi

echo "UYARI: Bu işlem mevcut 'postgres' veritabanının üzerine yazacaktır."
read -r -p "Devam etmek için 'GERI_YUKLE' yazın: " CONFIRM
if [ "$CONFIRM" != "GERI_YUKLE" ]; then
  echo "İptal edildi."
  exit 1
fi

gunzip -c "$FILE" | docker exec -i "$CONTAINER" sh -c 'export PGPASSWORD="$POSTGRES_PASSWORD"; exec "$@"' sh pg_restore -h 127.0.0.1 -U supabase_admin -d postgres --clean --if-exists --no-owner
echo "Geri yükleme tamamlandı: $FILE"