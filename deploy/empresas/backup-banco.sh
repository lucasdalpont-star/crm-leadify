#!/usr/bin/env bash
# Faz o backup (dump comprimido) do banco de UMA empresa.
# Uso: ./backup-banco.sh <slug>      -> /docker/empresas/_arquivo/<slug>-backup-<data>.sql.gz
# Restaurar (em banco novo e vazio): gunzip -c arquivo.sql.gz | docker exec -i warpdrive-postgres-1 psql -U <usuario-admin> -d crm_<slug_com_underscore>
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh
[ "$#" -eq 1 ] || die "Uso: ./backup-banco.sh <slug>"
SLUG="$1"
precisa_root
precisa_docker
valida_slug "$SLUG"
precisa_infra
empresa_existe_dir "$SLUG" || die "Empresa '$SLUG' não existe."
SQL_NOME="$(nome_sql "$SLUG")"
mkdir -p "$EMPRESAS_DIR/_arquivo"
chmod 700 "$EMPRESAS_DIR/_arquivo"
DEST="$EMPRESAS_DIR/_arquivo/$SLUG-backup-$(date +%Y%m%d-%H%M%S).sql.gz"
( umask 077
  docker exec "$PG_CTR" pg_dump -U "$(pg_admin_user)" -d "$SQL_NOME" --no-owner | gzip > "$DEST.parcial" )
gzip -t "$DEST.parcial" || { rm -f "$DEST.parcial"; die "Backup corrompido."; }
mv "$DEST.parcial" "$DEST"
ok "Backup salvo em $DEST ($(du -h "$DEST" | cut -f1))."
info "Os arquivos enviados ficam no Garage (bucket crm-$SLUG) e não entram neste dump."
