#!/usr/bin/env bash
# Installs the nightly 03:00 GFS backup cron job and runs an initial verification backup.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_SCRIPT="$ROOT_DIR/deploy/backup.sh"
LOG_FILE="/var/log/noxcloud-backup.log"
CRON_LINE="0 3 * * * $BACKUP_SCRIPT >> $LOG_FILE 2>&1"

chmod +x "$BACKUP_SCRIPT" "$ROOT_DIR/deploy/restore.sh"
sudo mkdir -p /var/backups/noxcloud/{daily,weekly,monthly,yearly}
sudo chown -R "$USER:$USER" /var/backups/noxcloud
sudo touch "$LOG_FILE"
sudo chown "$USER:$USER" "$LOG_FILE"

(crontab -l 2>/dev/null | grep -vF "$BACKUP_SCRIPT" || true; echo "$CRON_LINE") | crontab -
echo "Cron görevi kuruldu: $CRON_LINE"

echo "İlk doğrulama yedeği alınıyor..."
bash "$BACKUP_SCRIPT"