#!/usr/bin/env bash
# Apaga o login de uma pessoa no Authelia (ela deixa de conseguir entrar em qualquer CRM).
# Só apaga usuários que pertencem a alguma empresa (grupo crm-*). Use --forcar para outros.
# Uso: ./remover-usuario.sh <login> [--forcar]
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

FORCAR=0
ARGS=()
for a in "$@"; do
  case "$a" in
    --forcar) FORCAR=1 ;;
    --*) die "Opção desconhecida: $a" ;;
    *) ARGS+=("$a") ;;
  esac
done
[ "${#ARGS[@]}" -eq 1 ] || die "Uso: ./remover-usuario.sh <login> [--forcar]"
LOGIN="$(minusculo "${ARGS[0]}")"
precisa_root
precisa_docker
valida_login "$LOGIN"
precisa_infra
py_authelia user-exists "$AUTHELIA_USERS" "$LOGIN" || die "O login '$LOGIN' não existe no Authelia."

grupos="$(py_authelia user-groups "$AUTHELIA_USERS" "$LOGIN" | tr '\n' ' ')"
if [ "$FORCAR" -eq 0 ]; then
  case " $grupos " in
    *" crm-"*) ;;
    *) die "'$LOGIN' não está em nenhuma empresa (grupos: ${grupos:-nenhum}); pode ser um usuário do CRM Leadify. Se for isso mesmo, use --forcar." ;;
  esac
fi

echo "Vai apagar o login '$LOGIN' (grupos: ${grupos:-nenhum})."
printf "Para confirmar, digite o login: "
read -r conf
[ "$conf" = "$LOGIN" ] || die "Confirmação diferente. Nada foi feito."

BK_USERS="$(backup_arquivo "$AUTHELIA_USERS")"
info "Backup: $BK_USERS"
py_authelia remove-user "$AUTHELIA_USERS" "$LOGIN" \
  || { cp -p "$BK_USERS" "$AUTHELIA_USERS"; die "Falha ao gravar; arquivo restaurado."; }
authelia_reiniciar
ok "Login '$LOGIN' removido do Authelia."
echo "Lembrete: no CRM da empresa, a ficha da pessoa continua em Configurações > Usuários (ela só não consegue mais entrar). Desative-a lá também."
