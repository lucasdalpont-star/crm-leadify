#!/usr/bin/env bash
# Roda UMA vez (pode repetir sem problema): prepara a VPS para hospedar vários CRMs.
#   - confere os pré-requisitos
#   - atualiza o código e constrói a imagem crm-leadify:latest
#   - cria o banco e o papel da Evolution no Postgres compartilhado
#   - sobe a Evolution API dedicada em /docker/evolution
# Uso: ./bootstrap.sh [--sem-pull]
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

PULL_ARG=""
for a in "$@"; do
  case "$a" in
    --sem-pull) PULL_ARG="--sem-pull" ;;
    *) die "Opção desconhecida: $a (use --sem-pull para não baixar código novo)" ;;
  esac
done

precisa_root
precisa_docker
precisa_comandos git

log "1/6 Conferindo pré-requisitos"
precisa_infra
ok "Postgres, Garage e Authelia do CRM atual estão rodando."
mem_livre_mb="$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)"
if [ "$mem_livre_mb" -gt 0 ] && [ "$mem_livre_mb" -lt 1800 ]; then
  aviso "Só ${mem_livre_mb} MB de memória livre; a construção da imagem precisa de uns 2 GB. Considere parar algo antes."
fi
if ! getent hosts "teste-dns.$DOMINIO_BASE" >/dev/null 2>&1; then
  aviso "O DNS curinga *.$DOMINIO_BASE ainda não resolve. Crie na Cloudflare um registro A  *.crm  apontando para o IP da VPS, SÓ DNS (nuvem cinza), senão as empresas novas não abrem."
else
  ok "DNS curinga *.$DOMINIO_BASE resolve."
fi

log "2/6 Preparando pastas e a imagem do aws-cli (usada para configurar o S3)"
mkdir -p "$EMPRESAS_DIR/_arquivo" "$EVOLUTION_DIR"
chmod 700 "$EMPRESAS_DIR" "$EMPRESAS_DIR/_arquivo"
docker image inspect "$AWSCLI_IMAGEM" >/dev/null 2>&1 || docker pull "$AWSCLI_IMAGEM"
docker image inspect "nginx:1.27-alpine" >/dev/null 2>&1 || docker pull "nginx:1.27-alpine"

log "3/6 Imagem do CRM"
# shellcheck disable=SC2086
atualizar_imagem $PULL_ARG

log "4/6 Banco e papel da Evolution no Postgres compartilhado"
ENV_EVO="$EVOLUTION_DIR/.env"
if [ ! -f "$ENV_EVO" ]; then
  ( umask 077
    {
      echo "AUTHENTICATION_API_KEY=$(gerar_hex 32)"
      echo "EVOLUTION_DB_PASSWORD=$(gerar_hex 24)"
    } > "$ENV_EVO.novo"
    mv "$ENV_EVO.novo" "$ENV_EVO" )
  ok "Criei $ENV_EVO (modo 600) com chaves novas."
else
  ok "$ENV_EVO já existe; mantive as chaves."
fi
chmod 600 "$ENV_EVO"
EVO_DB_PASS="$(env_get "$ENV_EVO" EVOLUTION_DB_PASSWORD)"
[ -n "$EVO_DB_PASS" ] || die "EVOLUTION_DB_PASSWORD vazio em $ENV_EVO"
pg_criar_banco_e_papel evolution "$EVO_DB_PASS"
ok "Banco e papel 'evolution' prontos."

log "5/6 Isolando os bancos já existentes (nenhum papel de empresa poderá entrar neles)"
docker exec "$PG_CTR" psql -U "$(pg_admin_user)" -d postgres -tAXc \
  "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres'" \
  | while IFS= read -r banco; do
      [ -n "$banco" ] || continue
      psql_admin postgres <<SQL
REVOKE CONNECT ON DATABASE "$banco" FROM PUBLIC;
SQL
      info "REVOKE CONNECT FROM PUBLIC em: $banco"
    done
ok "Feito. (O dono de cada banco e o superusuário continuam entrando normalmente.)"

log "6/6 Subindo a Evolution API (projeto 'evolution' em $EVOLUTION_DIR)"
cp "$DEPLOY_DIR/evolution/compose.yml" "$EVOLUTION_DIR/compose.yml"
cp "$DEPLOY_DIR/evolution/.env.example" "$EVOLUTION_DIR/.env.example"
( cd "$EVOLUTION_DIR" && docker compose -p evolution -f compose.yml up -d )
if esperar_saudavel "$EVOLUTION_CTR" 240; then
  ok "Evolution saudável."
else
  docker logs --tail 40 "$EVOLUTION_CTR" || true
  die "A Evolution não ficou saudável. Veja o log acima (docker logs -f $EVOLUTION_CTR)."
fi

echo
echo "=============================================================="
echo " Bootstrap concluído."
echo " Chave global da Evolution (guarde; também está em $ENV_EVO):"
echo "   $(env_get "$ENV_EVO" AUTHENTICATION_API_KEY)"
echo " Próximo passo: ./nova-empresa.sh <slug> \"<Nome da empresa>\" <email-do-admin>"
echo "=============================================================="
