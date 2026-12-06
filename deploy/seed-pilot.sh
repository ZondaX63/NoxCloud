#!/usr/bin/env bash
# Explicit opt-in. Does not run during deploy, reset data, or alter real tenants.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env.production; set +a
export PILOT_API_URL="$SITE_URL" PILOT_PUBLIC_KEY="$ANON_KEY"
exec python3 deploy/pilot_setup.py