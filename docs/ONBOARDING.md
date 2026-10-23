# Onboarding

Guia para quem nunca viu o projeto. Leia de cima para baixo no primeiro dia. Depois, ele serve de consulta.

**Este guia é rotina do repositório.** Se você mudar a stack, um comando do `make`, uma pasta ou um serviço do compose, atualize este arquivo no mesmo PR. O `make check` e o CI conferem e falham se ele ficar para trás (`scripts/conferir-onboarding.sh`).

## O que o sistema faz e para quem

O UNSUS (codinome) é um prontuário eletrônico do paciente (PEP) em nuvem, com um único modelo de dados para atendimento pelo SUS, por convênio e particular.

A ordem de entrada no mercado é:
1. clínicas privadas (Fase 1);
2. a Atenção Básica dos municípios (Fase 2);
3. hospitais (Fase 3).

A tese central é a **portabilidade**: o histórico do paciente entra inteiro quando o cliente chega, importado do sistema anterior, e sai inteiro quando ele vai embora, exportado em FHIR. No SUS, o que vira verba é o que foi **registrado, aceito e contado**, por isso o modelo é desenhado para a produção não se perder (`docs/producao-indicadores.md`).

**Fase atual: 1** (Clínica). A Fase 0 (fundação) terminou em 2026-10-22.

## Leitura obrigatória antes do primeiro PR

| Arquivo | Por quê |
| --- | --- |
| `CLAUDE.md` | As **regras invioláveis** do projeto (isolamento por tenant, registro imutável, auditoria, procedência...). Valem para pessoas e para o Claude Code |
| `docs/ESTADO.md` | Onde o projeto está hoje: o que está feito, o que está em andamento, o que vem depois e o que está pendente |
| `CONTRIBUTING.md` | Branch, commit, PR e o que precisa de aprovação antes de implementar |
| `docs/decisoes.md` | Todas as decisões de produto e de modelo, com data e motivo. Antes de "melhorar" algo estranho, procure aqui por que ele é assim |
| `docs/arquitetura.md` | Visão do produto, módulos, fluxo do paciente e modelo de dados |
| `docs/producao-indicadores.md` | O que faz a produção do SUS contar ou se perder (regra 12) |
| `docs/regras-backoffice.md` | Regras externas (SIGTAP, CNES, TISS...) para as próximas fases |
| `docs/principios-produto.md` | Princípios de UI e UX. Obrigatório antes de fazer qualquer tela |
| `docs/documentos-clinicos.md` | Desenho dos documentos clínicos: simples, bonito, fácil de imprimir |

## Stack e versões

As versões ficam fixas no `package.json` de cada pacote e no `docker-compose.yml`. O pnpm só instala versões publicadas há pelo menos 14 dias (`minimumReleaseAge` em `pnpm-workspace.yaml`).

| Camada | Tecnologia | Versão |
| --- | --- | --- |
| Runtime | Node.js | 22 (`.nvmrc`; mínimo 22.12) |
| Pacotes | pnpm (via corepack) | 12.14.0 |
| Monorepo | Turborepo | 2.11.7 |
| Linguagem | TypeScript | 6.0.3 |
| API | NestJS (monólito modular, ESM) | 12.1.2 |
| Validação | Zod | 4.6.5 |
| Tokens OIDC | jose | 6.2.12 |
| Banco | PostgreSQL com Row-Level Security | 16 |
| Acesso ao banco | Drizzle ORM, só para consulta e tipos (introspecção) | 0.45.3 (drizzle-kit 0.31.11) |
| Identidade | Keycloak (OIDC, MFA por OTP obrigatório) | 26.0 |
| Filas | Redis (BullMQ entra com o primeiro worker) | 7 |
| Validação FHIR | Validador oficial do HL7 (validator-wrapper) | 1.0.84 |
| Testes | Vitest | 5.0.3 |
| Lint | ESLint + typescript-eslint | 10.12.0 / 8.71.1 |
| Web (Fase 1, ainda não existe) | Next.js + React + shadcn/ui | a definir |

