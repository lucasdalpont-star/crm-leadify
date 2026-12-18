#!/usr/bin/env bash
# Mostra os logs de uma empresa (Ctrl+C para sair).
# Uso: ./logs.sh <slug> [app|ws|worker|migrate|s3]     (padrão: app)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || die "Uso: ./logs.sh <slug> [app|ws|worker|migrate|s3]"
SLUG="$1"
SERVICO="${2:-app}"
valida_slug "$SLUG"
case "$SERVICO" in app|ws|worker|migrate|s3) ;; *) die "Serviço inválido: $SERVICO" ;; esac
exec docker logs -f --tail 100 "crm-$SLUG-$SERVICO"
