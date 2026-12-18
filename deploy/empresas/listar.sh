#!/usr/bin/env bash
# Lista as empresas, o estado dos containers e a memória usada por empresa.
# Uso: ./listar.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
. ./lib/comum.sh

precisa_docker

STATS="$(docker stats --no-stream --format '{{.Name}}\t{{.MemUsage}}' 2>/dev/null || true)"

mem_de() { # soma, em MiB, a memória dos containers com os nomes EXATOS passados como argumento
  local nomes
  nomes="$(printf '%s\n' "$@")"
  printf '%s\n' "$STATS" | LISTA="$nomes" awk -F'\t' '
    BEGIN { c = split(ENVIRON["LISTA"], l, "\n"); for (i = 1; i <= c; i++) pedido[l[i]] = 1 }
    ($1 in pedido) {
      split($2, a, " / "); v = a[1]; n = v + 0
      if (v ~ /GiB/) n *= 1024; else if (v ~ /KiB/) n /= 1024; else if (v ~ /kB/) n /= 1024; else if (v ~ /B$/ && v !~ /MiB/) n /= 1048576
      soma += n
    }
    END { printf "%d", soma }'
}

estado_de() {
  local ctr="$1" st sa
  st="$(docker inspect -f '{{.State.Status}}' "$ctr" 2>/dev/null || echo ausente)"
  sa="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$ctr" 2>/dev/null || true)"
  if [ -n "$sa" ]; then printf '%s/%s' "$st" "$sa"; else printf '%s' "$st"; fi
}

printf '%-18s %-26s %-22s %-10s %s\n' "EMPRESA" "NOME" "APP" "MEM(MiB)" "ENDEREÇO"
total=0
n=0
while IFS= read -r slug; do
  [ -n "$slug" ] || continue
  nome="$(env_get "$(dir_empresa "$slug")/empresa.info" NOME)"
  mem="$(mem_de "crm-$slug-app" "crm-$slug-ws" "crm-$slug-worker" "crm-$slug-s3")"
  total=$((total + mem))
  n=$((n + 1))
  printf '%-18s %-26s %-22s %-10s %s\n' "$slug" "${nome:0:26}" "$(estado_de "crm-$slug-app")" "$mem" "https://$(dominio_app "$slug")"
done < <(lista_empresas)

[ "$n" -gt 0 ] || echo "(nenhuma empresa criada ainda)"
echo
echo "Memória das empresas somadas: ${total} MiB em $n empresa(s)."
echo "Evolution: $(estado_de "$EVOLUTION_CTR"), $(mem_de "$EVOLUTION_CTR") MiB"
echo "Postgres compartilhado: $(mem_de "$PG_CTR") MiB | Garage: $(mem_de "$GARAGE_CTR") MiB | Authelia: $(mem_de "$AUTHELIA_CTR") MiB"
if [ -r /proc/meminfo ]; then
  awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {printf "Memória da VPS: %d MiB livres de %d MiB\n", a/1024, t/1024}' /proc/meminfo
fi
