#!/usr/bin/env bash
# Cria um CRM isolado para uma empresa.
# Uso: ./nova-empresa.sh <slug> "<Nome da empresa>" <email-do-admin>
# Exemplo: ./nova-empresa.sh acme "Acme Ltda" maria@acme.com.br
# Pode ser repetido se der erro no meio: ele continua de onde parou.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

[ "$#" -eq 3 ] || die "Uso: ./nova-empresa.sh <slug> \"<Nome da empresa>\" <email-do-admin>"
SLUG="$1"
NOME="$2"
EMAIL="$(minusculo "$3")"

precisa_root
precisa_docker
valida_slug "$SLUG"
valida_nome "$NOME"
valida_email "$EMAIL"
precisa_infra

DIR="$(dir_empresa "$SLUG")"
SQL_NOME="$(nome_sql "$SLUG")"
APP_DOMAIN="$(dominio_app "$SLUG")"
S3_HOST="$(dominio_s3 "$SLUG")"
GRUPO="crm-$SLUG"
CLIENT_ID="crm-$SLUG"
BUCKET="crm-$SLUG"

[ ! -f "$DIR/.criada" ] || die "A empresa '$SLUG' já está criada. Para recomeçar: ./remover-empresa.sh $SLUG"
[[ "$SLUG" != _* ]] || die "Slug não pode começar com _"
docker image inspect "$IMAGEM" >/dev/null 2>&1 || die "Imagem $IMAGEM não existe. Rode ./bootstrap.sh antes."
[ -f "$EVOLUTION_DIR/.env" ] || die "Evolution não configurada. Rode ./bootstrap.sh antes."
container_rodando "$EVOLUTION_CTR" || aviso "A Evolution ($EVOLUTION_CTR) não está rodando; o WhatsApp não funcionará até subir."

if ! getent hosts "$APP_DOMAIN" >/dev/null 2>&1; then
  aviso "O DNS de $APP_DOMAIN não resolve ainda. Confira o registro curinga *.crm na Cloudflare (tipo A, só DNS)."
fi

log "1/7 Gerando configuração e segredos"
mkdir -p "$DIR"
chmod 700 "$DIR"
REGIAO="$(env_get "$WARPDRIVE_DIR/.env" S3_REGION)"
[ -n "$REGIAO" ] || REGIAO="garage"

if [ -f "$DIR/.env" ]; then
  ok "Já existe $DIR/.env (execução anterior incompleta); reaproveitando os segredos."
else
  DB_PASS="$(gerar_hex 24)"
  S3_ACC="GK$(gerar_hex 12)"
  S3_SEC="$(gerar_hex 32)"
  OIDC_SEC="$(gerar_hex 32)"
  EVO_KEY="$(evolution_chave)"
  [ -n "$EVO_KEY" ] || die "Chave da Evolution vazia em $EVOLUTION_DIR/.env"
  ( umask 077
    cat > "$DIR/.env.novo" <<ENVEOF
# CRM da empresa $SLUG. Gerado por nova-empresa.sh. Contém segredos: não compartilhe nem versione.
SLUG=$SLUG
APP_DOMAIN=$APP_DOMAIN
BASE_URL=https://$APP_DOMAIN
NODE_ENV=production

DATABASE_URL=postgresql://$SQL_NOME:$DB_PASS@postgres:5432/$SQL_NOME

WS_TICKET_SECRET=$(gerar_hex 32)
WS_PUBLIC_URL=ws://crm-$SLUG-ws:8080
NEXT_PUBLIC_WS_URL=wss://$APP_DOMAIN/_ws

S3_ENDPOINT=https://$S3_HOST
S3_SERVER_ENDPOINT=http://garage:3900
S3_ACCESS_KEY=$S3_ACC
S3_SECRET_KEY=$S3_SEC
S3_BUCKET=$BUCKET
S3_REGION=$REGIAO
MAX_FILE_BYTES=26214400

TOKEN_ENCRYPTION_KEY=$(gerar_b64)
OAUTH_SIGNING_KEY=$(gerar_b64)
MCP_ENABLED=false
OAUTH_REGISTRATION=disabled

OIDC_ISSUER_URL=$AUTH_URL
OIDC_CLIENT_ID=$CLIENT_ID
OIDC_CLIENT_SECRET=$OIDC_SEC
OIDC_ALLOWED_GROUPS=$GRUPO
SEED_ADMIN_EMAIL=$EMAIL
ALLOW_FIRST_LOGIN_ADMIN=false

BASE_CURRENCY=BRL
AVATAR_GRAVATAR_ENABLED=false
IMAP_ENABLED=false
AGENTIC_INBOX_ENABLED=false
DISABLE_TELEMETRY=true
DISABLE_UPDATE_CHECK=true

EVOLUTION_API_URL=http://evolution:8080
EVOLUTION_API_KEY=$EVO_KEY
WHATSAPP_INSTANCE_PREFIX=$SLUG
WHATSAPP_WEBHOOK_BASE_URL=http://crm-$SLUG-app:3000
ENVEOF
    mv "$DIR/.env.novo" "$DIR/.env" )
  chmod 600 "$DIR/.env"
  ok "Criei $DIR/.env (modo 600)."
