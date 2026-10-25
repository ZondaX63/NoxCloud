#!/usr/bin/env bash
# Safe NoxCloud production update. Touches only the noxcloud-prod stack; never removes volumes.
# Usage: ./deploy/deploy.sh            (app + schema)   |   ./deploy/deploy.sh --services  (also pull/recreate db/auth/rest/storage)
set -euo pipefail
cd "$(dirname "$0")/.."
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
[ -f .env.production ] || { echo ".env.production missing"; exit 1; }
set -a; . ./.env.production; set +a

git pull --ff-only
SHA=$(git rev-parse --short HEAD)

# Keep the currently running image for rollback.
if docker image inspect noxcloud-app:latest >/dev/null 2>&1; then
  docker tag noxcloud-app:latest noxcloud-app:previous
fi

APP_TAG=$SHA $C build app
docker tag "noxcloud-app:$SHA" noxcloud-app:latest
# Standalone guard: the bundle must point at our own server, never the Lovable dev backend.
if docker run --rm --entrypoint sh "noxcloud-app:$SHA" -c "grep -rqs 'supabase.co' .output/public"; then
  echo "ABORT: build still references the Lovable dev backend"; exit 1
fi

if [ "${1:-}" = "--services" ]; then
  $C pull db auth rest storage
fi
$C up -d db                              # recreating containers keeps named volumes
echo "waiting for db..."
for i in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' noxcloud_db 2>/dev/null)" = "healthy" ] && break
  sleep 2
done
docker exec noxcloud_db bash /noxcloud-roles.sh   # idempotent password repair, no data change
$C up -d auth rest storage
$C restart auth rest storage             # clear any crash-loop backoff from before the repair
$C run --rm migrate                      # idempotent; init only on an empty DB

APP_TAG=latest $C up -d --no-deps app

echo "health check..."
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${APP_PORT:-3100}/" >/dev/null && curl -fsS "http://127.0.0.1:${AUTH_PORT:-9910}/health" >/dev/null; then
    echo "OK: noxcloud-app:$SHA is healthy"; exit 0
  fi
  sleep 3
done

echo "FAILED: rolling back to noxcloud-app:previous"
if docker image inspect noxcloud-app:previous >/dev/null 2>&1; then
  docker tag noxcloud-app:previous noxcloud-app:latest
  APP_TAG=latest $C up -d --no-deps app
fi
exit 1
