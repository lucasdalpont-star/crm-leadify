#!/usr/bin/env bash
# Funções comuns dos scripts de empresas. Não execute direto: é carregado pelos outros scripts.
# Compatível com bash 4+ (VPS) e testável em bash 3.2 (Mac).

LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_DIR="$(cd "$LIB_DIR/.." && pwd)"
REPO_CLONE_DIR="$(cd "$DEPLOY_DIR/../.." && pwd)"

# ---- Configuração (pode ser sobrescrita por variável de ambiente) ----
: "${WARPDRIVE_DIR:=/docker/warpdrive}"
: "${EMPRESAS_DIR:=/docker/empresas}"
: "${EVOLUTION_DIR:=/docker/evolution}"
: "${DOMINIO_BASE:=crm.leadifymkt.com}"
: "${AUTH_URL:=https://auth.leadifymkt.com}"
: "${REDE_DOCKER:=warpdrive_default}"
: "${IMAGEM:=crm-leadify:latest}"
: "${PG_CTR:=warpdrive-postgres-1}"
: "${GARAGE_CTR:=warpdrive-garage-1}"
: "${AUTHELIA_CTR:=warpdrive-authelia-1}"
: "${EVOLUTION_CTR:=crm-evolution}"
: "${AWSCLI_IMAGEM:=amazon/aws-cli:2.39.3}"
: "${REPO_URL:=https://github.com/lucasdalpont-star/crm-leadify}"

AUTHELIA_CONF="$WARPDRIVE_DIR/authelia/configuration.yml"
AUTHELIA_USERS="$WARPDRIVE_DIR/authelia/users_database.yml"
PY_AUTHELIA="$LIB_DIR/authelia_yaml.py"

# ---- Mensagens ----
log()   { printf '\n==> %s\n' "$*"; }
info()  { printf '    %s\n' "$*"; }
ok()    { printf '  [ok] %s\n' "$*"; }
aviso() { printf '  [atenção] %s\n' "$*" >&2; }
die()   { printf '\n[ERRO] %s\n' "$*" >&2; exit 1; }

precisa_root() {
  [ "$(id -u)" -eq 0 ] || die "Rode como root (você está de root no terminal da VPS?)."
}

precisa_comandos() {
  local c
  for c in "$@"; do
    command -v "$c" >/dev/null 2>&1 || die "Comando '$c' não encontrado. Instale antes de continuar."
  done
}

py_authelia() { python3 -I "$PY_AUTHELIA" "$@"; }

# ---- Validações ----
valida_slug() {
  local s="$1"
  [[ "$s" =~ ^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])$ ]] \
    || die "Slug inválido '$s'. Use só letras minúsculas, números e hífen, de 2 a 30 caracteres, sem hífen no começo ou no fim."
}

valida_login() {
  [[ "$1" =~ ^[a-z0-9][a-z0-9._@+-]{1,60}$ ]] \
    || die "Login inválido '$1'. Use letras minúsculas, números e . _ @ + - (de 2 a 61 caracteres). Dica: use o e-mail da pessoa."
}

valida_email() {
  [[ "$1" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "E-mail inválido: $1"
}

valida_nome() {
  py_authelia valida-nome "$1" \
    || die "Nome inválido '$1'. Use de 2 a 60 caracteres: letras, números, espaço e . & , -"
}

minusculo() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

# ---- Nomes derivados da empresa ----
nome_sql()      { printf 'crm_%s' "${1//-/_}"; }
dir_empresa()   { printf '%s/%s' "$EMPRESAS_DIR" "$1"; }
dominio_app()   { printf '%s.%s' "$1" "$DOMINIO_BASE"; }
dominio_s3()    { printf 's3-%s.%s' "$1" "$DOMINIO_BASE"; }

empresa_existe_dir() { [ -d "$(dir_empresa "$1")" ] && [ -f "$(dir_empresa "$1")/.env" ]; }

lista_empresas() {
  local d
  [ -d "$EMPRESAS_DIR" ] || return 0
  for d in "$EMPRESAS_DIR"/*/; do
    [ -f "${d}.env" ] && [ -f "${d}compose.yml" ] || continue
    d="${d%/}"
    d="${d##*/}"
    case "$d" in _*) continue ;; esac
    printf '%s\n' "$d"
  done
}

# ---- Segredos ----
gerar_hex()  { openssl rand -hex "$1"; }
gerar_b64()  { openssl rand -base64 32 | tr -d '\n'; }

# Senha de 16 caracteres sem caracteres ambíguos (sem 0 O 1 l I) e sem símbolos.
gerar_senha() {
  python3 -I -c 'import secrets
a="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"
print("".join(secrets.choice(a) for _ in range(16)))'
}

