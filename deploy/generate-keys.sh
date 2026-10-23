#!/usr/bin/env bash
# Prints fresh production secrets: DB password, JWT secret and HS256-signed anon/service_role keys.
# Usage (on the server): ./deploy/generate-keys.sh >> .env.production   (then remove duplicate empty lines)
set -euo pipefail
b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
sign() {
  local role=$1 secret=$2 now exp header payload sig
  now=$(date +%s); exp=$((now + 10*365*24*3600))
  header=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
  payload=$(printf '{"role":"%s","iss":"supabase","iat":%d,"exp":%d}' "$role" "$now" "$exp" | b64url)
  sig=$(printf '%s.%s' "$header" "$payload" | openssl dgst -sha256 -hmac "$secret" -binary | b64url)
  printf '%s.%s.%s' "$header" "$payload" "$sig"
}
JWT_SECRET=$(openssl rand -hex 32)
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "JWT_SECRET=$JWT_SECRET"
echo "ANON_KEY=$(sign anon "$JWT_SECRET")"
echo "SERVICE_ROLE_KEY=$(sign service_role "$JWT_SECRET")"
echo "CRON_SECRET=$(openssl rand -hex 32)"
