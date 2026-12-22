#!/bin/bash
# Sincroniza estados y transacciones Bold automáticamente.
# Agregar al crontab: */15 * * * * /var/www/verzus_sport/scripts/sync-bold.sh

APP_DIR="${APP_DIR:-/var/www/verzus_sport}"
ENV_FILE="$APP_DIR/.env.local"
if [ -f "$ENV_FILE" ]; then
  PORT="${PORT:-$(grep -E '^PORT=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"'\''')}"
  SECRET="${CRON_SECRET:-$(grep -E '^CRON_SECRET=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"'\''')}"
fi
BASE_URL="${BASE_URL:-http://localhost:${PORT:-3095}}"
LOG="${LOG:-$APP_DIR/logs/sync-bold.log}"
mkdir -p "$(dirname "$LOG")"

timestamp() { date '+%Y-%m-%d %H:%M:%S'; }

# 1. Sincronizar pagos pendientes → confirmar/cancelar
RESP=$(curl -s -X POST "$BASE_URL/api/admin/sync-bold" \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: $SECRET" \
  -w "\n%{http_code}")

HTTP=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | head -1)

if [ "$HTTP" = "200" ]; then
  UPDATED=$(echo "$BODY" | grep -o '"updated":[0-9]*' | grep -o '[0-9]*')
  echo "$(timestamp) [sync-bold] OK — actualizados: ${UPDATED:-0}" >> "$LOG"
else
  echo "$(timestamp) [sync-bold] ERROR HTTP $HTTP — $BODY" >> "$LOG"
fi

# 2. Guardar IDs de transacción en pedidos confirmados
RESP2=$(curl -s -X POST "$BASE_URL/api/admin/sync-bold-tx" \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: $SECRET" \
  -w "\n%{http_code}")

HTTP2=$(echo "$RESP2" | tail -1)
BODY2=$(echo "$RESP2" | head -1)

if [ "$HTTP2" = "200" ]; then
  UPDATED2=$(echo "$BODY2" | grep -o '"updated":[0-9]*' | grep -o '[0-9]*')
  echo "$(timestamp) [sync-bold-tx] OK — IDs guardados: ${UPDATED2:-0}" >> "$LOG"
else
  echo "$(timestamp) [sync-bold-tx] ERROR HTTP $HTTP2 — $BODY2" >> "$LOG"
fi
