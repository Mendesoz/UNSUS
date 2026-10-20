# UNSUS

Prontuário eletrônico em nuvem, com um único modelo de dados para SUS, convênio e particular.
Codinome interno; o nome comercial ainda não foi definido.

## Requisitos

- **Windows:** WSL2 com Ubuntu, e o projeto dentro do WSL (`~/UNSUS`), não em `C:\`
- Docker Desktop com integração ao WSL ligada
- `git`, `make` e `jq` (no Ubuntu: `sudo apt install make jq`)
- Node 22 instalado dentro do WSL (não o do Windows), com o pnpm via corepack:
  ```
  curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
  source ~/.nvm/nvm.sh && nvm install && corepack enable
  ```
  O `nvm install` lê a versão do `.nvmrc`, e o corepack usa o pnpm fixado no `package.json`.

## Primeira vez

```
make setup
make dev
make db-test
```

O `make setup` cria o `.env` com senhas aleatórias e liga os hooks do git.
O `make dev` sobe o ambiente e carrega dados sintéticos.
O `make db-test` prova que o isolamento entre clientes e a imutabilidade estão funcionando.

Rode `make` para ver todos os comandos.

## Onde está cada coisa

| Caminho | Conteúdo |
| --- | --- |
| `CLAUDE.md` | Regras do projeto, lidas pelo Claude Code em toda sessão |
| `docs/arquitetura.md` | Documento de arquitetura (exportado do doc) |
| `db/migrations/` | Schema do banco, em SQL, numerado e imutável |
| `db/tests/` | Testes do banco: estrutura, isolamento, imutabilidade |
| `db/seed/` | Dados sintéticos de desenvolvimento |
| `keycloak/` | Realm `pep` (login com senha + OTP obrigatório) e os testes dele. Mudou o realm? Recrie o container: `docker compose up -d --force-recreate keycloak` |
| `apps/api/` | API em NestJS: login pelo Keycloak (com OTP), tenant pelo cabeçalho `X-Tenant-Id`, uma transação por requisição. Suba com `make api` |
| `packages/` | Código compartilhado: `dominio` (CPF, CNS, JSON canônico) e `db` (acesso ao banco com `comTenant`) |
| `.claude/` | Permissões, hooks e o comando `/nova-tabela` do Claude Code |
| `.githooks/` | Barreiras do commit (segredos e migrações antigas) |
| `.github/` | CI e Dependabot |
