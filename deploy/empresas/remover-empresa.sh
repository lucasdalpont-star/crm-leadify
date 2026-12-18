#!/usr/bin/env bash
# Remove uma empresa por completo. ANTES de apagar, guarda um dump do banco em
# /docker/empresas/_arquivo/<slug>-<data>.sql.gz. Os arquivos enviados (S3) são apagados de vez.
# Uso: ./remover-empresa.sh <slug>
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

[ "$#" -eq 1 ] || die "Uso: ./remover-empresa.sh <slug>"
SLUG="$1"
precisa_root
precisa_docker
valida_slug "$SLUG"
precisa_infra

DIR="$(dir_empresa "$SLUG")"
[ -f "$DIR/.env" ] || die "Não existe empresa '$SLUG' em $EMPRESAS_DIR."
SQL_NOME="$(nome_sql "$SLUG")"
BUCKET="crm-$SLUG"
CLIENT_ID="crm-$SLUG"
GRUPO="crm-$SLUG"
NOME="$(env_get "$DIR/empresa.info" NOME)"
ARQUIVO_DIR="$EMPRESAS_DIR/_arquivo"
DUMP="$ARQUIVO_DIR/$SLUG-$(date +%Y%m%d-%H%M%S).sql.gz"

echo "ATENÇÃO: vai remover a empresa '$SLUG' (${NOME:-sem nome}):"
echo "  - containers crm-$SLUG-*"
echo "  - banco $SQL_NOME (dump salvo em $DUMP antes)"
echo "  - bucket $BUCKET e a chave S3 (arquivos enviados são APAGADOS, sem cópia)"
echo "  - cliente OIDC, grupo $GRUPO e usuários que só pertencem a essa empresa, no Authelia"
echo "  - instâncias de WhatsApp dessa empresa na Evolution"
printf "Para confirmar, digite o slug da empresa (%s): " "$SLUG"
read -r conf
[ "$conf" = "$SLUG" ] || die "Confirmação diferente. Nada foi feito."

REGIAO="$(env_get "$WARPDRIVE_DIR/.env" S3_REGION)"; [ -n "$REGIAO" ] || REGIAO="garage"
S3_ACC="$(env_get "$DIR/.env" S3_ACCESS_KEY)"
S3_SEC="$(env_get "$DIR/.env" S3_SECRET_KEY)"

log "1/7 Dump do banco (nada é apagado se isto falhar)"
mkdir -p "$ARQUIVO_DIR"
chmod 700 "$ARQUIVO_DIR"
if pg_existe_banco "$SQL_NOME"; then
  ( umask 077
    docker exec "$PG_CTR" pg_dump -U "$(pg_admin_user)" -d "$SQL_NOME" --no-owner | gzip > "$DUMP.parcial" )
  gzip -t "$DUMP.parcial" || { rm -f "$DUMP.parcial"; die "O dump saiu corrompido; nada foi apagado."; }
  [ "$(wc -c < "$DUMP.parcial")" -gt 200 ] || { rm -f "$DUMP.parcial"; die "O dump saiu vazio; nada foi apagado."; }
  mv "$DUMP.parcial" "$DUMP"
  ok "Dump salvo: $DUMP ($(du -h "$DUMP" | cut -f1))"
else
  aviso "Banco $SQL_NOME não existe (remoção anterior incompleta?); sem dump."
fi

log "2/7 Instâncias de WhatsApp na Evolution"
if container_rodando "$EVOLUTION_CTR"; then
  JSON="$(mktemp)"
  if evolution_api GET /instance/fetchInstances > "$JSON" 2>/dev/null; then
    while IFS= read -r inst; do
      [ -n "$inst" ] || continue
      case "$inst" in "$SLUG"|"$SLUG"-*) ;; *) continue ;; esac
      ambigua=0
      while IFS= read -r outra; do
        [ -n "$outra" ] && [ "$outra" != "$SLUG" ] || continue
        case "$outra" in "$SLUG"-*) case "$inst" in "$outra"|"$outra"-*) ambigua=1 ;; esac ;; esac
      done < <(lista_empresas)
      if [ "$ambigua" -eq 1 ]; then
        aviso "Instância '$inst' parece de outra empresa (nome parecido); NÃO apaguei."
      elif evolution_api DELETE "/instance/delete/$inst" >/dev/null 2>&1; then
        ok "Instância '$inst' apagada da Evolution."
      else
        aviso "Não consegui apagar a instância '$inst'. Apague pelo CRM antes ou depois via API da Evolution."
      fi
    done < <(py_authelia evolution-nomes "$JSON")
  else
    aviso "Não consegui listar as instâncias da Evolution; confira depois se sobrou alguma com prefixo '$SLUG'."
  fi
  rm -f "$JSON"
