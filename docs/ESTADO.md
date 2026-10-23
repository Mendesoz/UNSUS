# Estado do projeto

Fotografia do projeto hoje. **Atualizado em 2026-10-23**, depois do PR #87.

**Este arquivo é rotina do repositório.** Ao fim de cada etapa concluída, quem fez a etapa atualiza este arquivo no mesmo PR, junto com o `docs/decisoes.md`. O porquê de cada escolha fica em [`docs/decisoes.md`](decisoes.md). Aqui fica só o que existe, o que falta e em que ordem.

Os termos do domínio (lotação, passagem, competência...) estão no glossário do [`docs/ONBOARDING.md`](ONBOARDING.md#glossário-do-domínio).

## Fase atual

**Fase 1 — Clínica (MVP).** A Fase 0 (fundação e portabilidade) terminou em 2026-10-22.

| Fase | Critério de pronto | Situação |
| --- | --- | --- |
| 0 — Fundação e portabilidade | Testes de isolamento passando e um prontuário completo exportado em FHIR válido | **Pronta.** Finalizar e cancelar (D8, D11) estão no PR #21. A exportação de um prontuário completo passa no validador oficial do HL7 com zero erros, e isso é conferido a cada PR pelo `apps/api/test/exportacao.test.ts` |
| 1 — Clínica (MVP) | Clínicas pagando e uma migração real sem perda de histórico | **Começando.** O plano da fase ainda não foi aprovado |
| 2 — Atenção Básica | UBS piloto e lotes LEDI aceitos no SISAB | Não começou |
| 3 — Hospitalar | — | Não começou |

Na Fase 1, "pronto" significa duas coisas:
- clínicas privadas usando o sistema e pagando por ele;
- os dados de um cliente vindos de outro sistema importados sem perder nenhum histórico (regra 6 do `CLAUDE.md`).

## O que já está feito

### Banco (`db/`)

- **Migrações:** seis, de `0001` a `0006`.
- **Tabelas:**
  - `tenant` e `usuario`;
  - `estabelecimento`, `equipe`, `profissional` e `lotacao`;
  - `paciente` e `paciente_cns`;
  - `atendimento`, `registro_clinico` e `registro_codigo`;
  - `assinatura`;
  - `terminologia`;
  - `log_acesso`;
  - `envio_lote` (o outbox);
  - `regra` (global, com vigência), `regra_config_tenant`, `avaliacao_regra` e `avaliacao_regra_item` (motor de regras).
- **Isolamento:** toda tabela de negócio tem `tenant_id` e RLS forçada, e a aplicação conecta com um papel sem `BYPASSRLS`.
- **Imutabilidade:**
  - o `registro_clinico` não aceita `UPDATE` nem `DELETE`, e um registro só tem uma correção;
  - o `log_acesso` é append-only.
- **Testes:** onze arquivos em `db/tests/`, cobrindo estrutura, isolamento, imutabilidade, chaves estrangeiras amarradas ao tenant, CNS, cancelamento e motor de regras.

### API (`apps/api/`), por módulo

| Módulo | O que já faz |
| --- | --- |
| `nucleo` | Tenant por requisição (`X-Tenant-Id`) e "quem sou eu" (`GET /eu`). Cadastros de estabelecimento, profissional e lotação (com o CBO vigente) |
| `cidadao` | Paciente com CPF como identificador principal e vários CNS, um deles o principal (D5). Busca por CPF ou por qualquer CNS. Importação idempotente com procedência |
| `clinico` | Atendimento: iniciar, finalizar e cancelar o iniciado por engano (D8, D11). Registro tardio limitado a 7 dias. Registro clínico imutável com SHA-256, correção por `substitui_id` e códigos em `registro_codigo` pela data do atendimento |
| `terminologia` | Consulta de CID-10, CIAP-2, CBO e SIGTAP pela data do fato, com vigência |
| `auditoria` | Toda leitura e escrita de paciente grava no `log_acesso`, na mesma transação. As negações vão para um log de segurança em JSON |
| `portabilidade` | Exportação do prontuário inteiro em FHIR R4 (`GET /pacientes/:id/fhir`), validada pelo validador oficial |
| `regras` | Motor de regras com vigência e severidade (#47): avalia um contexto pela data do fato, grava cada avaliação e devolve travas, avisos e pendências. O gestor liga ou desliga só as regras de nível `padrao` e `opcional` (`GET /regras`, `POST /regras/:codigo/configuracao`). Ainda sem regras reais: elas entram com a pré-crítica (#48) |

Em todas as rotas:
- o login é pelo Keycloak, com senha e OTP obrigatórios;
- a permissão é por perfil (`@Perfis`).

### Pacotes (`packages/`)

| Pacote | Conteúdo |
| --- | --- |
| `dominio` | CPF, CNS e JSON canônico |
| `db` | Acesso ao banco com `comTenant()` e tipos do Drizzle lidos por introspecção |
| `regras` | Avaliador puro das condições declarativas e a carga de `data/regras/*.json` (`make regras`). Uma versão carregada não muda |
| `terminologias` | Carregadores dos arquivos oficiais, com vigência. Até agora, testados só com amostras sintéticas |

### Infraestrutura

- **Docker Compose:** Postgres, Keycloak, Redis e o validador FHIR.
- **Keycloak:** realm `pep` como código.
- **CI:** banco, migrações antigas, varredura de segredos, código (lint, tipos e testes) e guia de onboarding em dia.
- **Dependabot** semanal.
- **Hooks:** do git e do Claude Code.

### Documentação

- `docs/ONBOARDING.md`: guia para quem chega, conferido pelo CI.
- `docs/decisoes.md`: decisões D1 a D31.
- `docs/documentos-clinicos.md`: desenho dos documentos clínicos.
- `docs/principios-produto.md`: princípios de UI e UX para toda tela clínica.
- `docs/arquitetura.md`, `docs/producao-indicadores.md` e `docs/regras-backoffice.md`.

## Em andamento

| Branch | O que é |
| --- | --- |
| `fase1/motor-regras` | Motor de regras com vigência e severidade ([#47](https://github.com/Mendesoz/UNSUS/issues/47)) |

## O que vem em seguida

O roteiro da Fase 1 está nas issues ([`fase-1`](https://github.com/Mendesoz/UNSUS/issues?q=is%3Aopen+label%3Afase-1)), com o plano e o critério de pronto em cada uma. A ordem:

1. **Base:** web mínima e permissões ([#46](https://github.com/Mendesoz/UNSUS/issues/46)).
2. ~~Motor de regras ([#47](https://github.com/Mendesoz/UNSUS/issues/47))~~ (feito) e a pré-crítica ao finalizar ([#48](https://github.com/Mendesoz/UNSUS/issues/48)).
3. **Agenda, chegada e fila:** [#49](https://github.com/Mendesoz/UNSUS/issues/49) e [#50](https://github.com/Mendesoz/UNSUS/issues/50).
4. **Atendimento:**
   - medições ([#51](https://github.com/Mendesoz/UNSUS/issues/51)), triagem ([#55](https://github.com/Mendesoz/UNSUS/issues/55)), problemas ([#56](https://github.com/Mendesoz/UNSUS/issues/56)), alergias e medicamentos ([#57](https://github.com/Mendesoz/UNSUS/issues/57));
   - cadastro ([#58](https://github.com/Mendesoz/UNSUS/issues/58)) e a tela do profissional ([#59](https://github.com/Mendesoz/UNSUS/issues/59)).
5. **Documentos clínicos**, prioridade de produto:
   - PDF ([#61](https://github.com/Mendesoz/UNSUS/issues/61)), modelo ([#62](https://github.com/Mendesoz/UNSUS/issues/62)) e catálogo ([#63](https://github.com/Mendesoz/UNSUS/issues/63));
   - receita ([#64](https://github.com/Mendesoz/UNSUS/issues/64)), exames ([#65](https://github.com/Mendesoz/UNSUS/issues/65)), encaminhamento ([#66](https://github.com/Mendesoz/UNSUS/issues/66)) e imprimir tudo ([#67](https://github.com/Mendesoz/UNSUS/issues/67));
   - assinatura ([#68](https://github.com/Mendesoz/UNSUS/issues/68)) e validação ([#69](https://github.com/Mendesoz/UNSUS/issues/69)).
6. **Financeiro e TISS:** [#74](https://github.com/Mendesoz/UNSUS/issues/74) e [#52](https://github.com/Mendesoz/UNSUS/issues/52).
7. **Importação:**
   - o mapeamento ([#75](https://github.com/Mendesoz/UNSUS/issues/75)) vem cedo, antes das tabelas clínicas;
   - o importador ([#76](https://github.com/Mendesoz/UNSUS/issues/76)) fica no fim.

## Pendências abertas

### Esperando material do dono do produto

| Item | Para quê |
| --- | --- |
| Arquivos oficiais de CBO, CID-10 e SIGTAP em `data/terminologias/`, com a origem e a data registradas na D20 | Conferir a primeira carga real contra os carregadores |
| Confirmação da licença da CIAP-2 | Só depois disso a CIAP-2 é carregada (D20) |
| Layout LEDI vigente e a tabela SIGTAP da escuta inicial | Fechar a triagem (D9) e os valores do tipo de atendimento (D18) |

### Combinadas, com momento marcado

| Item | Quando |
| --- | --- |
| Mudanças no `envio_lote` (competência, status `bloqueado`, ligação com o atendimento) (D15) | Junto com o primeiro destino externo (RNDS) |
| Perfis RNDS e BR Core na exportação FHIR; conferir os OIDs e os CodeSystem provisórios | Junto com a integração com a RNDS |
| Terminologia local no lugar do tx.fhir.org (regra 10) | Antes de qualquer dado real |
| Rota da quebra de vidro (a auditoria já exige motivo, mas ainda não há rota) | Com as permissões granulares |

### Decisões

As decisões em aberto são as issues com a etiqueta [`decisao`](https://github.com/Mendesoz/UNSUS/issues?q=is%3Aopen+label%3Adecisao). Cada uma traz as opções, a recomendação e se é bloqueante. As não bloqueantes já seguem a recomendação, registradas no `docs/decisoes.md` como "decidido pelo Claude Code, revisável" (D26 a D30).

**As bloqueantes hoje:**
- sigilo ([#30](https://github.com/Mendesoz/UNSUS/issues/30));
- base de medicamentos ([#31](https://github.com/Mendesoz/UNSUS/issues/31));
- provedores de certificado ([#34](https://github.com/Mendesoz/UNSUS/issues/34));
- acesso público ao documento ([#35](https://github.com/Mendesoz/UNSUS/issues/35));
- sistema de origem do importador ([#40](https://github.com/Mendesoz/UNSUS/issues/40));
- e, antes do primeiro cliente, armazenamento ([#36](https://github.com/Mendesoz/UNSUS/issues/36)) e produção ([#37](https://github.com/Mendesoz/UNSUS/issues/37)).
