#!/usr/bin/env bash
# Cria uma pessoa que poderá entrar no CRM de uma empresa (login no Authelia, grupo crm-<slug>).
# Uso: ./novo-usuario.sh <slug> <login> "<Nome>" <email> [--permitir-varias-empresas]
# Dica: use o próprio e-mail como login. Depois, convide a pessoa em Configurações > Usuários do CRM.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

VARIAS=0
ARGS=()
for a in "$@"; do
  case "$a" in
    --permitir-varias-empresas) VARIAS=1 ;;
    --*) die "Opção desconhecida: $a" ;;
    *) ARGS+=("$a") ;;
  esac
done
[ "${#ARGS[@]}" -eq 4 ] || die "Uso: ./novo-usuario.sh <slug> <login> \"<Nome>\" <email> [--permitir-varias-empresas]"
SLUG="${ARGS[0]}"
LOGIN="$(minusculo "${ARGS[1]}")"
NOME="${ARGS[2]}"
EMAIL="$(minusculo "${ARGS[3]}")"

precisa_root
precisa_docker
valida_slug "$SLUG"
valida_login "$LOGIN"
valida_nome "$NOME"
valida_email "$EMAIL"
precisa_infra
[ -f "$(dir_empresa "$SLUG")/.criada" ] || die "A empresa '$SLUG' não existe (veja ./listar.sh)."
GRUPO="crm-$SLUG"

BK_USERS="$(backup_arquivo "$AUTHELIA_USERS")"
info "Backup: $BK_USERS"

if py_authelia user-exists "$AUTHELIA_USERS" "$LOGIN"; then
  grupos="$(py_authelia user-groups "$AUTHELIA_USERS" "$LOGIN" | tr '\n' ' ')"
  if [ "$VARIAS" -eq 0 ]; then
    die "O login '$LOGIN' já existe (grupos: ${grupos:-nenhum}). Para dar acesso a mais uma empresa use --permitir-varias-empresas; para outra senha use ./redefinir-senha.sh."
  fi
  case " $grupos " in
    *" $GRUPO "*) die "O login '$LOGIN' já está na empresa $SLUG." ;;
  esac
  py_authelia add-group "$AUTHELIA_USERS" "$LOGIN" "$GRUPO"
  aviso "'$LOGIN' agora acessa MAIS DE UMA empresa (grupos: $grupos$GRUPO). Os dados continuam separados, mas essa pessoa vê as duas."
  authelia_reiniciar
  echo "Pronto. Senha não alterada. Convide-a em Configurações > Usuários do CRM de $SLUG."
  exit 0
fi

if outro="$(py_authelia email-exists "$AUTHELIA_USERS" "$EMAIL")"; then
  die "O e-mail $EMAIL já pertence ao login '$outro'."
fi

SENHA="$(gerar_senha)"
HASH="$(authelia_hash argon2 "$SENHA")"
py_authelia add-user "$AUTHELIA_USERS" "$LOGIN" "$NOME" "$EMAIL" "$HASH" "$GRUPO" \
  || { cp -p "$BK_USERS" "$AUTHELIA_USERS"; die "Falha ao gravar o usuário; arquivo restaurado."; }
authelia_reiniciar

echo
echo "=============================================================="
echo " Usuário criado na empresa $SLUG"
echo "   Endereço: https://$(dominio_app "$SLUG")"
echo "   Login:    $LOGIN"
echo "   Senha:    $SENHA   (aparece só agora; anote e envie com segurança)"
echo
echo " FALTA UM PASSO: entre no CRM como administrador e convide $EMAIL em"
echo " Configurações > Usuários. Só estar no Authelia não basta."
echo "=============================================================="
