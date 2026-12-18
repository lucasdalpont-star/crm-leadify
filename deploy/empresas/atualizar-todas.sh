#!/usr/bin/env bash
# Atualiza o código (git pull), reconstrói a imagem crm-leadify:latest uma vez e recria
# migrate/app/ws/worker de cada empresa, uma de cada vez. Falha em uma não derruba as outras.
# Uso: ./atualizar-todas.sh [--sem-pull] [--sem-build]
#   --sem-pull   não baixa código novo (constrói com o que está em /docker/warpdrive)
#   --sem-build  não constrói; só recria as empresas com a imagem atual (útil após um rollback:
#                docker tag crm-leadify:anterior crm-leadify:latest)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

PULL=""
BUILD=1
for a in "$@"; do
  case "$a" in
    --sem-pull) PULL="--sem-pull" ;;
    --sem-build) BUILD=0 ;;
    *) die "Opção desconhecida: $a" ;;
  esac
done
precisa_root
precisa_docker
precisa_comandos git

if [ "$BUILD" -eq 1 ]; then
  # shellcheck disable=SC2086
  atualizar_imagem $PULL
fi

atualizar_empresa() {
  local slug="$1"
  gerar_compose "$slug" \
    && dc "$slug" up -d --force-recreate "crm-$slug-migrate" "crm-$slug-app" "crm-$slug-ws" "crm-$slug-worker" \
    && esperar_saudavel "crm-$slug-app" 240 \
    && esperar_saudavel "crm-$slug-ws" 60
}

OK_LIST=""
FALHA_LIST=""
while IFS= read -r slug; do
  [ -n "$slug" ] || continue
  log "Empresa: $slug"
  if atualizar_empresa "$slug"; then
    ok "$slug atualizada."
    OK_LIST="$OK_LIST $slug"
  else
    aviso "$slug FALHOU. Veja: docker logs --tail 50 crm-$slug-app   (e crm-$slug-migrate)"
    FALHA_LIST="$FALHA_LIST $slug"
  fi
done < <(lista_empresas)

echo
echo "=============================================================="
echo " Atualizadas:${OK_LIST:- nenhuma}"
echo " Com falha:  ${FALHA_LIST:- nenhuma}"
echo "=============================================================="
[ -z "$FALHA_LIST" ]
