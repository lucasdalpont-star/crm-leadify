#!/usr/bin/env bash
# Gera uma senha nova para um usuário do Authelia e mostra uma única vez.
# Uso: ./redefinir-senha.sh <login>
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

[ "$#" -eq 1 ] || die "Uso: ./redefinir-senha.sh <login>"
LOGIN="$(minusculo "$1")"
precisa_root
precisa_docker
valida_login "$LOGIN"
precisa_infra
py_authelia user-exists "$AUTHELIA_USERS" "$LOGIN" || die "O login '$LOGIN' não existe no Authelia (veja: python3 -I $PY_AUTHELIA list-users $AUTHELIA_USERS)."

BK_USERS="$(backup_arquivo "$AUTHELIA_USERS")"
info "Backup: $BK_USERS"
SENHA="$(gerar_senha)"
HASH="$(authelia_hash argon2 "$SENHA")"
py_authelia set-password "$AUTHELIA_USERS" "$LOGIN" "$HASH" \
  || { cp -p "$BK_USERS" "$AUTHELIA_USERS"; die "Falha ao gravar; arquivo restaurado."; }
authelia_reiniciar

echo
echo "=============================================================="
echo " Senha redefinida para: $LOGIN"
echo "   Nova senha: $SENHA   (aparece só agora; anote)"
echo "=============================================================="
