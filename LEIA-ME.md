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

Chegou agora no projeto? Comece pelo [`docs/ONBOARDING.md`](docs/ONBOARDING.md).

## Onde está cada coisa

| Caminho | Conteúdo |
| --- | --- |
| `CLAUDE.md` | Regras do projeto, lidas pelo Claude Code em toda sessão |
| `docs/arquitetura.md` | Documento de arquitetura (exportado do doc) |
| `docs/ESTADO.md` | Estado do projeto: feito, em andamento, próximo e pendências |
| `CONTRIBUTING.md` | Branch, commit, PR e o que exige aprovação |
| `docs/decisoes.md` | Decisões de produto e de modelo, com data e motivo |
| `docs/principios-produto.md` | Princípios de UI e UX, obrigatórios para qualquer tela |
| `docs/documentos-clinicos.md` | Desenho dos documentos clínicos |
| `docs/producao-indicadores.md` e `docs/regras-backoffice.md` | Referência de produção, indicadores e regras externas para as próximas fases |
| `db/migrations/` | Schema do banco, em SQL, numerado e imutável |
| `db/tests/` | Testes do banco: estrutura, isolamento, imutabilidade |
| `db/seed/` | Dados sintéticos de desenvolvimento |
| `keycloak/` | Realm `pep` (login com senha + OTP obrigatório) e os testes dele. Mudou o realm? Recrie o container: `docker compose up -d --force-recreate keycloak` |
| `apps/api/` | API em NestJS: login pelo Keycloak (com OTP), tenant pelo cabeçalho `X-Tenant-Id`, uma transação por requisição. Suba com `make api` |
| `apps/api/src/modulos/portabilidade/` | Exportação do prontuário em FHIR R4 (`GET /pacientes/:id/fhir`). Os testes validam o resultado com o validador oficial do HL7, que roda no container `fhir-validador` (porta 3500) |
| `packages/` | Código compartilhado: `dominio` (CPF, CNS, JSON canônico) e `db` (acesso ao banco com `comTenant`) |
| `.claude/` | Permissões, hooks, o comando `/nova-tabela` e a skill `frontend-design` (D22) do Claude Code |
| `.githooks/` | Barreiras do commit (segredos e migrações antigas) e do push (nada direto na `main`) |
| `.github/` | CI, Dependabot e modelos de issue |
