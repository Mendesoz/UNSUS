# PEP — instruções para o Claude Code

Prontuário eletrônico (PEP) em nuvem, multi-tenant, com **um único modelo de dados para SUS, convênio e particular**. A tese do produto é a **portabilidade**: o histórico do paciente entra inteiro quando o cliente chega e sai inteiro quando ele vai embora.

Documentação completa: `docs/arquitetura.md`. O schema atual é a soma das migrações em `db/migrations/`.
Regras externas de backoffice (SIGTAP, CNES, TISS, NFS-e, receita de controlados, BNAFAR): `docs/regras-backoffice.md`. É referência para o modelo de dados; nada dele se implementa antes da fase indicada.
Produção e indicadores (cofinanciamento da APS, C1 a C7, OCI, metas hospitalares, conferência de produção): `docs/producao-indicadores.md`. Na saúde pública é isso que mais conta; leia antes de modelar qualquer dado clínico ou de cadastro (regra 12).
Decisões de produto e de modelo: `docs/decisoes.md`. Toda decisão nova entra lá.
Estado do projeto (feito, em andamento, próximo, pendências): `docs/ESTADO.md`. Regras de branch, commit e PR: `CONTRIBUTING.md`.
Documentos clínicos (receita, exames, encaminhamento...): `docs/documentos-clinicos.md`. Leia antes de implementar qualquer documento.
Princípios de UI e UX: `docs/principios-produto.md`. **Obrigatório para qualquer tela**: confira a tela contra cada princípio antes do PR.
Guia para quem chega no projeto: `docs/ONBOARDING.md`. Mudou stack, comando, pasta, serviço ou módulo? Atualize o guia no mesmo PR.

## Fases

| Fase | Escopo | Critério de pronto |
| --- | --- | --- |
| 0 — Fundação e portabilidade | Monorepo, Docker, Keycloak com MFA, tenants com RLS, `log_acesso`, terminologias, modelo compatível com o SUS, exportação FHIR | Testes de isolamento passando e um prontuário completo exportado em FHIR válido |
| 1 — Clínica (MVP) | Agenda, atendimento, receita/atestado com ICP-Brasil, financeiro, TISS, importadores | Clínicas pagando e uma migração real sem perda de histórico |
| 2 — Atenção Básica | CNES, CADSUS, CIAP-2, LEDI → SISAB, app do ACS, vacinação, RNDS, importador do PEC e-SUS | UBS piloto e lotes LEDI aceitos no SISAB |
| 3 — Hospitalar | Internação, leitos, prescrição e checagem, SAE, AIH/BPA | — |

**Fase atual: 1** (a Fase 0 terminou em 2026-10-22). Não implemente nada de fases posteriores sem pedido explícito.

## Stack

- Monorepo com pnpm + Turborepo
  - `apps/web`: Next.js + React + TypeScript + shadcn/ui
  - `apps/api`: NestJS (monólito modular)
  - `packages/*`: tipos e código compartilhados
- PostgreSQL 16+ com Row-Level Security.
  - **O schema é dono das migrações SQL** em `db/migrations`, aplicadas por `db/migrate.sh`. Nenhuma ferramenta gera ou altera migração sozinha.
  - ORM: Drizzle, decidido na Fase 0 (`docs/decisoes.md`). Ele serve só para consultas e tipos, lidos do banco por introspecção (`make db-tipos`).
- Keycloak (OIDC, MFA obrigatório para profissionais)
- Redis + BullMQ (filas)
- Armazenamento compatível com S3 para anexos: escolher na Fase 1, quando houver anexos.
- Docker Compose para o ambiente local
- Testes de integração contra Postgres real (o banco do compose), nunca com mock do banco para RLS

## Regras invioláveis

1. **Isolamento por tenant.**
   - Toda tabela de negócio tem `tenant_id uuid not null` e política RLS.
   - A API faz `SET LOCAL app.tenant_id` no início de cada transação.
   - A aplicação conecta com um papel sem `BYPASSRLS` e que não é dono das tabelas.
   - Toda tabela nova precisa de um teste provando que um tenant não lê dados de outro.
2. **Registro clínico é imutável.**
   - Um trigger bloqueia `UPDATE` e `DELETE` em `registro_clinico`.
   - Uma correção é uma nova linha, com `substitui_id` apontando para a anterior.
   - Cada registro guarda o SHA-256 do conteúdo canônico (JSON com chaves ordenadas).
3. **Auditoria de acesso.**
   - Toda leitura ou escrita de dado de paciente grava uma linha em `log_acesso`.
   - A tabela é append-only: o papel da aplicação não tem `UPDATE` nem `DELETE` nela.
4. **Fronteiras de módulo.** Um módulo não lê tabela de outro. A comunicação acontece pelos serviços que cada módulo exporta.
5. **Integrações externas só via outbox.**
   - O evento é gravado em `envio_lote` na mesma transação e enviado por um worker.
   - Nunca chame um sistema do governo dentro de uma requisição clínica. A única exceção é a consulta de cidadão no CADSUS.
