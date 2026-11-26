# Como contribuir

Regras de convivência no repositório. Elas valem para pessoas e para o Claude Code. Para montar o ambiente, veja o [`docs/ONBOARDING.md`](docs/ONBOARDING.md). As regras invioláveis do sistema estão no [`CLAUDE.md`](CLAUDE.md).

## Antes de tudo: origem do código (regra 11)

**Não use código, documentação nem dados de outros fornecedores ou de empregadores, atuais ou antigos.**
- Todo código é escrito do zero ou vem de bibliotecas abertas com licença compatível.
- Terminologias e layouts só vêm de fonte pública oficial (DATASUS, MTE, documentação pública do e-SUS APS), com a origem e a data registradas na D20 do `docs/decisoes.md`.
- Se você já trabalhou em outro prontuário, não traga trechos, schemas, telas nem nomes internos de lá.
- Na dúvida sobre a origem de algo, pergunte antes de commitar.

## Tudo entra por PR, nunca direto na `main`

- Toda mudança entra na `main` por pull request, inclusive uma correção de uma linha e uma mudança só de documentação.
- O GitHub gratuito não protege branches em repositório privado. Por isso, a barreira fica em três lugares:
  - o hook `.githooks/pre-push` recusa push para a `main`. O `make setup` liga esse hook;
  - o `.claude/settings.json` proíbe o Claude Code de fazer push para a `main`;
  - o combinado: ninguém desliga o hook nem usa `--no-verify`.

## Branches

- Cada etapa tem sua branch, e uma branch serve a uma etapa só.
- O nome é `<tipo>/<assunto-curto>`, em português, com letras minúsculas, sem acento e com hífens.

| Tipo | Quando usar | Exemplo |
| --- | --- | --- |
| `fase1/`, `fase2/`... | Uma etapa de funcionalidade da fase | `fase1/passagem-fila` |
| `correcao/` | Correção de bug fora de uma etapa | `correcao/busca-cns-desativado` |
| `docs/` | Só documentação | `docs/estado-contributing` |
| `ci/` | CI, hooks, Makefile e scripts | `ci/cache-pnpm` |
| `dependabot/` | Criada pelo Dependabot. Não crie à mão | — |

## Commits

- **Formato:** `<escopo>: <o que muda>`, em português, no presente e sem ponto final.
- **Escopo:**
  - o módulo ou a área afetada: `db`, `api`, `nucleo`, `cidadao`, `clinico`, `terminologias`, `portabilidade`, `keycloak`, `web`, `docs` ou `ci`;
  - nas atualizações de dependência: `build(deps)`.
- **Título:** diz o efeito, não o arquivo. Prefira "clinico: finalizar e cancelar atendimento" a "altera atendimento.service.ts".
- **Corpo** (opcional): uma lista curta com o que entrou e por quê. Cite a decisão (D8, D17...) quando houver.
- **Commit gerado com o Claude Code:** termina com a linha `Co-Authored-By` que ele acrescenta.
- **Barrado pelo hook de pre-commit:**
  - `.env`;
  - segredo;
  - alteração de migração já commitada.

  Não use `--no-verify` para pular o hook: corrija a causa.

## Issues

As issues são o acompanhamento do projeto: o que existe para fazer, o que está sendo feito e por quê.

- **Pendência nova vira issue.** Ela usa um dos modelos (tarefa, bug ou decisão) e recebe uma etiqueta de prioridade:
  - `prioridade:agora`: trava a fase atual;
  - `prioridade:proxima`: é da fase atual, mas não trava;
  - `prioridade:depois`: pode esperar ou é de fase futura.
- **Outras etiquetas:**
  - tipo: `funcionalidade`, `bug`, `decisao`, `doc` ou `infra`;
  - fase: `fase-1`, `fase-2` ou `fase-3`;
  - módulo: `modulo:<nome>`;
  - colaboração: `bom-para-comecar`, `precisa-especialista` ou `bloqueado`.