# Lê CHAVE de um arquivo KEY=VALOR sem executar o arquivo.
env_get() {
  local arquivo="$1" chave="$2"
  [ -f "$arquivo" ] || return 0
  grep -m1 "^${chave}=" "$arquivo" | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true
}

# ---- Docker ----
precisa_docker() {
  precisa_comandos docker python3 openssl sed awk
  docker info >/dev/null 2>&1 || die "Docker não está respondendo."
  docker compose version >/dev/null 2>&1 || die "Plugin 'docker compose' não encontrado."
}

container_rodando() {
  [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null || true)" = "true" ]
}

precisa_infra() {
  local c
  for c in "$PG_CTR" "$GARAGE_CTR" "$AUTHELIA_CTR"; do
    container_rodando "$c" || die "Container '$c' não está rodando. Suba o CRM atual primeiro (cd $WARPDRIVE_DIR && docker compose -f docker-compose.yml -f compose.traefik.yml up -d)."
  done
  docker network inspect "$REDE_DOCKER" >/dev/null 2>&1 || die "Rede docker '$REDE_DOCKER' não existe."
  [ -f "$AUTHELIA_CONF" ] || die "Não achei $AUTHELIA_CONF"
  [ -f "$AUTHELIA_USERS" ] || die "Não achei $AUTHELIA_USERS"
}

# Espera o container ficar saudável (ou 'running', se não tem healthcheck).
esperar_saudavel() {
  local ctr="$1" limite="${2:-180}" t=0 estado saude
  while [ "$t" -lt "$limite" ]; do
    estado="$(docker inspect -f '{{.State.Status}}' "$ctr" 2>/dev/null || echo ausente)"
    saude="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$ctr" 2>/dev/null || true)"
    if [ "$estado" = "running" ] && { [ -z "$saude" ] || [ "$saude" = "healthy" ]; }; then
      return 0
    fi
    if [ "$estado" = "exited" ] || [ "$estado" = "dead" ]; then
      return 1
    fi
    sleep 3
    t=$((t + 3))
  done
  return 1
}

# ---- Postgres (servidor compartilhado) ----
pg_admin_user() {
  [ -n "${PG_ADMIN_USER:-}" ] || PG_ADMIN_USER="$(docker exec "$PG_CTR" printenv POSTGRES_USER)"
  printf '%s' "$PG_ADMIN_USER"
}

# SQL pela entrada padrão: psql_admin [banco] <<'SQL' ... SQL
psql_admin() {
  local banco="${1:-postgres}"
  docker exec -i "$PG_CTR" psql -U "$(pg_admin_user)" -d "$banco" -v ON_ERROR_STOP=1 -q -X
}

pg_existe_banco() {
  [ "$(docker exec "$PG_CTR" psql -U "$(pg_admin_user)" -d postgres -tAXc "SELECT 1 FROM pg_database WHERE datname='$1'")" = "1" ]
}

pg_existe_papel() {
  [ "$(docker exec "$PG_CTR" psql -U "$(pg_admin_user)" -d postgres -tAXc "SELECT 1 FROM pg_roles WHERE rolname='$1'")" = "1" ]
}

# pg_criar_banco_e_papel <nome> <senha>   (nome já validado: só [a-z0-9_])
pg_criar_banco_e_papel() {
  local nome="$1" senha="$2"
  psql_admin postgres <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$nome') THEN
    CREATE ROLE "$nome" LOGIN PASSWORD '$senha' NOSUPERUSER NOCREATEDB NOCREATEROLE;
  ELSE
    ALTER ROLE "$nome" LOGIN PASSWORD '$senha';
  END IF;
END
\$\$;
SQL
  if ! pg_existe_banco "$nome"; then
    psql_admin postgres <<SQL
CREATE DATABASE "$nome" OWNER "$nome";
SQL
  fi
  psql_admin postgres <<SQL
REVOKE CONNECT ON DATABASE "$nome" FROM PUBLIC;
GRANT CONNECT ON DATABASE "$nome" TO "$nome";
SQL
  psql_admin "$nome" <<SQL
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SQL
}

# ---- Garage (S3 compartilhado) ----
garage() { docker exec "$GARAGE_CTR" /garage "$@"; }

# aws_s3 <access> <secret> <região> args...   (usa a rede interna; chaves vão por ambiente, não por argumento)
aws_s3() {
  local acc="$1" sec="$2" reg="$3"
  shift 3
  AWS_ACCESS_KEY_ID="$acc" AWS_SECRET_ACCESS_KEY="$sec" \
    docker run --rm --network "$REDE_DOCKER" \
      -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY \
      -e AWS_ENDPOINT_URL=http://garage:3900 -e "AWS_DEFAULT_REGION=$reg" \
      "$AWSCLI_IMAGEM" "$@"
}

# ---- Authelia ----
backup_arquivo() {
  local f="$1" dest
  dest="${f}.bak-$(date +%Y%m%d-%H%M%S)"
  cp -p "$f" "$dest"
  printf '%s' "$dest"
}

