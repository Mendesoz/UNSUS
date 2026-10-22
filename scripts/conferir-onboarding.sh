#!/bin/sh
# Confere se o docs/ONBOARDING.md acompanha o repositório: todo comando do
# make, toda pasta versionada, todo serviço do compose e todo módulo da API
# precisam aparecer no guia. Roda no make check e no CI.
set -eu

cd "$(dirname "$0")/.."
GUIA=docs/ONBOARDING.md
faltando=""

falta() { faltando="$faltando\n  - $1"; }
cita() { grep -qF -- "$1" "$GUIA"; }

# Comandos do make com descrição (## ...), menos a própria ajuda
for alvo in $(grep -E '^[a-z-]+:.*## ' Makefile | cut -d: -f1 | grep -vx ajuda); do
  cita "make $alvo" || falta "comando: make $alvo"
done

# Pastas versionadas: as do primeiro nível, as de db/, apps/, packages/ e data/
for pasta in $(git ls-files | awk -F/ 'NF > 1 { print $1 "/" } NF > 2 && $1 ~ /^(db|apps|packages|data)$/ { print $1 "/" $2 "/" }' | sort -u); do
  cita "\`$pasta" || falta "pasta: $pasta"
done

# Serviços do docker-compose.yml
for servico in $(awk '/^services:/ { dentro = 1; next } /^[^ #]/ { dentro = 0 } dentro && /^  [a-z][a-z0-9-]*:/ { sub(":", "", $1); print $1 }' docker-compose.yml); do
  cita "\`$servico\`" || falta "serviço do compose: $servico"
done

# Módulos da API
for modulo in $(ls apps/api/src/modulos); do
  cita "\`$modulo\`" || falta "módulo da API: $modulo"
done

if [ -n "$faltando" ]; then
  printf "O $GUIA está desatualizado. Falta citar:$faltando\n" >&2
  printf "Atualize o guia no mesmo PR (veja a seção \"Mapa das pastas\").\n" >&2
  exit 1
fi
echo "  $GUIA em dia"
