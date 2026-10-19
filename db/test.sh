#!/bin/sh
# Roda cada arquivo de db/tests como um teste. Um teste falha quando o SQL
# levanta erro. Use as mesmas variáveis do psql que o migrate.sh.
set -u

DIR=$(cd "$(dirname "$0")" && pwd)
falhas=0
total=0

for arquivo in "$DIR"/tests/*.sql; do
  [ -e "$arquivo" ] || continue
  nome=$(basename "$arquivo")
  total=$((total + 1))
  if saida=$(psql -X -q -v ON_ERROR_STOP=1 -f "$arquivo" 2>&1); then
    echo "  ok      $nome"
  else
    echo "  FALHOU  $nome"
    echo "$saida" | sed 's/^/          /'
    falhas=$((falhas + 1))
  fi
done

if [ "$falhas" -ne 0 ]; then
  echo "  $falhas de $total teste(s) falharam" >&2
  exit 1
fi
echo "  $total teste(s) passaram"