else
  aviso "Evolution parada: não removi instâncias."
fi

log "3/7 Derrubando os containers"
if [ -f "$DIR/compose.yml" ]; then
  dc "$SLUG" down --remove-orphans || aviso "docker compose down falhou; tentando remover containers pelo nome."
fi
for c in app ws worker s3 migrate; do
  docker rm -f "crm-$SLUG-$c" >/dev/null 2>&1 || true
done
ok "Containers removidos."

log "4/7 Authelia: cliente OIDC, grupo e usuários exclusivos"
BK_CONF="$(backup_arquivo "$AUTHELIA_CONF")"
BK_USERS="$(backup_arquivo "$AUTHELIA_USERS")"
info "Backups: $BK_CONF e $BK_USERS"
MUDOU=0
if py_authelia client-exists "$AUTHELIA_CONF" "$CLIENT_ID"; then
  py_authelia remove-client "$AUTHELIA_CONF" "$CLIENT_ID"
  MUDOU=1
  ok "Cliente OIDC $CLIENT_ID removido."
fi
feitos="$(py_authelia remove-group "$AUTHELIA_USERS" "$GRUPO")"
if [ -n "$feitos" ]; then
  MUDOU=1
  while IFS="$(printf '\t')" read -r acao login; do
    if [ "$acao" = "removido" ]; then info "usuário removido (era só desta empresa): $login"; else info "usuário mantido, só saiu do grupo $GRUPO: $login"; fi
  done <<FEITOS
$feitos
FEITOS
fi
if [ "$MUDOU" -eq 1 ]; then
  if ! authelia_validar; then
    cp -p "$BK_CONF" "$AUTHELIA_CONF"; cp -p "$BK_USERS" "$AUTHELIA_USERS"
    die "O Authelia recusou a configuração; restaurei os backups. Containers já foram derrubados e o dump existe; rode de novo depois de resolver."
  fi
  authelia_reiniciar
fi

log "5/7 Banco e papel"
if pg_existe_banco "$SQL_NOME"; then
  psql_admin postgres <<SQL
DROP DATABASE "$SQL_NOME" WITH (FORCE);
SQL
  ok "Banco $SQL_NOME apagado."
fi
if pg_existe_papel "$SQL_NOME"; then
  psql_admin postgres <<SQL
DROP ROLE "$SQL_NOME";
SQL
  ok "Papel $SQL_NOME apagado."
fi

log "6/7 Bucket e chave S3"
if garage bucket info "$BUCKET" >/dev/null 2>&1; then
  if [ -n "$S3_ACC" ] && [ -n "$S3_SEC" ]; then
    aws_s3 "$S3_ACC" "$S3_SEC" "$REGIAO" s3 rm "s3://$BUCKET" --recursive --only-show-errors || aviso "Não consegui esvaziar o bucket pela API S3."
  fi
  garage bucket delete --yes "$BUCKET" >/dev/null && ok "Bucket $BUCKET apagado." || aviso "Não consegui apagar o bucket $BUCKET (talvez não esteja vazio)."
fi
if garage key info "$CLIENT_ID" >/dev/null 2>&1; then
  garage key delete --yes "$CLIENT_ID" >/dev/null && ok "Chave S3 $CLIENT_ID apagada." || aviso "Não consegui apagar a chave $CLIENT_ID."
fi

log "7/7 Pasta da empresa"
case "$DIR" in
  "$EMPRESAS_DIR"/*) rm -rf "$DIR" ;;
  *) die "Caminho inesperado: $DIR" ;;
esac
ok "Pasta $DIR removida."

echo
echo "Empresa '$SLUG' removida. Dump do banco guardado em: $DUMP"
