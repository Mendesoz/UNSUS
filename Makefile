# Comandos do projeto. Rode "make" para ver a lista.

DC   := docker compose
EXEC := $(DC) exec -T db

# Credenciais do .env para os testes de integração e a introspecção do banco
-include .env
export POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB POSTGRES_PORT PEP_APP_PASSWORD KEYCLOAK_ADMIN KEYCLOAK_ADMIN_PASSWORD

.DEFAULT_GOAL := ajuda
.PHONY: ajuda setup dev up down db-migrate db-seed db-reset db-test db-tipos terminologia regras api psql teste check logs

ajuda: ## Mostra esta lista
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-12s %s\n", $$1, $$2}'

setup: ## Primeira vez: cria o .env, liga os hooks do git e baixa as imagens
	@sh scripts/setup.sh

dev: up db-migrate regras db-seed ## Sobe tudo, aplica migrações e carrega dados sintéticos
	@echo "  ambiente pronto: Postgres :5432, Keycloak :8080, Redis :6379, validador FHIR :3500"

up: ## Sobe os containers e espera ficarem saudáveis
	@$(DC) up -d --wait

down: ## Para os containers (os dados ficam)
	@$(DC) down

db-migrate: ## Aplica as migrações pendentes no banco de desenvolvimento
	@$(EXEC) sh /db/migrate.sh

db-seed: ## Carrega os dados sintéticos
	@$(EXEC) sh -c 'for f in /db/seed/*.sql; do psql -X -q -v ON_ERROR_STOP=1 -f "$$f"; done'
	@echo "  dados sintéticos carregados"

db-reset: ## Apaga e recria o banco de desenvolvimento do zero
	@$(EXEC) sh -c 'psql -X -q -d postgres -c "drop database if exists \"$$PGDATABASE\" with (force)" -c "create database \"$$PGDATABASE\""'
	@$(MAKE) -s db-migrate db-seed

db-test: ## Cria um banco descartável, aplica as migrações e roda os testes
	@$(EXEC) psql -X -q -d postgres -c "drop database if exists pep_teste with (force)" -c "create database pep_teste"
	@$(EXEC) env PGDATABASE=pep_teste sh /db/migrate.sh
	@$(EXEC) env PGDATABASE=pep_teste sh /db/test.sh

db-tipos: ## Regenera os tipos TypeScript do banco (packages/db/src/gerado) por introspecção
	@pnpm --filter @pep/db db:tipos

terminologia: ## Carrega uma tabela oficial. Ex.: make terminologia SISTEMA=CBO VIGENTE_DE=2026-10-01 ARQUIVOS="data/terminologias/cbo/CBO2002 - Ocupacao.csv"
	@test -n "$(SISTEMA)" && test -n "$(ARQUIVOS)" || { echo "  informe SISTEMA (CID10, CIAP2, CBO, SIGTAP) e ARQUIVOS; veja data/terminologias/LEIA-ME.md" >&2; exit 2; }
	@pnpm -s --filter @pep/terminologias build >/dev/null
	@node packages/terminologias/dist/cli.js $(SISTEMA) $(if $(VIGENTE_DE),--vigente-de $(VIGENTE_DE)) "$(ARQUIVOS)"

regras: ## Carrega as regras com vigência de data/regras/*.json (veja data/regras/LEIA-ME.md)
	@pnpm -s --filter @pep/regras build >/dev/null
	@node packages/regras/dist/cli.js $(wildcard data/regras/*.json)

api: ## Compila e sobe a API local na porta 3001 (precisa do make dev)
	@pnpm -s turbo run build --filter=@pep/api --output-logs=errors-only
	@cd apps/api && PEP_BANCO=$(POSTGRES_DB) node dist/main.js

psql: ## Abre o psql no banco de desenvolvimento
	@$(DC) exec db psql

teste: ## Roda os testes de um pacote com as credenciais do .env. Ex.: make teste PACOTE=@pep/api
	@pnpm --filter $(or $(PACOTE),@pep/api) test

check: db-test ## Tudo que o CI roda: banco, lint, tipos, testes do código e a conferência do docs/ONBOARDING.md
	@sh scripts/conferir-onboarding.sh
	@if [ -f package.json ]; then pnpm -r --if-present lint && pnpm -r --if-present typecheck && pnpm -r --if-present test; fi

logs: ## Mostra os logs dos containers
	@$(DC) logs -f --tail=100
