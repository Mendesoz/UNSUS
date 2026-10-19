#!/bin/sh
# Roda só na primeira inicialização do container do banco.
# Cria o papel da aplicação com a senha do .env. A migração 0001 não recria
# o papel se ele já existir.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
create role pep_app login nobypassrls password '${PEP_APP_PASSWORD}';
EOSQL