fi
cat > "$DIR/empresa.info" <<INFO
NOME=$NOME
ADMIN_EMAIL=$EMAIL
CRIADA_EM=$(date '+%Y-%m-%d %H:%M')
INFO

DB_PASS="$(env_get "$DIR/.env" DATABASE_URL | sed -e 's#^postgresql://[^:]*:##' -e 's#@.*$##')"
S3_ACC="$(env_get "$DIR/.env" S3_ACCESS_KEY)"
S3_SEC="$(env_get "$DIR/.env" S3_SECRET_KEY)"
OIDC_SEC="$(env_get "$DIR/.env" OIDC_CLIENT_SECRET)"
[ -n "$DB_PASS" ] && [ -n "$S3_ACC" ] && [ -n "$S3_SEC" ] && [ -n "$OIDC_SEC" ] || die "$DIR/.env está incompleto. Apague a pasta $DIR e rode de novo."

log "2/7 Banco de dados próprio ($SQL_NOME) no Postgres compartilhado"
pg_criar_banco_e_papel "$SQL_NOME" "$DB_PASS"
ok "Banco e papel '$SQL_NOME' prontos (só esse papel entra nesse banco)."

log "3/7 Bucket e chave S3 próprios no Garage"
if garage bucket info "$BUCKET" >/dev/null 2>&1; then
  info "Bucket $BUCKET já existe."
else
  garage bucket create "$BUCKET" >/dev/null
fi
if garage key info "$CLIENT_ID" >/dev/null 2>&1; then
  info "Chave $CLIENT_ID já existe."
else
  garage key import --yes -n "$CLIENT_ID" "$S3_ACC" "$S3_SEC" >/dev/null
fi
garage bucket allow --read --write --owner "$BUCKET" --key "$CLIENT_ID" >/dev/null
ok "Bucket $BUCKET liberado só para a chave $CLIENT_ID."

log "4/7 CORS do bucket (libera uploads direto do navegador em https://$APP_DOMAIN)"
CORS="{\"CORSRules\":[{\"AllowedOrigins\":[\"https://$APP_DOMAIN\"],\"AllowedMethods\":[\"GET\",\"HEAD\",\"POST\"],\"AllowedHeaders\":[\"*\"],\"ExposeHeaders\":[\"ETag\"],\"MaxAgeSeconds\":3600}]}"
tentativa=0
until aws_s3 "$S3_ACC" "$S3_SEC" "$REGIAO" s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration "$CORS" >/dev/null; do
  tentativa=$((tentativa + 1))
  [ "$tentativa" -lt 10 ] || die "Não consegui configurar o CORS do bucket $BUCKET (veja a mensagem acima)."
  info "Aguardando o Garage aplicar a chave ($tentativa/10)..."
  sleep 3
done
ok "CORS configurado."

log "5/7 Login: cliente OIDC '$CLIENT_ID', grupo '$GRUPO' e usuário admin no Authelia"
MUDOU=0
SENHA_ADMIN=""
BK_CONF="$(backup_arquivo "$AUTHELIA_CONF")"
BK_USERS="$(backup_arquivo "$AUTHELIA_USERS")"
info "Backups: $BK_CONF e $BK_USERS"
restaura_authelia() {
  cp -p "$BK_CONF" "$AUTHELIA_CONF"
  cp -p "$BK_USERS" "$AUTHELIA_USERS"
  aviso "Arquivos do Authelia restaurados dos backups acima."
}
if py_authelia client-exists "$AUTHELIA_CONF" "$CLIENT_ID"; then
  info "Cliente OIDC $CLIENT_ID já está no Authelia."