- **`decisao`:** traz o contexto em 3 linhas, as opções com prós e contras, a recomendação e se é bloqueante.
  - Uma decisão bloqueante não é implementada sem a resposta do Eric **nela**.
  - Uma decisão não bloqueante segue a recomendação e fica registrada no `docs/decisoes.md` como revisável.
- **Antes de começar:** a issue da etapa traz o que vai ser feito e por quê, o plano curto (tabelas, arquivos, testes) e o critério de pronto. A aprovação do plano é um comentário na issue.
- **Durante o trabalho:** comente na issue quando surgir uma decisão imprevista, quando o plano mudar e quando algo travar.
- **Ao fechar:** um comentário final com o que foi feito de fato, o PR e as issues novas que saíram dela, com link.
- **O que aparecer fora da etapa** (bug, melhoria, dúvida de regra) vira issue nova com `prioridade:depois`, e não é resolvido no mesmo PR.
- **Numa issue, nunca cole** dado real de paciente, print de sistema em produção nem segredo.

## Fluxo de PR

1. **Antes de abrir o PR:**
   - rode `make check`, que precisa terminar verde;
   - se a etapa estiver concluída, atualize o `docs/ESTADO.md`;
   - se surgiu decisão nova, registre no `docs/decisoes.md`;
   - se mudou comando, pasta, serviço ou módulo, atualize o `docs/ONBOARDING.md`.
2. **A descrição do PR** diz o que entra, como foi testado e quais decisões cobre. Ela cita a issue que resolve, com `Fecha #N (Closes #N)`: o GitHub só fecha a issue no merge com a palavra em inglês.
3. **O CI precisa passar nos cinco jobs:**
   - Banco (migrações e testes);
   - Migrações antigas não mudam;
   - Varredura de segredos;
   - Código (lint, tipos e testes);
   - Guia de onboarding em dia.
4. **Revisão:**
   - Todo PR de um desenvolvedor é revisado pelo Eric, dono do produto, antes do merge.
   - Como a `main` não tem proteção no GitHub, a revisão também vale por combinado: ninguém faz merge do próprio PR sem aprovação.
5. **Merge:** sempre por squash, com a branch apagada depois.
6. **PR do Dependabot:**
   - É mergeado se o CI passar, sem precisar de revisão.
   - Major version ou CI quebrado: avise o Eric antes.

## O que exige decisão do Eric antes de implementar

Para quem desenvolve: nestes casos, apresente um plano curto (issue ou rascunho de PR) e espere a aprovação **antes** de escrever código. O Claude Code segue a seção "Autonomia" do `CLAUDE.md`, que é mais ampla em código e implementação e igual nos casos de produto, regra, custo e escopo.


- **Modelagem de dado clínico ou de cadastro:** tabela, campo, status ou regra que o paciente, o atendimento, o registro clínico ou a produção usam. Esse dado decide o que vira verba do SUS (regra 12 do `CLAUDE.md`).
- **Mudança de schema:**
  - toda migração nova;
  - toda tabela nova, que passa pelo `/nova-tabela` com teste de isolamento.

  Migração commitada nunca é editada: a correção é uma migração nova.
- **Dependência nova** (`pnpm add`), inclusive de desenvolvimento. O pnpm só aceita versões publicadas há pelo menos 14 dias.
- **Funcionalidade de fase posterior** à atual.
- **Integração com sistema externo**, como RNDS, CADSUS, SISAB ou convênios.
- **Conflito com uma regra do `CLAUDE.md`:** avise antes de seguir.

A decisão tomada entra no `docs/decisoes.md` no mesmo PR, com data e motivo.

## Dados e segredos

- **Dado de paciente:** só sintético. Dado real nunca entra em seed, teste, fixture, log, print de tela nem descrição de PR.
- **Segredos:** ficam no `.env`, que está fora do git. O `.env.example` tem só placeholders.