# authelia_hash pbkdf2|argon2 <senha>  -> imprime o digest
authelia_hash() {
  local tipo="$1" senha="$2" saida
  if [ "$tipo" = "pbkdf2" ]; then
    saida="$(docker exec "$AUTHELIA_CTR" authelia crypto hash generate pbkdf2 --variant sha512 --password "$senha" --no-confirm)"
  else
    saida="$(docker exec "$AUTHELIA_CTR" authelia crypto hash generate argon2 --password "$senha" --no-confirm)"
  fi
  saida="$(printf '%s\n' "$saida" | sed -n 's/^Digest: //p' | tr -d '\r\n')"
  [ -n "$saida" ] || die "Não consegui gerar o hash da senha com o Authelia."
  printf '%s' "$saida"
}

authelia_validar() {
  docker exec "$AUTHELIA_CTR" authelia validate-config --config /config/configuration.yml --config.experimental.filters template
}

authelia_reiniciar() {
  info "Reiniciando o Authelia (o login fica fora do ar por alguns segundos)..."
  docker restart "$AUTHELIA_CTR" >/dev/null
  esperar_saudavel "$AUTHELIA_CTR" 90 || aviso "O Authelia demorou para ficar saudável. Confira: docker logs --tail 50 $AUTHELIA_CTR"
}

# ---- Evolution ----
evolution_chave() { env_get "$EVOLUTION_DIR/.env" AUTHENTICATION_API_KEY; }

# evolution_api GET|DELETE /caminho  -> imprime o corpo da resposta (chave via ambiente)
evolution_api() {
  local metodo="$1" caminho="$2" chave
  chave="$(evolution_chave)"
  [ -n "$chave" ] || die "Chave da Evolution não encontrada em $EVOLUTION_DIR/.env"
  docker exec -e EVO_KEY="$chave" -e EVO_M="$metodo" -e EVO_P="$caminho" "$EVOLUTION_CTR" node -e '
fetch("http://127.0.0.1:8080" + process.env.EVO_P, { method: process.env.EVO_M, headers: { apikey: process.env.EVO_KEY } })
  .then(async (r) => { const t = await r.text(); console.log(t); process.exit(r.ok ? 0 : 1); })
  .catch((e) => { console.error(String(e)); process.exit(1); });
' </dev/null
}

# ---- Compose da empresa ----
dc() {
  local slug="$1"
  shift
  (cd "$(dir_empresa "$slug")" && docker compose -p "crm-$slug" -f compose.yml "$@" </dev/null)
}

gerar_compose() {
  local slug="$1" dir
  dir="$(dir_empresa "$slug")"
  sed -e "s/__SLUG__/$slug/g" \
      -e "s/__DOMINIO__/$(dominio_app "$slug")/g" \
      -e "s/__S3_HOST__/$(dominio_s3 "$slug")/g" \
      "$DEPLOY_DIR/empresa-compose.template.yml" > "$dir/compose.yml.novo"
  mv "$dir/compose.yml.novo" "$dir/compose.yml"
  cp "$DEPLOY_DIR/s3proxy.conf" "$dir/s3proxy.conf"
}

# ---- Imagem ----
# atualizar_imagem [--sem-pull]
atualizar_imagem() {
  local pull=1 versao=""
  [ "${1:-}" = "--sem-pull" ] && pull=0
  [ -f "$WARPDRIVE_DIR/Dockerfile" ] || die "Não achei $WARPDRIVE_DIR/Dockerfile"
  if [ "$pull" -eq 1 ] && [ -d "$WARPDRIVE_DIR/.git" ]; then
    log "Atualizando o código em $WARPDRIVE_DIR (git pull, branch main)"
    git -C "$WARPDRIVE_DIR" pull --ff-only "$REPO_URL" main \
      || die "git pull falhou (há alterações locais em arquivos versionados?). Veja: git -C $WARPDRIVE_DIR status"
  elif [ "$pull" -eq 1 ]; then
    aviso "$WARPDRIVE_DIR não é um repositório git; vou construir com o código que está lá."
  fi
  if [ -d "$WARPDRIVE_DIR/.git" ]; then
    versao="$(git -C "$WARPDRIVE_DIR" rev-parse --short HEAD 2>/dev/null || true)"
  fi
  if docker image inspect "$IMAGEM" >/dev/null 2>&1; then
    docker tag "$IMAGEM" "${IMAGEM%%:*}:anterior"
  fi
  log "Construindo a imagem $IMAGEM (leva alguns minutos; o CRM atual continua no ar)"
  docker build -t "$IMAGEM" --build-arg "APP_VERSION=$versao" "$WARPDRIVE_DIR"
  ok "Imagem $IMAGEM pronta (versão: ${versao:-desconhecida})."
}
