# Estado do projeto

Fotografia do projeto hoje. **Atualizado em 2026-10-22**, depois do PR #22.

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

- **Migrações:** cinco, de `0001` a `0005`.
- **Tabelas:**
  - `tenant` e `usuario`;
  - `estabelecimento`, `equipe`, `profissional` e `lotacao`;
  - `paciente` e `paciente_cns`;
  - `atendimento`, `registro_clinico` e `registro_codigo`;
  - `assinatura`;
  - `terminologia`;
  - `log_acesso`;
  - `envio_lote` (o outbox).
- **Isolamento:** toda tabela de negócio tem `tenant_id` e RLS forçada, e a aplicação conecta com um papel sem `BYPASSRLS`.
- **Imutabilidade:**
  - o `registro_clinico` não aceita `UPDATE` nem `DELETE`, e um registro só tem uma correção;
  - o `log_acesso` é append-only.
- **Testes:** nove arquivos em `db/tests/`, cobrindo estrutura, isolamento, imutabilidade, chaves estrangeiras amarradas ao tenant, CNS e cancelamento.

### API (`apps/api/`), por módulo

| Módulo | O que já faz |
| --- | --- |
| `nucleo` | Tenant por requisição (`X-Tenant-Id`) e "quem sou eu" (`GET /eu`). Cadastros de estabelecimento, profissional e lotação (com o CBO vigente) |
| `cidadao` | Paciente com CPF como identificador principal e vários CNS, um deles o principal (D5). Busca por CPF ou por qualquer CNS. Importação idempotente com procedência |
| `clinico` | Atendimento: iniciar, finalizar e cancelar o iniciado por engano (D8, D11). Registro tardio limitado a 7 dias. Registro clínico imutável com SHA-256, correção por `substitui_id` e códigos em `registro_codigo` pela data do atendimento |
| `terminologia` | Consulta de CID-10, CIAP-2, CBO e SIGTAP pela data do fato, com vigência |
| `auditoria` | Toda leitura e escrita de paciente grava no `log_acesso`, na mesma transação. As negações vão para um log de segurança em JSON |
| `portabilidade` | Exportação do prontuário inteiro em FHIR R4 (`GET /pacientes/:id/fhir`), validada pelo validador oficial |

Em todas as rotas:
- o login é pelo Keycloak, com senha e OTP obrigatórios;
- a permissão é por perfil (`@Perfis`).

### Pacotes (`packages/`)

| Pacote | Conteúdo |
| --- | --- |
| `dominio` | CPF, CNS e JSON canônico |
| `db` | Acesso ao banco com `comTenant()` e tipos do Drizzle lidos por introspecção |
| `terminologias` | Carregadores dos arquivos oficiais, com vigência. Até agora, testados só com amostras sintéticas |

### Infraestrutura

- **Docker Compose:** Postgres, Keycloak, Redis e o validador FHIR.
- **Keycloak:** realm `pep` como código.
- **CI:** banco, migrações antigas, varredura de segredos, código (lint, tipos e testes) e guia de onboarding em dia.
- **Dependabot** semanal.
- **Hooks:** do git e do Claude Code.

### Documentação

- `docs/ONBOARDING.md`: guia para quem chega, conferido pelo CI.
- `docs/decisoes.md`: decisões D1 a D24.
- `docs/principios-produto.md`: princípios de UI e UX para toda tela clínica.
- `docs/arquitetura.md`, `docs/producao-indicadores.md` e `docs/regras-backoffice.md`.

## Em andamento

| Branch | O que é |
| --- | --- |
| `ci/issues-e-acompanhamento` | Modelos de issue e regras de acompanhamento. O PR espera a criação das issues para citar `Fecha #N` |
| `docs/principios-produto` | Princípios de produto e as decisões D23 (banco misto) e D24 (índice central da rede) |

Nenhuma etapa de código está aberta.

## O que vem em seguida

**Ordem proposta, ainda não aprovada.** O plano da Fase 1 será apresentado e aprovado antes da primeira linha de código.

1. **Web mínima e permissões granulares (D16):** Next.js com login e "quem sou eu", e permissões nomeadas por perfil, com extras por usuário (D6).
2. **Passagem e fila (D2):** chegada, fila e porta de entrada. O atendimento ganha o tipo de atendimento com os valores do LEDI. A porta de entrada preenche o valor padrão, e o profissional pode corrigir (D18).
3. **Triagem / escuta inicial (D3, D9, D12):** tabela própria, ligada ao registro clínico.
4. **O que precisa existir antes do primeiro cliente real (D14):**
   - medições estruturadas (peso, altura, PA...) em tabela própria;
   - a tabela `paciente_revisao`, com os eventos de revisão do cadastro (D17).
5. **Problemas ativos (D19):** a tabela `problema`, com início, fim e registro de origem.
6. **Restante do escopo da Fase 1:**
   - agenda;
   - receita e atestado com assinatura ICP-Brasil;
   - financeiro;
   - TISS;
   - importadores de outros sistemas.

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

### Decisões ainda não tomadas

| Pergunta | Quando precisa estar decidida |
| --- | --- |
| Aprovação do plano e da ordem da Fase 1 (lista acima) | Antes da primeira etapa da Fase 1 |
| Armazenamento compatível com S3 para anexos | Fase 1, quando houver anexos |
| Fornecedor e forma da assinatura ICP-Brasil para receita e atestado | Antes da etapa de receita e atestado |
| Onde o sistema roda em produção (nuvem e região) | Antes do primeiro cliente real |
| Nome comercial e domínio próprio (UNSUS é codinome; o domínio não será comprado agora, e a troca é uma linha em `canonicos.ts`) | Sem prazo |
| Forma de guardar a restrição de sigilo do registro (D21) | Quando o sigilo for implementado |
| Rede UNSUS municipal: compartilhamento entre instituições ([#25](https://github.com/Mendesoz/UNSUS/issues/25), D23, D24) | Fase 2. Na Fase 1, a modelagem clínica não pode dificultar o resumo em FHIR |

Em [`docs/decisoes.md`](decisoes.md#em-aberto), a seção "Em aberto" está vazia: nenhuma pergunta de modelo está pendente.