else
  DIGEST="$(authelia_hash pbkdf2 "$OIDC_SEC")"
  py_authelia add-client "$AUTHELIA_CONF" "$CLIENT_ID" "$NOME" "$DIGEST" "https://$APP_DOMAIN/auth/callback/oidc" \
    || { restaura_authelia; die "Falha ao editar a configuração do Authelia."; }
  MUDOU=1
  ok "Cliente OIDC adicionado."
fi
if py_authelia user-exists "$AUTHELIA_USERS" "$EMAIL"; then
  grupos_atuais="$(py_authelia user-groups "$AUTHELIA_USERS" "$EMAIL" | tr '\n' ' ')"
  case " $grupos_atuais " in
    *" $GRUPO "*) info "Usuário $EMAIL já existe no grupo $GRUPO (senha não será mostrada de novo)." ;;
    *) restaura_authelia; die "O login '$EMAIL' já existe no Authelia em outro grupo ($grupos_atuais). Use outro e-mail para o admin, ou adicione com: ./novo-usuario.sh $SLUG $EMAIL \"Nome\" $EMAIL --permitir-varias-empresas" ;;
  esac
else
  if other="$(py_authelia email-exists "$AUTHELIA_USERS" "$EMAIL")"; then
    restaura_authelia
    die "O e-mail $EMAIL já pertence ao login '$other' no Authelia."
  fi
  SENHA_ADMIN="$(gerar_senha)"
  HASH_ADMIN="$(authelia_hash argon2 "$SENHA_ADMIN")"
  py_authelia add-user "$AUTHELIA_USERS" "$EMAIL" "Admin ${NOME}" "$EMAIL" "$HASH_ADMIN" "$GRUPO" \
    || { restaura_authelia; die "Falha ao criar o usuário no Authelia."; }
  MUDOU=1
  ok "Usuário admin $EMAIL criado no grupo $GRUPO."
fi
if [ "$MUDOU" -eq 1 ]; then
  if ! authelia_validar; then
    restaura_authelia
    die "O Authelia recusou a configuração nova (mensagem acima). Nada foi alterado."
  fi
  authelia_reiniciar
fi

log "6/7 Subindo o CRM (migrações, app, tempo real, tarefas e S3)"
gerar_compose "$SLUG"
if ! dc "$SLUG" up -d; then
  docker logs --tail 40 "crm-$SLUG-migrate" 2>&1 || true
  die "Falha ao subir o stack (log da migração acima)."
fi
esperar_saudavel "crm-$SLUG-app" 240 || { docker logs --tail 40 "crm-$SLUG-app" 2>&1 || true; die "O app não ficou saudável (log acima)."; }
esperar_saudavel "crm-$SLUG-ws" 60 || aviso "O serviço de tempo real (ws) não ficou saudável: docker logs crm-$SLUG-ws"
ok "Containers saudáveis."

log "7/7 Conferindo o endereço público (o certificado HTTPS pode levar até 1 minuto)"
codigo=000
for _ in $(seq 1 20); do
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 "https://$APP_DOMAIN/api/health" || true)"
  [ "$codigo" = "200" ] && break
  sleep 5
done
if [ "$codigo" = "200" ]; then
  ok "https://$APP_DOMAIN respondeu 200."
else
  aviso "https://$APP_DOMAIN ainda não respondeu 200 (último código: $codigo). Verifique o DNS curinga e os logs do Traefik; os containers estão no ar."
fi

: > "$DIR/.criada"

echo
echo "=============================================================="
echo " Empresa criada: $NOME"
echo "   Endereço:  https://$APP_DOMAIN"
echo "   Login:     $EMAIL"
if [ -n "$SENHA_ADMIN" ]; then
  echo "   Senha inicial: $SENHA_ADMIN   (aparece só agora; anote)"
else
  echo "   Senha: o usuário já existia; use ./redefinir-senha.sh $EMAIL se precisar de outra."
fi
echo
echo " IMPORTANTE:"
echo "  * O PRIMEIRO acesso precisa ser esse admin ($EMAIL): é o e-mail"
echo "    configurado em SEED_ADMIN_EMAIL; quem entra primeiro com ele vira administrador"
echo "    do CRM. Se outra pessoa entrar antes, ela NÃO vira administradora."
echo "  * ALLOW_FIRST_LOGIN_ADMIN fica false (o CRM em produção exige false)."
echo "  * Outras pessoas: ./novo-usuario.sh $SLUG <login> \"Nome\" <email>"
echo "    e depois convidá-las em Configurações > Usuários, dentro do CRM."
echo "=============================================================="
