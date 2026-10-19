#!/bin/sh
# Aplica as migrações de db/migrations em ordem, cada uma numa transação.
# Usa as variáveis padrão do psql (PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
# Uma migração já aplicada que tenha sido alterada faz o script falhar.
set -eu

DIR=$(cd "$(dirname "$0")" && pwd)
PSQL="psql -X -q -v ON_ERROR_STOP=1"
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"

$PSQL -c "create schema if not exists controle" \
      -c "create table if not exists controle.migracao (
            versao      text primary key,
            checksum    text not null,
            aplicada_em timestamptz not null default now())"

aplicadas=0
for arquivo in "$DIR"/migrations/*.sql; do
  [ -e "$arquivo" ] || continue
  versao=$(basename "$arquivo")
  soma=$(sha256sum "$arquivo" | cut -d' ' -f1)
  registrada=$($PSQL -At -c "select checksum from controle.migracao where versao = '$versao'")

  if [ -n "$registrada" ]; then
    if [ "$registrada" != "$soma" ]; then
      echo "ERRO: a migração $versao foi alterada depois de aplicada." >&2
      echo "      Migrações aplicadas não mudam: crie uma nova com o próximo número." >&2
      exit 1
    fi
    continue
  fi

  echo "  aplicando $versao"
  { cat "$arquivo"
    printf "\ninsert into controle.migracao (versao, checksum) values ('%s', '%s');\n" "$versao" "$soma"
  } | $PSQL -1 -f -
  aplicadas=$((aplicadas + 1))
done

echo "  migrações em dia ($aplicadas nova(s))"
