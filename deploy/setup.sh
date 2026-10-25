#!/usr/bin/env bash
# First-time setup: creates .env.production from the example with fresh secrets filled in place.
# Never overwrites an existing file (keys must stay stable once the DB is initialized).
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env.production ]; then echo ".env.production already exists - not touching it"; exit 0; fi
cp .env.production.example .env.production
chmod 600 .env.production
./deploy/generate-keys.sh | while IFS='=' read -r k v; do
  sed -i "s|^${k}=.*|${k}=${v}|" .env.production
done
for k in POSTGRES_PASSWORD JWT_SECRET ANON_KEY SERVICE_ROLE_KEY CRON_SECRET; do
  grep -q "^${k}=..*" .env.production || { echo "missing $k"; exit 1; }
done
echo "OK: .env.production created. Edit SITE_URL / SMTP / Google values, then run ./deploy/deploy.sh"