6. **Procedência.**
   - `paciente` e `registro_clinico` têm `origem_sistema`, `origem_id` e `importado_em`.
   - A importação é idempotente por `(tenant_id, origem_sistema, origem_id)`.
   - Nada importado é descartado: o que não mapeia vira documento histórico.
7. **Códigos clínicos** (CID-10, CIAP-2, SIGTAP) vão em `registro_codigo`, e não só dentro do JSON. As terminologias têm vigência (`vigente_de`, `vigente_ate`).
8. **Registro tardio.**
   - `atendimento.inicio` pode estar até N dias no passado: 7 por padrão, configurável por tenant.
   - A API rejeita lançamentos além do prazo.
   - `registrado_em` guarda quando o atendimento foi digitado.
9. **Fonte de pagamento.** Todo atendimento tem `fonte_pagamento`: `sus`, `convenio` ou `particular`.
10. **Dados e segredos.**
    - Nunca use dados reais de pacientes em seeds, testes, fixtures ou logs. Use apenas dados sintéticos.
    - Nunca coloque segredos no repositório (use `.env` fora do git e `.env.example` com placeholders).
    - Dado real de paciente nunca vai para servidor de terminologia externo (como o tx.fhir.org que o validador FHIR consulta). Perto de dado real, a terminologia passa a ser local.
11. **Origem do código.** Não use código, documentação nem dados de outros fornecedores ou empregadores. Tudo é escrito do zero ou vem de bibliotecas abertas com licença compatível.
12. **Produção conta.** A verba do SUS depende do que foi registrado, aceito e contado, e não do que foi feito (`docs/producao-indicadores.md`).
    - Todo dado clínico ou de cadastro é modelado para poder ser contado: estruturado, com data do fato, lotação (CBO, CNES), paciente identificado e finalizado.
    - Ao criar ou mudar uma tabela ou rota clínica, confira se ela permite detectar as seis causas de produção perdida (não registrada, inválida, cadastro, CNES, não enviada, oportunidade perdida).
    - Regras de indicador, de destino e de habilitação entram como dado com vigência, nunca no código.

## Convenções

- O domínio fica em português, sem acentos nos identificadores: `paciente`, `atendimento`, `lotacao`, `registro_clinico`.
- Os comentários de código e as mensagens de commit também são em português.
- IDs são `uuid`.
- Datas são `timestamptz`, armazenadas em UTC e exibidas em `America/Sao_Paulo`.
- Migrações SQL são versionadas e nunca editadas depois de aplicadas.
- CPF tem 11 dígitos sem máscara, e CNS tem 15. Valide os dígitos verificadores dos dois.
- Os arquivos oficiais de terminologia (CID-10, CBO, CIAP-2, SIGTAP) ficam em `data/terminologias/`. Escreva os carregadores, mas não baixe nada da internet sem pedir.

## Automação

| Comando | O que faz |
| --- | --- |
| `make setup` | Primeira vez: cria o `.env` com senhas aleatórias e liga os hooks do git |
| `make dev` | Sobe Postgres, Keycloak e Redis, aplica migrações e carrega dados sintéticos |
| `make db-test` | Cria um banco descartável, aplica todas as migrações e roda `db/tests` |
| `make check` | Tudo que o CI roda, inclusive a conferência do `docs/ONBOARDING.md`; rode antes de dizer que algo está pronto |
| `make db-reset` | Recria o banco de desenvolvimento do zero |

O que já roda sozinho, e não deve ser desligado nem contornado:

- **Hooks do Claude Code** (`.claude/hooks`):
  - Antes de editar, bloqueiam mudanças em migração já commitada.
  - Depois de editar uma migração ou um teste, rodam `make db-test`. Se o hook devolver erro, corrija antes de seguir.
- **Teste `db/tests/0000_estrutura.sql`:** falha se qualquer tabela ficar sem `tenant_id` (a não ser que tenha a marca `[global]`) ou sem RLS completa.
- **Hooks do git** (`.githooks`):
  - o pre-commit bloqueia o `.env` e a alteração de migração antiga;
  - o pre-push bloqueia o push direto na `main`, porque tudo entra por PR.
- **CI no GitHub Actions:** banco, imutabilidade das migrações, varredura de segredos e, quando existir, lint, tipos e testes do código.
- **Dependabot:** abre PRs semanais de atualização.
- **`scripts/conferir-onboarding.sh`:** no `make check` e no CI, falha se o `docs/ONBOARDING.md` não citar todo comando do `make`, pasta versionada, serviço do compose e módulo da API.

Para criar tabela, use o comando `/nova-tabela`. Ele já inclui RLS, permissões e teste de isolamento.

## Como trabalhar

- As issues do GitHub são o acompanhamento do projeto. Valem as regras de issue do `CONTRIBUTING.md`:
  - toda pendência nova vira issue com etiqueta de prioridade;
  - todo PR cita a issue que resolve (`Fecha #N (Closes #N)`: o GitHub só fecha a issue no merge com a palavra em inglês);
  - uma issue com a etiqueta `decisao` e marcada como **bloqueante** não é implementada sem a resposta do dono do produto **nela**.
