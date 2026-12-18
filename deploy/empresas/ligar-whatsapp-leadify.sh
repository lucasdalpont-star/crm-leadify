#!/usr/bin/env bash
set -euo pipefail

PASTA="${PASTA_CRM:-/docker/warpdrive}"
EVO_ENV="/docker/evolution/.env"

[ -f "$EVO_ENV" ] || { echo "Falta $EVO_ENV. Rode o bootstrap.sh antes." >&2; exit 1; }
[ -f "$PASTA/.env" ] || { echo "Falta $PASTA/.env" >&2; exit 1; }

CHAVE="$(grep '^AUTHENTICATION_API_KEY=' "$EVO_ENV" | cut -d= -f2-)"
[ -n "$CHAVE" ] || { echo "Chave da Evolution vazia em $EVO_ENV" >&2; exit 1; }

cd "$PASTA"

definir() {
  local nome="$1" valor="$2"
  if grep -q "^${nome}=" .env; then
    local tmp
    tmp="$(mktemp)"
    awk -v n="$nome" -v v="$valor" 'BEGIN{FS=OFS="="} $1==n{print n"="v; next} {print}' .env > "$tmp"
    cat "$tmp" > .env
    rm -f "$tmp"
  else
    printf '%s=%s\n' "$nome" "$valor" >> .env
  fi
}

definir EVOLUTION_API_URL "http://evolution:8080"
definir EVOLUTION_API_KEY "$CHAVE"
definir WHATSAPP_INSTANCE_PREFIX "leadify"
definir WHATSAPP_WEBHOOK_BASE_URL "http://app:3000"

echo "Variáveis do WhatsApp gravadas em $PASTA/.env (a chave não é exibida)."

docker compose -f docker-compose.yml -f compose.traefik.yml up -d --build migrate app ws worker
echo "CRM atual reconstruído com o WhatsApp."
