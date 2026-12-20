#!/bin/bash
set -eu
export WEB_PORT="${PORT:-10000}"
unset PORT
export REDIS_PORT=6381
export CARD_VERIFY_BASE="${RENDER_EXTERNAL_URL:-http://localhost:$WEB_PORT}"
export GATEWAY_DELAY_MS=2500
export GATEWAY_DUPLICATE_CALLBACK=true
for var in GATEWAY_CALLBACK_SECRET SCAN_HUB_A SCAN_HUB_B PORTAL_INTERNAL; do
  export "$var=$(openssl rand -hex 32)"
done
# Private throwaway cluster per boot. Only the public portal binds outside loopback.
scratch=$(mktemp -d)
export PGPASSWORD=$(openssl rand -hex 24)
export DATABASE_URL="postgresql://hub:$PGPASSWORD@127.0.0.1:5432/postgres"
initdb -D "$scratch/db" -U hub --auth=scram-sha-256 --pwfile=<(echo "$PGPASSWORD") --no-sync --locale=C -E UTF8 >/dev/null
pg_ctl -D "$scratch/db" -o "-h 127.0.0.1 -k $scratch -c shared_buffers=16MB -c work_mem=1MB" -w start
redis-server --bind 127.0.0.1 --port 6381 --save '' --appendonly no --dir "$scratch" --maxmemory 32mb --maxmemory-policy noeviction &
psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U hub -d postgres -f prisma/migrations/20261219102627_init_applications/migration.sql -f services/gateway/schema.sql
exec node --max-old-space-size=210 --import tsx demo/start.mjs