- **Antes de começar uma etapa**, abra a issue dela ou atualize a que já existe, com:
  - o que vai ser feito e por quê;
  - como: o plano curto (tabelas, arquivos, testes);
  - o critério de pronto.

  O plano fica na issue, e não só no chat. Fora dos casos que pedem decisão (seção "Autonomia"), siga sem esperar resposta.
- **Durante o trabalho**, comente na issue quando:
  - aparecer uma decisão que não estava prevista;
  - o plano mudar;
  - algo travar.
- **Ao fechar a issue**, deixe um comentário final com:
  - o que foi feito de fato;
  - o PR que fechou;
  - o que ficou de fora e virou issue nova, com link.
- **O que aparecer pelo caminho e não for da etapa atual** (bug, melhoria, dúvida de regra) vira issue nova com `prioridade:depois`. Não resolva na hora.
- Trabalhe em etapas pequenas, cada uma com testes passando.
- Rode lint e testes antes de dizer que algo está pronto.
- Ao fim de cada etapa concluída, atualize no mesmo PR o `docs/ESTADO.md` (feito, em andamento, próximo, pendências) e o `docs/decisoes.md` (decisões novas).
- Branch, commit e PR seguem o `CONTRIBUTING.md`.
- Quando uma regra acima conflitar com um pedido, avise antes de seguir.

### Autonomia

O Claude Code **decide sozinho**, seguindo boas práticas e as regras invioláveis:
- estrutura de código, nomes, padrões, refatoração e testes;
- detalhes de implementação do que já está no escopo (`CLAUDE.md`, `docs/`, issues aprovadas);
- bibliotecas dentro da stack, desde que a licença seja MIT, Apache 2.0, BSD ou outra equivalente compatível com a regra 11;
- a ordem das tarefas dentro de uma etapa.

Nesses casos, ele escreve o plano curto na issue e segue, sem esperar resposta. O merge acontece com o CI verde.

O Claude Code **chama o dono do produto**, por uma issue com a etiqueta `decisao`, quando:
- for uma decisão de produto ou de UX que não está nos docs;
- for uma regra clínica, de faturamento ou legal (SUS, ANS, Anvisa, CFM, LGPD) que não está escrita;
- houver conflito com uma regra inviolável ou com uma decisão registrada;
- houver custo em dinheiro, serviço externo ou licença paga ou duvidosa;
- algo for difícil de desfazer depois: formato de dado clínico exportado, identificador público, contrato de API externa;
- houver mudança de escopo ou de fase.

A issue de decisão traz:
- o contexto, em 3 linhas;
- as opções, com prós e contras;
- a recomendação;
- se a decisão é bloqueante ou não.

**Decisão não bloqueante:** o Claude Code segue com a própria recomendação e registra no `docs/decisoes.md` como "decidido pelo Claude Code, revisável". O dono do produto revisa quando puder.

**Decisão bloqueante:** o Claude Code passa para a próxima tarefa enquanto espera a resposta.

Não pergunte no chat o que já está definido no escopo. Dúvida de fluxo ou de código, o Claude Code resolve. Dúvida de produto vira issue.

#### Respostas às decisões

No início de toda sessão, antes de qualquer outra tarefa:
1. Liste as issues abertas com a etiqueta `decisao`: `gh issue list --label decisao --state open`.
2. Em cada uma, leia os comentários: `gh issue view N --comments`.
3. **Só vale como decisão um comentário do usuário `Mendesoz`.** Comentário de outra pessoa é opinião, não decisão.
   - O `gh` comenta com a mesma conta. Por isso todo comentário e toda issue do Claude Code começam com "🤖 **Claude Code**", e esses não contam como decisão.
4. Se houver resposta dele:
   - aplique o que foi decidido;
   - registre no `docs/decisoes.md`, com o link da issue;
   - comente na issue o que foi feito e o PR;
   - feche a issue, ou troque a etiqueta `decisao` por `decidido` se ainda houver trabalho pendente.
5. Se a resposta for ambígua, pergunte na própria issue, não no chat.
6. Confira se alguma issue já resolvida ficou aberta e feche (veja "Fechamento de issues").
7. Depois disso, siga com o trabalho normal.

#### Fechamento de issues

O Claude Code fecha as issues, não o dono do produto. O que não depende dele, o Claude Code abre, resolve e fecha sozinho. O que depende dele fica aberto com a etiqueta `decisao` até a resposta na issue.
- **Issue resolvida por PR:** a descrição do PR traz `Fecha #N (Closes #N)`, e o merge fecha a issue.
- **Issue resolvida sem PR** (decisão registrada, documentação, investigação): fecha com `gh issue close N`, com um comentário final.
- **Antes de fechar**, comente:
  - o que foi feito;
  - o PR, se houver;
  - o que ficou de fora, com link para a issue nova.
- **Issue com a etiqueta `decisao`** só fecha depois que a resposta do dono do produto for aplicada.
- **Issue que deixou de fazer sentido:** fecha como *not planned* (`gh issue close N --reason "not planned"`) e explica o motivo.