## Subir o ambiente local do zero

### 1. Pré-requisitos

- **Windows:** WSL2 com Ubuntu, e o projeto **dentro** do WSL (`~/UNSUS`), nunca em `C:\`. O Docker Desktop precisa da integração com o WSL ligada.
- **Ferramentas:** `git`, `make`, `jq` e Docker com Compose v2. No Ubuntu: `sudo apt install make jq`.
- **Node 22 dentro do WSL** (não o do Windows), com o pnpm pelo corepack:
  ```sh
  curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
  source ~/.nvm/nvm.sh && nvm install && corepack enable
  ```
- **Memória:** pelo menos 6 GB livres para o Docker. Só o validador FHIR usa 3 GB.

### 2. Clonar e preparar

```sh
git clone git@github.com:Mendesoz/UNSUS.git ~/UNSUS
cd ~/UNSUS
make setup
```

O `make setup`:
- cria o `.env` a partir do `.env.example`, com senhas aleatórias. **O `.env` nunca vai para o git**, e o hook de pre-commit bloqueia;
- liga os hooks do git (`.githooks/`);
- instala as dependências com `pnpm install --frozen-lockfile`;
- baixa as imagens do Docker.

### 3. Subir os serviços, o banco e os dados sintéticos

```sh
make dev
```

Ele sobe os quatro serviços do `docker-compose.yml` e espera todos ficarem saudáveis:

| Serviço | Porta (só em 127.0.0.1) | Para quê |
| --- | --- | --- |
| `db` | 5432 | PostgreSQL 16 |
| `keycloak` | 8080 | Login (realm `pep`, importado de `keycloak/realm-pep.json`) |
| `redis` | 6379 | Filas (ainda sem uso) |
| `fhir-validador` | 3500 | Validador FHIR, usado nos testes da exportação |

Depois, o `make dev`:
- aplica as migrações (`db/migrate.sh`, que registra cada uma em `controle.migracao` e falha se uma migração aplicada tiver sido alterada);
- carrega os **dados sintéticos** de `db/seed/`: dois tenants de exemplo, estabelecimentos, profissionais, lotações e pacientes. Os CPFs e CNS do seed são propositalmente inválidos.

Para começar do zero de novo: `make db-reset`.

### 4. Subir a API

```sh
make api        # compila e sobe em http://127.0.0.1:3001
```

`GET /saude` responde sem login. Todas as outras rotas exigem dois cabeçalhos:
- `Authorization: Bearer <token do Keycloak>`, com senha **e** OTP;
- `X-Tenant-Id: <uuid do tenant>`.

**Usuário para testar à mão:** ainda não há um usuário pronto. Os testes de integração criam os seus (`keycloak/teste/keycloak.ts` e `apps/api/test/apoio.ts`). Para chamar a API manualmente:
1. Crie um usuário no console do Keycloak (http://127.0.0.1:8080, realm `pep`). O admin e a senha estão no seu `.env`.
2. Configure o OTP desse usuário com um app autenticador.
3. Ligue o `sub` dele a um tenant com uma linha na tabela `usuario` (`make psql`).

Um comando para isso fica para a Fase 1, junto com a web.

### Comandos do dia a dia

`make` sem argumento lista todos.

| Comando | O que faz |
| --- | --- |
| `make setup` | Primeira vez: `.env`, hooks, dependências e imagens |
| `make dev` | Sobe tudo, aplica as migrações e carrega os dados sintéticos |
| `make up` / `make down` | Sobe ou para os containers (os dados ficam no volume) |
| `make db-migrate` | Aplica as migrações pendentes no banco de desenvolvimento |
| `make db-seed` | Carrega os dados sintéticos (é idempotente) |
| `make db-reset` | Apaga e recria o banco de desenvolvimento |
| `make db-tipos` | Regenera os tipos do banco em `packages/db/src/gerado` depois de uma migração nova. O CI confere se estão em dia |
| `make terminologia` | Carrega uma tabela oficial (veja `data/terminologias/LEIA-ME.md`) |
| `make regras` | Carrega as regras com vigência de `data/regras/` (o `make dev` também carrega) |
| `make api` | Compila e sobe a API na porta 3001 |
| `make psql` | Abre o psql no banco de desenvolvimento |
| `make logs` | Mostra os logs dos containers |

## Testes e lint

| Comando | O que faz |
| --- | --- |
| `make check` | **Tudo o que o CI roda.** Rode antes de dizer que algo está pronto. Inclui o `make db-test`, lint, tipos, testes de todos os pacotes e a conferência deste guia |
| `make db-test` | Cria o banco descartável `pep_teste`, aplica todas as migrações e roda os arquivos de `db/tests/` |
| `pnpm -r lint` / `pnpm -r typecheck` | Só lint ou só tipos, em todos os pacotes |
| `make teste PACOTE=@pep/api` | Só os testes de um pacote, com as credenciais do `.env` (que o `Makefile` exporta). Precisa do `make dev` e do `make db-test` antes |

Como os testes funcionam:
- **Integração contra os serviços reais**, sem mock: o Postgres do compose (banco `pep_teste`), o Keycloak e o validador FHIR. **RLS nunca é testada com mock do banco.**
- **Testes do banco:** cada arquivo de `db/tests/` roda dentro de `begin; ... rollback;` e falha quando o SQL levanta erro. O `0000_estrutura.sql` falha se alguma tabela ficar sem `tenant_id` ou sem RLS completa.
- **Dados:** só dados **sintéticos**. CPF e CNS saem de `gerarCpf()` e `gerarCns()` (`@pep/dominio`).
- **Fronteiras:** uma regra de lint própria (`apps/api/eslint/fronteiras.mjs`) impede um módulo de importar as tabelas ou o interior de outro.

## Mapa das pastas

| Caminho | O que vive ali | Por quê |
| --- | --- | --- |
| `apps/api/` | API NestJS | O backend é um monólito modular: um deploy, módulos com fronteiras |
| `apps/api/src/infra/` | Autenticação (guard OIDC), transação por requisição com `app.tenant_id`, contexto, perfis, validação, erros e log de segurança | O que vale para todos os módulos |
| `apps/api/src/modulos/` | Um diretório por módulo: `nucleo`, `cidadao`, `clinico`, `terminologia`, `auditoria`, `portabilidade` e `regras` (motor de regras: avaliação, pendências e configuração do gestor) | Cada módulo é dono das suas tabelas (`tabelas.ts`) e só expõe serviços pelo `index.ts` (regra 4) |
| `apps/api/test/` | Testes de integração da API e o apoio (`apoio.ts`, `fhir-validador.ts`) | Testam contra os serviços reais |
| `apps/api/eslint/` | Regra de lint das fronteiras entre módulos | Para a regra 4 não depender de revisão humana |
| `packages/dominio/` | CPF, CNS, JSON canônico, hash SHA-256, uuid | Regras puras, sem I/O, que a API e a futura web usam |
| `packages/db/` | Conexão, `comTenant` e os tipos gerados do banco (`src/gerado/`, **não edite à mão**) | O banco é a fonte da verdade, e o Drizzle só lê por introspecção (`make db-tipos`) |
| `packages/regras/` | Motor de regras puro (condição declarativa, vigência, severidade) e a carga de `data/regras/` | A regra é dado com vigência, nunca código (regra 12); o avaliador é testável sem banco |
| `packages/terminologias/` | Leitores e carga com vigência de CBO, CID-10, CIAP-2 e SIGTAP | As tabelas oficiais mudam (o SIGTAP, todo mês) e precisam valer pela data do fato |
| `keycloak/` | O realm `pep` como código (`realm-pep.json`) e os testes dele | Login, MFA e clientes versionados. Mudou o realm? `docker compose up -d --force-recreate keycloak` |
| `db/migrations/` | O schema, em SQL numerado | **Nunca edite uma migração commitada**: crie a próxima. Hooks e CI bloqueiam |
| `db/tests/` | Testes do banco (estrutura, isolamento, imutabilidade, regras) | As regras críticas vivem no banco e são testadas lá |
| `db/seed/` | Dados sintéticos de desenvolvimento | Nunca dado real |
| `db/init/` | Script que o Postgres roda na primeira subida | Cria o papel da aplicação |
| `data/regras/` | As regras da pré-crítica em JSON, versionadas no git (veja o `LEIA-ME.md` da pasta) | Uma versão carregada não muda: a mudança de norma vira versão nova |
| `data/terminologias/` | Os arquivos oficiais de terminologia (baixados à mão; veja o `LEIA-ME.md` da pasta) | Fora do código e carregados com `make terminologia` |
| `docs/` | Arquitetura, decisões, produção e indicadores, backoffice e este guia | O porquê das coisas |
| `scripts/` | `setup.sh` e `conferir-onboarding.sh` | Automação que não cabe no `Makefile` |
| `.claude/` | Permissões, hooks, o comando `/nova-tabela` e a skill `frontend-design` (Apache 2.0, D22) do Claude Code | O Claude Code segue as mesmas regras e é barrado pelos mesmos hooks |
| `.githooks/` | Pre-commit: bloqueia o `.env`, a alteração de migração antiga e segredos. Pre-push: bloqueia o push direto na `main` | Barreiras para pessoas, com ou sem Claude |
| `.github/` | CI (banco, migrações imutáveis, segredos, código), Dependabot e os modelos de issue (tarefa, bug, decisão) | O mesmo que o `make check`, a cada PR |

## Como trabalhar

- **Fluxo:**
  - uma branch por etapa, nunca direto na `main`;
  - `make check` verde antes do PR;
  - PR com descrição;
  - squash merge depois do CI verde.

  Os detalhes (nomes de branch, formato de commit, revisão e o que exige aprovação) estão no `CONTRIBUTING.md`.
- **Fim de etapa:** atualize o `docs/ESTADO.md` no mesmo PR.
- **Idioma:** o domínio, os comentários e as mensagens de commit são em **português**. Os identificadores ficam sem acento (`paciente`, `lotacao`, `registro_clinico`).
- **Tabela nova:** passa pelo comando `/nova-tabela` do Claude Code, ou segue o mesmo roteiro à mão:
  - `tenant_id` e RLS forçada;
  - permissões;
  - um teste de isolamento em `db/tests/`.
- **Antes de mudar algo grande:** proponha um plano curto e espere a aprovação.
- **Decisão nova de produto ou de modelo:** entra em `docs/decisoes.md` no mesmo PR.
- **Dependência nova:** precisa de aprovação. O pnpm só aceita versões com pelo menos 14 dias.

### Problemas conhecidos no ambiente

| Sintoma | Causa e solução |
| --- | --- |
| `cannot open /db/migrate.sh` no `make db-test` | Depois de reiniciar o Windows, o container do banco pode perder a pasta montada. Use `docker compose up -d --force-recreate db` (os dados ficam no volume) |
| O login com OTP falha sempre | O relógio do WSL atrasou. Use `sudo hwclock -s` |
| O teste da exportação FHIR cai com "other side closed" | O validador ficou sem memória (ele precisa de 3 GB). Veja `docker compose logs fhir-validador` |
| O Keycloak não reflete uma mudança no realm | Ele só importa o realm na criação do container. Use `docker compose up -d --force-recreate keycloak` |

## Glossário do domínio

| Termo | O que é |
| --- | --- |
| **PEP** | Prontuário Eletrônico do Paciente: o registro clínico digital do paciente, que é o que este sistema é |
| **SUS** | Sistema Único de Saúde, o sistema público brasileiro; o mesmo PEP atende também convênio e particular (`fonte_pagamento`) |
| **APS / Atenção Básica** | Atenção Primária à Saúde: as UBS e as equipes de Saúde da Família dos municípios (Fase 2) |
| **UBS / eSF / eAP** | Unidade Básica de Saúde; equipe de Saúde da Família; equipe de Atenção Primária |
| **ACS** | Agente Comunitário de Saúde: visita as famílias do território |
| **e-SUS APS / PEC** | O sistema gratuito do Ministério da Saúde para a APS; o PEC é o prontuário dele, e o concorrente que importamos |
| **LEDI** | Layout do e-SUS APS para integração: fichas serializadas em Thrift, enviadas ao SISAB pelo PEC do município |
| **SISAB** | Sistema que recebe e conta a produção da APS; é dele que sai parte da verba federal |
| **SIGTAP** | A tabela oficial de procedimentos do SUS (código, regras de idade, sexo, CBO), atualizada todo mês |
| **CID-10** | A classificação internacional de doenças, usada em diagnósticos |
| **CIAP-2** | A classificação de problemas e motivos de consulta da Atenção Primária, usada no lugar ou junto do CID na APS |
| **CBO** | A Classificação Brasileira de Ocupações: diz o que o profissional é (médico clínico, enfermeiro...) e o que ele pode faturar |
| **CNES** | O cadastro nacional de estabelecimentos de saúde: código de 7 dígitos da unidade, com as equipes e os profissionais vinculados |
| **INE** | O identificador nacional de equipe (10 dígitos), registrado no CNES |
| **CPF / CNS** | Identificadores do cidadão. O CPF é o principal (D5), e o CNS (Cartão Nacional de Saúde, 15 dígitos) pode ser mais de um por paciente |
| **CADSUS** | O cadastro nacional de usuários do SUS, consultado por CPF ou CNS |
| **RNDS** | A Rede Nacional de Dados em Saúde: o barramento FHIR do Ministério para atendimentos, vacinas e exames |
| **FHIR** | O padrão HL7 de interoperabilidade (usamos o R4); é o formato da nossa exportação |
| **TISS** | O padrão da ANS para troca de dados com convênios (guias, faturamento) |
| **BPA / APAC / AIH** | Os documentos de faturamento do SUS: ambulatorial (BPA), procedimentos de alta complexidade autorizados (APAC) e internação (AIH) |
| **Competência** | O mês de referência da produção (AAAA-MM); é a regra vigente na competência de realização que vale (D10) |
| **Passagem** | A ida do paciente à unidade, da chegada ao desfecho: chegada → fila → triagem → atendimento (D2). Agendar ou passar pela fila não é produção |
| **Triagem / escuta inicial** | O acolhimento antes do atendimento; tem tabela própria e conta como procedimento (D9) |
| **Atendimento** | O encontro entre o paciente e uma lotação; só nasce quando o profissional clica em Iniciar (D1) |
| **Lotação** | Profissional + estabelecimento + CBO (+ equipe): todo ato clínico aponta para uma lotação |
| **Registro clínico** | O conteúdo do prontuário. É **imutável**: a correção é um registro novo com `substitui_id`, e cada um guarda o SHA-256 do conteúdo |
| **Registro tardio** | Atendimento lançado depois do fato (até 7 dias, configurável por tenant), para quando a internet cai |
| **Tenant** | Um cliente (clínica, município ou hospital), isolado dos outros pela RLS do Postgres |
| **Quebra de vidro** | Acesso emergencial a um prontuário fora do escopo normal, com justificativa obrigatória e registro na auditoria |
| **Procedência** | De onde um dado importado veio (`origem_sistema`, `origem_id`, `importado_em`); reimportar não duplica |
| **Outbox (`envio_lote`)** | Toda integração externa é gravada como evento na mesma transação e enviada depois por um worker; nunca se chama sistema do governo dentro de uma requisição |
