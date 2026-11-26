# Decisões

Registro das decisões de produto e de modelo. Toda decisão nova entra aqui, com data, o que foi decidido, por quê e o que muda no sistema. Uma decisão revista não é apagada: a nova entrada diz qual ela substitui.

Para o contexto de cada uma, veja `docs/arquitetura.md` (fluxo do paciente, módulos, modelo de dados) e `docs/regras-backoffice.md` (regras externas).

## Decisões de produto

### D1 — O atendimento só conta a partir do Iniciar

**Data:** 2026-10-21

**Decisão:** o atendimento nasce quando o profissional clica em Iniciar. Agendamento, chegada e passagem pela fila não são produção.

**Por quê:** falta e desistência nunca podem virar faturamento nem envio ao SISAB.

**O que muda:**
- `POST /atendimentos` é o Iniciar.
- Falta e desistência ficam na passagem do paciente pela unidade (Fase 1), não no atendimento.
- O atendimento lançado por registro tardio ou importado não tem passagem. Por isso, o vínculo com a passagem é opcional.

### D2 — Fluxo do paciente: Chegada → Fila → Triagem → Atendimento

**Data:** 2026-10-21

**Decisão:** toda entrada na unidade segue o mesmo caminho: chegada, fila, triagem, atendimento e desfecho. Entre os serviços, só mudam a porta de entrada e a ordem da fila:
- **Especialidades:** a fila segue a hora agendada.
- **APS:**
  - os agendados seguem a hora marcada;
  - a demanda espontânea segue a ordem de chegada e a prioridade do acolhimento.
- **PS:** a fila segue a classificação de risco.
- **Internação:** segue o leito e a prescrição.

**Por quê:** um caminho só serve à clínica, à UBS e ao hospital.

**O que muda:** o modelo ganha a passagem (da chegada ao desfecho), os itens de fila por etapa (destino, ordem e risco) e a triagem.
- **Fase 1:** só o recorte da clínica (porta agendada, triagem opcional e fila por hora).
- **Fases 2 e 3:** o restante.

### D3 — Triagem obrigatória por padrão, configurável

**Data:** 2026-10-21

**Decisão:** a triagem é obrigatória por padrão. O município ou a unidade pode desligá-la por setor ou por tipo de atendimento.

O que varia por estado, município ou unidade fica em configuração por setor, com vigência, e não no código:
- o nome das etapas (acolhimento, escuta inicial ou triagem);
- o protocolo de classificação de risco (o do Ministério, um estadual, um da instituição ou o Manchester, este só com licença da instituição);
- a regulação (SISREG ou o sistema do estado).

**Por quê:** cada local tem nomenclatura e protocolos próprios, e eles mudam com o tempo.

**O que muda:** surgem tabelas de configuração por setor, com vigência, a partir da Fase 1. Hoje o sistema não tem a entidade "setor".

### D4 — Obrigatoriedade de campos em três níveis

**Data:** 2026-10-21

**Decisão:**

| Nível | Pode mudar? | Exemplos |
| --- | --- | --- |
| Exigido por lei ou regra externa | Não, travado | Identificação do paciente, do profissional e do CBO, data e assinatura; CNS ou CPF quando fatura SUS; CID quando o SIGTAP exige |
| Obrigatório por padrão | O gestor pode desligar | Sinais vitais e queixa principal na triagem |
| Opcional | O gestor pode tornar obrigatório | Telefone de contato, e-mail, peso fora da triagem |

A lista do que é travado também é dado com vigência, porque as regras externas mudam.

**Por quê:** o gestor ajusta o sistema ao seu serviço sem conseguir desligar o que a lei exige.

**O que muda:** surge uma tabela de configuração por campo e uma de regras travadas, as duas com vigência (Fase 1).

**Complemento (2026-10-22):** o nível "exigido por lei ou regra externa" se divide em dois (D26): a lei trava; a regra de destino avisa ao finalizar, e o gestor não a desliga.

### D5 — CPF como identificador principal do paciente

**Data:** 2026-10-21

**Decisão:**
- O CPF é o identificador principal do paciente, conforme a orientação do CADSUS de 2025.
- O CNS sai de `paciente` e vai para a tabela `paciente_cns`:
  - um paciente pode ter vários CNS, e um deles fica marcado como principal;
  - um CNS pertence a um único paciente no tenant.
- A busca aceita o CPF ou qualquer CNS do paciente.

**Por quê:** é o que o CADSUS orienta e evita perder os CNS duplicados que o paciente acumulou.

**O que muda:** implementado na migração `0004_paciente_cns.sql`.
- **Cópia e remoção:** os CNS que já existiam foram copiados como principais, e a coluna `paciente.cns` saiu.
- **Unicidade:** um CNS ativo pertence a um único paciente no tenant, e cada paciente tem no máximo um principal.
- **Sem apagar:** a aplicação não apaga um CNS nem troca o número dele. O CNS errado é desativado, com motivo, e o número fica livre para o paciente certo.
- **API:**
  - o cadastro e a importação recebem `cns` como lista, e o primeiro número é o principal;
  - `POST /pacientes/:id/cns` acrescenta um CNS;
  - `PUT /pacientes/:id/cns/:numero/principal` troca o principal;
  - `POST /pacientes/:id/cns/:numero/desativacao` desativa um CNS;
  - a busca acha o paciente pelo CPF ou por qualquer CNS ativo.

Onde o CPF ou o CNS é exigido está na D7.

### D6 — Permissões granulares por perfil, com extras por usuário

**Data:** 2026-10-21

**Decisão:**
- O acesso é controlado por permissões granulares, e não só pelo perfil.
- Cada perfil (médico, enfermeiro, ACS, recepção, gestor) traz um conjunto padrão de permissões.
- Um usuário pode receber permissões extras, além das do seu perfil.

**Por quê:** o perfil sozinho não cobre casos reais, como um enfermeiro que também faz a recepção ou um gestor que atende.

**O que muda:** hoje a API libera cada rota por perfil fixo (`@Perfis`). Com a mudança:
- as rotas passam a exigir uma permissão;
- surgem tabelas de permissão por perfil e de extras por usuário.

**Complemento (2026-10-22):**
- As permissões extras por usuário só **acrescentam** ao perfil. Por ora, não existe negação de permissão.
- Se a negação for necessária no futuro, ela vai exigir uma regra de precedência explícita entre perfil, extra e negação, registrada como decisão própria.
- As permissões granulares entram no começo da Fase 1, junto com a web (D16).
- O sigilo de um registro (saúde mental, por exemplo) **não** é negação de permissão. Ele é uma restrição no próprio registro (D21) e não depende da regra de precedência acima.

### D7 — A exigência de CPF ou CNS é regra por destino, com vigência

**Data:** 2026-10-21. Resolve a pendência A2.

**Decisão:**
- A exigência de CPF ou CNS é uma regra com vigência, definida por destino (LEDI, BPA-I, APAC, AIH, RNDS).
- As regras são carregadas como dado, e não escritas no código.
- O sistema guarda sempre o CPF e todos os CNS do paciente, seja qual for a regra vigente.

**Por quê:** o Ministério da Saúde está migrando do CNS para o CPF, e cada sistema muda em um ritmo. Uma regra no código ficaria desatualizada a cada mudança.

**O que muda:**
- **Cadastro:** não exige documento. Ele aceita, por exemplo, um recém-nascido, um estrangeiro ou um paciente importado. Também não depende do destino.
- **Envio:** a regra é conferida quando o atendimento é preparado para um destino. Um envio que não cumpre a regra fica pendente, com o motivo, na tela de pendências do outbox.
- **Fase 0:** o `paciente_cns` não traz nenhuma exigência de documento. A tabela de regras por destino entra com o primeiro destino, que é a RNDS (preparação na Fase 1) ou o LEDI (Fase 2).
- **Quando cada regra vale:** a data que define a regra vigente (a do atendimento ou a da competência do envio) ainda está em aberto (A5).

### D8 — Atendimento cancelado é atendimento iniciado por engano

**Data:** 2026-10-21. Resolve a pendência A3.

**Decisão:**
- O status `cancelado` quer dizer que o atendimento foi iniciado por engano.
- O cancelamento:
  - só é permitido quando o atendimento não tem nenhum `registro_clinico` vinculado;
  - exige motivo;
  - vai para o `log_acesso`;
  - não conta como produção.
- Um atendimento com registro clínico não pode ser cancelado. Ele é finalizado, e o conteúdo é corrigido por adendo.
- O cancelamento de consulta pertence ao agendamento (Fase 1), e não ao atendimento.

**Por quê:** um registro clínico nunca pode sumir por trás de um cancelamento (regra 2). O cancelamento só desfaz um clique no Iniciar, e nada clínico chegou a ser escrito.

**O que muda:**
- **Banco:** o atendimento ganha `cancelado_em` e `motivo_cancelamento`, numa nova migração. O banco também passa a impedir:
  - cancelar um atendimento que tenha registro;
  - gravar um registro num atendimento cancelado.

  Os dois bloqueios travam a linha do atendimento, para que um registro e um cancelamento simultâneos não passem juntos.
- **API:**
  - uma rota de cancelamento, que exige motivo e grava `cancelar` no `log_acesso`;
  - o registro tardio e a criação de registros recusam atendimento cancelado.
- **Produção:** o LEDI, o BPA, a AIH e a RNDS ignoram atendimentos cancelados.
- **Exportação FHIR:** o atendimento cancelado sai como `Encounter.status = entered-in-error`, porque nada é descartado da portabilidade.
- **Fase:** entra junto com a finalização do atendimento (D11).

### D9 — Triagem (escuta inicial) tem tabela própria e não é atendimento

**Data:** 2026-10-21. Resolve a pendência A1.

**Decisão:**
- A triagem, ou escuta inicial, tem tabela própria e não é um atendimento.
- No SUS, ela é um procedimento:
  - o código SIGTAP é 03.01.04.007-9;
  - no LEDI, vai na Ficha de Procedimentos com `statusEscutaInicialOrientacao = true`, e nunca na lista de procedimentos.
- O conteúdo da triagem é registro clínico imutável e aparece no prontuário.
- A triagem gera produção como procedimento (a escuta inicial e as aferições).
- A triagem pode mudar o destino do paciente na fila.

**Por quê:** é assim que o SUS trata a escuta inicial. Ela não é consulta, é procedimento, e entra numa ficha diferente da do atendimento.

**O que muda:**
- Surge a tabela `triagem`, ligada à passagem, com lotação de quem fez, início e desfecho, além do destino na fila.
- O conteúdo da triagem (queixa, sinais vitais, classificação de risco) vai para o registro clínico imutável, com hash. Hoje o `registro_clinico` exige `atendimento_id`, então uma migração vai precisar ligar o registro à triagem. A ligação está na D12.
- A produção é gerada pela triagem, e não por um atendimento:
  - a escuta inicial sai pelo indicador do LEDI, e não como item de procedimento;
  - as aferições saem como procedimentos.
- O registro tardio, a auditoria e a exportação FHIR passam a valer também para a triagem.
- Entra na Fase 1 como opcional na clínica (D2) e completa na Fase 2.
- O código SIGTAP e o campo do LEDI serão conferidos na tabela e no layout vigentes quando forem implementados.

### D10 — A regra de documento por destino vale pela competência de realização

**Data:** 2026-10-21. Resolve a pendência A5.

**Decisão:** a regra de CPF ou CNS por destino (D7) vale pela competência de realização, ou seja, pela data do atendimento, e não pela data do envio.

**Por quê:** segue o mesmo critério das terminologias, que são conferidas pela data do fato. Um atendimento lançado por registro tardio ou reenviado depois de uma falha segue a regra do dia em que aconteceu.

**O que muda:**
- A tabela de regras por destino tem vigência por data.
- A conferência usa a data de realização do atendimento ou da triagem.
- Isso precisa ser conferido em cada manual (LEDI, SIA, SIH, RNDS) quando o destino for implementado. Se algum manual disser outra coisa, ganha uma decisão própria.

### D11 — O cancelamento entra junto com a finalização do atendimento

**Data:** 2026-10-21. Resolve a pendência A6.

**Decisão:** o cancelamento de atendimento iniciado por engano (D8) é implementado junto com a finalização do atendimento.

**Por quê:** os dois mudam o status do atendimento e dependem da mesma trava, a que impede um registro de entrar ao mesmo tempo.

**O que muda:** uma única etapa entrega `finalizar` e `cancelar`, com a migração de `cancelado_em` e `motivo_cancelamento`.

**Implementado em 2026-10-22, migração `0005_atendimento_cancelamento.sql`:**
- **Rotas** (perfis médico, enfermeiro e gestor):
  - `POST /atendimentos/:id/finalizacao`;
  - `POST /atendimentos/:id/cancelamento`.
- **Finalizar:**
  - vale para atendimento em andamento;
  - o fim pode ser informado (registro tardio), mas não antes do início nem no futuro;
  - não exige registro clínico; um atendimento finalizado sem registro é uma pendência do painel, na causa 2.
  - Um atendimento finalizado continua recebendo registro, porque a correção é feita por adendo.
- **Cancelar:**
  - vale em qualquer status menos `cancelado`, desde que o atendimento não tenha registro clínico. Isso inclui o finalizado sem registro, que pode ter sido lançado com `fim` direto;
  - grava `cancelar` no `log_acesso`, com o motivo;
  - cancelado não muda mais de status.
- **No banco:**
  - um CHECK amarra cada status aos campos que ele exige;
  - dois gatilhos garantem a D8;
  - registro e cancelamento simultâneos se esperam pela trava da linha do atendimento (`FOR SHARE` na inserção do registro). Isso é testado com duas conexões.

### D12 — O registro clínico se liga ao atendimento ou à triagem

**Data:** 2026-10-21. Resolve a pendência A7.

**Decisão:** o `registro_clinico` ganha um `triagem_id` opcional, e um CHECK garante que cada registro pertence a exatamente um dos dois, o atendimento ou a triagem. O gatilho de imutabilidade, o hash, os códigos, a correção por `substitui_id` e a auditoria continuam valendo do mesmo jeito.

**Por quê:** uma tabela só de registro clínico mantém um único lugar para a imutabilidade e a integridade, sem duplicar gatilho nem hash.

**O que muda:**
- A migração que cria a tabela `triagem` (Fase 1):
  - torna o `atendimento_id` opcional;
  - acrescenta o `triagem_id`, com chave estrangeira composta por tenant;
  - acrescenta o CHECK `num_nonnulls(atendimento_id, triagem_id) = 1`.
- A correção precisa ficar na mesma triagem ou no mesmo atendimento do registro original.

### D13 — Produção e indicadores orientam o modelo

**Data:** 2026-10-21

**Decisão:**
- `docs/producao-indicadores.md` é regra do projeto, e virou a regra 12 do CLAUDE.md.
- Todo dado clínico ou de cadastro é modelado para poder ser registrado, aceito e contado.
- As regras de indicador, de destino e de habilitação entram como dado com vigência.

**Por quê:** na saúde pública, a verba depende do que foi registrado, aceito e contado, e não do que foi feito:
- na APS, o cofinanciamento e os indicadores C1 a C7;
- na especializada, BPA, APAC e OCI;
- no hospital, AIH e as metas do contrato.

Um registro que não conta é verba perdida.

**O que muda:**
- Toda tabela ou rota clínica nova passa pela pergunta: "dá para detectar as seis causas de produção perdida?" As seis causas são:
  - não registrada;
  - inválida;
  - cadastro;
  - CNES;
  - não enviada;
  - oportunidade perdida.
- A pré-crítica e o painel (Fases 1 e 2) usam as mesmas regras.
- O que isso já mostra de lacuna no modelo atual está em A8 a A10 e na D14.

### D14 — O que o modelo precisa ter antes do primeiro cliente real

**Data:** 2026-10-22

**Decisão:**
- A Fase 0 não ganha nada novo no banco por causa do painel de produção. Ainda não há dado real para perder, e uma coluna ou um índice custa o mesmo agora ou depois.
- O critério para antecipar é outro: o que é capturado **no momento do fato**, e não dá para reconstruir depois, precisa existir antes do primeiro cliente real (começo da Fase 1, junto com a tela do atendimento):
  - **data de revisão do cadastro:** histórico de eventos de revisão, com quem revisou (D17);
  - **atendimento programado ou espontâneo:** registrado no Iniciar, para o C1 (A9);
  - **medições estruturadas:** peso, altura, PA e outras saem do JSON para uma tabela própria (tipo, valor, unidade, data do fato e registro de origem), como a regra 7 faz com os códigos. Uma medição que fica só no JSON não entra no indicador.
- O que vem de arquivo oficial ou pode ser recalculado depois espera a fase em que for usado:
  - vínculo e habilitação do CNES por competência;
  - atributos e relações do SIGTAP;
  - regras de indicador;
  - território, raça/cor e etnia.

**Por quê:** um dado de fato que não é capturado na hora não volta mais. Já um arquivo oficial pode ser carregado a qualquer momento.

**O que muda:** nada na Fase 0. Os três itens acima entram no plano do começo da Fase 1.

### D15 — Lacunas do outbox para conferir o envio

**Data:** 2026-10-22

**Decisão:** o `envio_lote` muda junto com o primeiro destino (RNDS, na preparação da Fase 1), e não antes. As mudanças previstas são:
- **destinos:** o CHECK passa a aceitar BPA-I, APAC e AIH quando cada um existir;
- **competência:** `competencia`, a competência de realização (D10);
- **pré-crítica:** um status próprio para o envio barrado por ela, como `bloqueado`, com o motivo (D7), separado de `pendente`, que é o que está na fila;
- **ligação com a origem:** chaves estrangeiras opcionais para o atendimento e a triagem, no lugar de interpretar o texto de `referencia`;
- **convênio:** um retorno de glosa (TISS);
- **LEDI:** o `atendimento.exportado_ledi_em` deixa de ser usado, e a fonte passa a ser o `envio_lote`.

**Por quê:** a causa 5 (não enviada ou rejeitada) só é detectável se cada envio disser para onde vai, de qual competência é, se foi barrado e por quê, e de qual atendimento veio.

**O que muda:** nada na Fase 0. As mudanças entram numa migração junto com o worker do primeiro destino.

### D16 — Permissões granulares entram no começo da Fase 1

**Data:** 2026-10-22. Resolve a pendência A4.

**Decisão:** as permissões granulares por perfil, com extras por usuário (D6), entram no começo da Fase 1, junto com a web.

**Por quê:** a web é a primeira consumidora que precisa esconder ou mostrar ações conforme a permissão. Na Fase 0, o `@Perfis` cobre a API.

**O que muda:** no começo da Fase 1, o `@Perfis` dá lugar a permissões nomeadas, com tabelas de permissão por perfil e de extras por usuário.

### D17 — Revisão do cadastro como histórico de eventos

**Data:** 2026-10-22. Resolve a pendência A8.

**Decisão:** a revisão do cadastro do paciente é modelada como uma **tabela de eventos de revisão**, append-only, e não como um campo único:
- cada evento guarda quando aconteceu, quem revisou (o usuário e a lotação) e a origem (recepção, ACS, CADSUS ou importação);
- a "última revisão" é calculada a partir desses eventos.

Se o custo da tabela for alto no momento de implementar, entra primeiro o campo `paciente.revisado_em`, com uma pendência explícita para virar log **antes de qualquer uso em produção**.

**Por quê:** o componente de vínculo conta o cadastro revisado nos últimos 24 meses. É preciso **provar o histórico** de atualização cadastral desses 24 meses, e não só a data da última revisão.

**O que muda:**
- Entra a tabela `paciente_revisao`, criada pelo `/nova-tabela`, com RLS, sem `UPDATE` nem `DELETE` para a aplicação e com o teste de isolamento.
- Entra uma rota para registrar a revisão, que também grava no `log_acesso`.
- **Quando:** antes do primeiro cliente real (D14).

### D18 — Programado ou espontâneo vem da porta de entrada

**Data:** 2026-10-22. Resolve a pendência A9.

**Decisão:** o C1 separa o atendimento programado do espontâneo pela porta de entrada da passagem (D2): agendado ou demanda espontânea. O atendimento sem passagem (registro tardio ou importado) recebe o campo direto.

**Por quê:** o dado nasce onde o paciente entrou, e não é digitado de novo no atendimento.

**O que muda:**
- A passagem guarda a porta de entrada (Fase 1).
- O atendimento ganha um campo próprio, preenchido pela passagem ou informado direto quando não há passagem.
- **Quando:** antes do primeiro cliente real (D14).

**Correção (2026-10-22):**
- O atendimento guarda o **tipo de atendimento** com os valores do LEDI, e não um campo só de programado ou espontâneo. O C1 é calculado a partir desse tipo.
- A porta de entrada da passagem só **preenche o valor padrão**, e o profissional pode corrigir no atendimento. Sem passagem (registro tardio ou importado), o valor é informado direto.
- Os valores são os do layout LEDI vigente, carregados como dado com vigência (regra 12). Eles serão conferidos no layout quando ele chegar (D20).

### D19 — Problemas ativos em tabela própria

**Data:** 2026-10-22. Resolve a pendência A10.

**Decisão:** os problemas do paciente (gestação, hipertensão, diabetes e outros) ficam na tabela `problema`, com o código (CID-10 ou CIAP-2), o início, o fim e o registro clínico de origem.

**Por quê:** o C3 a C5 contam o problema **ativo** no prontuário, e não o código digitado num atendimento.

**O que muda:**
- A tabela `problema` entra na Fase 1, com o atendimento clínico.
- Ativar, encerrar ou corrigir um problema sempre aponta para o registro clínico que justificou a mudança.

### D20 — Origem e data de cada arquivo de terminologia

**Data:** 2026-10-22

**Decisão:**
- Os arquivos de `data/terminologias/` vêm só de fonte pública oficial:
  - DATASUS, para CID-10 e SIGTAP;
  - MTE, para a CBO;
  - documentação pública do e-SUS APS, para o layout LEDI.
- Os arquivos são baixados à mão pelo dono do produto. Cada um tem a origem e a data registradas na tabela abaixo, no mesmo PR que conferir a carga.
- **A CIAP-2 só entra depois de confirmada a licença.** A classificação é da WONCA, e a tradução brasileira é da SBMFC. Até lá, o carregador existe, mas nenhum arquivo é carregado.

| Arquivo | Fonte oficial | Endereço | Versão ou competência | Baixado em |
| --- | --- | --- | --- | --- |
| CBO (`cbo2002-ocupacao.csv`) | MTE | — | — | aguardando |
| CID-10 (`CID-10-CATEGORIAS.CSV`, `CID-10-SUBCATEGORIAS.CSV`) | DATASUS | — | — | aguardando |
| SIGTAP (`TabelaUnificada_AAAAMM`) | DATASUS | — | — | aguardando |
| Layout LEDI | e-SUS APS (documentação pública) | — | — | aguardando |
| CIAP-2 | — | — | — | bloqueada até confirmar a licença |

**Por quê:**
- A regra 11 proíbe dados de outros fornecedores.
- Uma carga só é auditável se for possível dizer de onde veio cada código e de quando ele é.

**O que muda:** a primeira carga real preenche a tabela. Cada carga nova acrescenta uma linha, e as antigas ficam.

### D21 — Sigilo é restrição no registro, não negação de permissão

**Data:** 2026-10-22

**Decisão:**
- Um registro sigiloso (saúde mental, por exemplo) leva a restrição **no próprio registro**. A restrição diz quem pode lê-lo além do autor.
- Isso **não** é uma negação de permissão do usuário. As permissões continuam só acrescentando (D6), e o sigilo não exige a regra de precedência.

**Por quê:** o sigilo é uma propriedade do dado, e não de quem acessa. Tratar o sigilo como negação misturaria os dois conceitos e obrigaria a criar a precedência que a D6 deixou de fora.

**O que muda:**
- Quando o sigilo for implementado, a leitura confere duas coisas: a permissão do usuário **e** a restrição do registro.
- O registro clínico é imutável. A forma de guardar a restrição foi decidida na D35: tabela à parte, com histórico.
- O acesso negado pela restrição vai para o log de segurança.

### D22 — Skill frontend-design no repositório, com origem registrada

**Data:** 2026-10-22

**Decisão:**
- A skill `frontend-design` do Claude Code fica em `.claude/skills/frontend-design/`, junto com o `LICENSE.txt` original, que é Apache 2.0.
- **Origem:** o repositório público [anthropics/skills](https://github.com/anthropics/skills), em `skills/frontend-design/`, branch `main`.
- **Download:** feito em 2026-10-22, sem nenhuma alteração.
- Quando a skill for atualizada, um download novo substitui os dois arquivos, e a data desta decisão é atualizada.

**Por quê:**
- A Apache 2.0 é compatível com a regra 11: é aberta, permite o uso e exige manter a licença junto.
- A web começa na Fase 1 (D16), e a skill orienta as decisões visuais do Claude Code.

**O que muda:**
- Nada no produto.
- A skill é orientação geral de design. Numa tela clínica, clareza, acessibilidade e densidade de informação ganham da originalidade visual.

### D23 — Banco misto: município com banco próprio, clínica no compartilhado

**Data:** 2026-10-22

**Decisão:**
- Cada município tem **banco próprio**.
- As clínicas pequenas ficam no **banco compartilhado**.
- O código é o mesmo nos dois casos, assim como as migrações de `db/migrations/`.
- Ligada à Rede UNSUS municipal (#25 e D24).
- **A RLS continua valendo também no banco próprio.** Todas as tabelas mantêm `tenant_id`, as políticas e o papel da aplicação sem `BYPASSRLS` (regra 1).

**Por quê:**
- O município costuma exigir os dados separados, por contrato ou por licitação, e um banco próprio facilita a portabilidade dele.
- A clínica pequena não justifica o custo de um banco só para ela.
- Manter a RLS no banco próprio evita dois códigos e duas formas de testar. Ela também segue como defesa caso um banco venha a receber mais de um tenant.

**O que muda:**
- Nada agora.
- Quando o primeiro município chegar (Fase 2), entram:
  - a escolha da conexão pelo tenant;
  - a aplicação das migrações em todos os bancos.

### D24 — O índice central da rede é exceção à regra 1

**Data:** 2026-10-22

**Decisão:**
- O índice central da rede UNSUS é a **única exceção** à regra 1 (isolamento por tenant). Ele enxerga mais de um tenant.
- Ele é um **serviço separado**, com banco próprio, fora do banco do PEP e fora dos módulos da API.
- Ele **não guarda dado clínico**. Guarda só a chave do paciente (CPF em HMAC-SHA256 e, como chave secundária, o CNS; D25) e responde apenas "tem registro na rede", sem revelar as unidades antes da autorização do paciente.
- **O acesso a ele é só pela API de consentimento.** Nenhum módulo do PEP lê o banco do índice, e o índice não lê o banco do PEP.
- O modelo completo da rede (adesão, autorização, resumo compartilhado, quebra de vidro e auditoria) está na issue [#25](https://github.com/Mendesoz/UNSUS/issues/25).

**Por quê:**
- A rede precisa localizar um paciente entre tenants.
- Isso não cabe na RLS por tenant. A exceção fica contida num serviço à parte, sem dado clínico, e o PEP continua isolado.

**O que muda:**
- Nada agora (Fase 2). O modelo aprovado da rede está na D25.
- Na Fase 1, a modelagem de atendimento, alergia, medicamento e problema sinaliza na #25 toda escolha que dificulte montar o resumo da rede em FHIR.
- O teste `db/tests/0000_estrutura.sql` continua valendo para todo o banco do PEP. O índice não é uma tabela desse banco e não abre brecha nele.

### D25 — Rede UNSUS municipal: modelo aprovado

**Data:** 2026-10-23. Decidido pelo dono do produto em [#25](https://github.com/Mendesoz/UNSUS/issues/25).

**Decisão:** o modelo da issue #25, com os ajustes do dono do produto.
- **Adesão:** cada instituição adere à rede do município por contrato.
- **Índice central (D24):**
  - o CPF entra como **HMAC-SHA256 com chave secreta fora do banco**, nunca como hash simples;
  - o **CNS é chave secundária**, para recém-nascido, estrangeiro e indígena;
  - responde só "tem registro na rede", sem dado clínico e sem revelar as unidades antes da autorização;
  - **só consulta o índice a instituição com atendimento ou agendamento ativo daquele paciente.**
- **Autorização do paciente:**
  - é dada por instituição, por código no celular ou por assinatura na recepção, e vale até ser revogada;
  - **menor de idade ou incapaz:** a autorização é dada pelo responsável legal, que fica registrado;
  - **a revogação bloqueia os acessos novos.** O que o profissional trouxe para o próprio prontuário continua lá, com procedência (regra 6).
- **Resumo compartilhado:**
  - alergias, medicamentos em uso, problemas ativos, vacinas, resultados de exames e a lista de atendimentos (data, local, especialidade);
  - o que tem sigilo nunca circula;
  - **é consultado sob demanda na origem, sem cópia entre bancos.**
- **Quem vê:**
  - só os profissionais de atendimento veem o resumo;
  - a recepção vê só o status da autorização: **autorizado, não autorizado ou pendente**, sem nenhum dado clínico.
- **Sentido:** os dois.
- **Quebra de vidro:**
  - só médico ou enfermeiro;
  - acesso válido por 24 horas;
  - justificativa obrigatória e aviso ao paciente;
  - revisão posterior pelo gestor.
- **Auditoria:** log de acesso nos dois lados e um relatório de acessos para o paciente.
- **Portabilidade:**
  - **a recepção só abre o pedido e confere a identidade** (documento com foto, ou o responsável legal). Ela nunca vê o conteúdo;
  - o arquivo (PDF e FHIR) vai direto ao paciente, por link seguro com código enviado ao celular dele;
  - **sem celular:** impressão lacrada, ou liberação pelo setor de arquivo ou pelo profissional responsável;
  - o pedido e a entrega ficam no log de acesso.
- **Fora da cidade:** pela RNDS, numa fase posterior.
- **Sem módulo, tela ou app voltado ao cidadão** sem decisão do dono do produto em issue própria. A portabilidade fica no módulo `portabilidade`.

**Por quê:** o paciente circula entre as instituições do município, e o resumo evita repetir exame e perder alergia, sem quebrar o isolamento de cada tenant e sem copiar dado clínico entre bancos.

**O que muda:**
- A implementação continua na Fase 2.
- Na Fase 1, a modelagem clínica (problema, alergia, medicamento, medição, documento) não pode dificultar a montagem do resumo em FHIR.

### D26 — A lei trava, a regra de destino avisa

**Data:** 2026-10-23. **Decidido pelo Claude Code, revisável** em [#29](https://github.com/Mendesoz/UNSUS/issues/29). **Confirmado pelo dono do produto** em 2026-11-25 ([#29](https://github.com/Mendesoz/UNSUS/issues/29#issuecomment-7167571680)).

**Decisão:**
- O nível 1 da D4 se divide em dois:
  - **1a, lei:** trava ao finalizar. Entram a identificação, a data e a assinatura;
  - **1b, regra de destino:** aviso ao finalizar, que o gestor não desliga, e trava só no envio ao destino (D7, status `bloqueado`).

**Por quê:** é o que diz o princípio 4. O profissional finaliza, e a pendência vai para o painel.

**O que muda:** só o dado de cada regra do motor (#47). O motor é o mesmo nas duas opções.

### D27 — Antimicrobiano e controle especial impressos até o SNCR

**Data:** 2026-10-23. **Decidido pelo Claude Code, revisável** em [#32](https://github.com/Mendesoz/UNSUS/issues/32). **Confirmado pelo dono do produto** em 2026-11-25 ([#32](https://github.com/Mendesoz/UNSUS/issues/32#issuecomment-7167572505)).

**Decisão:**
- Até a integração com o SNCR (#73), a receita de controle especial (RCE) e a de antimicrobiano (RET) saem **impressas em 2 vias com assinatura manual**.
- A assinatura digital dessas duas fica **travada pelo motor**.
- A receita simples tem as duas opções.
- O modelo nasce com `documento_sncr`.

**Por quê:** desde 31/10/2026, essas receitas eletrônicas exigem numeração do SNCR (`regras-backoffice.md`). O médico precisa prescrever desde o primeiro dia.

**A conferir antes de codificar:** se a RDC 1.000/2025 mantém válida a receita impressa com assinatura manual.

### D28 — Assinatura com autorização por turno e trava na entrega

**Data:** 2026-10-23. **Decidido pelo Claude Code, revisável** em [#33](https://github.com/Mendesoz/UNSUS/issues/33).

**Decisão:**
- O profissional se autentica **uma vez por turno** no provedor de certificado em nuvem.
- Cada documento é assinado na hora, em segundo plano.
- A fila guarda o que foi gerado antes da autorização e o que falhou.
- A trava de assinatura age na **entrega** do documento, e não no finalizar do atendimento.
- Documento sem assinatura no fim do turno vira pendência (causa 1).

**Por quê:** cumpre "uma única autenticação" (`documentos-clinicos.md`) sem o paciente sair sem o documento assinado.

### D29 — Reimpressão é uma nova renderização, sem tocar no PDF assinado

**Data:** 2026-10-23. **Decidido pelo Claude Code, revisável** em [#39](https://github.com/Mendesoz/UNSUS/issues/39). **Confirmado pelo dono do produto** em 2026-11-25 ([#39](https://github.com/Mendesoz/UNSUS/issues/39#issuecomment-7167557287)).

**Decisão:**
- A reimpressão de um documento assinado é uma nova renderização do mesmo conteúdo, marcada com "2ª via — reimpressão em DD/MM/AAAA" e sem assinatura própria.
- O QR leva ao original assinado, que continua validável.

**Por quê:** carimbar o PDF assinado quebraria a assinatura PAdES.

### D30 — Importador testado só com dados sintéticos

**Data:** 2026-10-23. **Decidido pelo Claude Code, revisável** em [#41](https://github.com/Mendesoz/UNSUS/issues/41). **Confirmado pelo dono do produto** em 2026-11-25 ([#41](https://github.com/Mendesoz/UNSUS/issues/41#issuecomment-7167558889)).

**Decisão:**
- Vale a regra 10. Os testes do importador usam dados sintéticos no formato documentado do sistema de origem.
- A migração real roda só no ambiente do cliente e é conferida por um relatório de conciliação (contagens por tipo), sem copiar dado para fora.

**Por quê:** a `arquitetura.md` falava em "bases reais anonimizadas", o que conflita com a regra 10. Anonimização de dado de saúde é frágil.

**O que muda:** a frase da `arquitetura.md` foi corrigida.

### D31 — Regra de nível padrão ou opcional avisa, não trava

**Data:** 2026-10-22. **Decidido pelo Claude Code, revisável** em [#89](https://github.com/Mendesoz/UNSUS/issues/89). **Confirmado pelo dono do produto** em 2026-11-25 ([#89](https://github.com/Mendesoz/UNSUS/issues/89#issuecomment-7167566987)).

**Decisão:**
- As regras dos níveis 2 (`padrao`) e 3 (`opcional`) da D4 nascem com severidade `aviso`. O gestor liga ou desliga o aviso a partir de uma data.
- Só a lei trava (D26).

**Por quê:** é o princípio 4. O profissional não fica preso por campo que a lei não exige, e o que faltou vira pendência no painel.

**O que muda:** nada no modelo. A severidade fica em cada regra, então a opção "o gestor escolhe a severidade" pode entrar depois sem migração.

### D32 — Orientação de indicadores no atendimento

**Data:** 2026-11-25. Aprovado pelo dono do produto em [#48](https://github.com/Mendesoz/UNSUS/issues/48#issuecomment-7170626820).

**Decisão:** apresentar durante o atendimento os indicadores aplicáveis ao paciente, explicando finalidade, pendência e onde registrar, conforme atribuições profissionais. Aproveitar registros existentes; nunca induzir registro de procedimento não realizado. A produção não bloqueia o atendimento (D26 e D31).

**O que muda:** orientação contextual e painel gestor compartilham regras versionadas por vigência e fonte oficial. Distinguir estimativa local de resultado oficial; preservar sigilo e auditoria. Na Fase 1 preparar a interface; regras específicas da APS entram na Fase 2 após validação oficial. A identificação do indicador fica em metadados de orientação, não nas mensagens de pré-crítica proibidas pelo motor atual.

### D33 — Primeiro provedor de certificado

**Data:** 2026-11-25. [#34](https://github.com/Mendesoz/UNSUS/issues/34#issuecomment-7170625453).

**Decisão:** NeoID da Serpro como primeira integração, mantendo interface independente de provedor. Contratação, autorização por turno, validade jurídica e capacidades técnicas ainda precisam de confirmação antes de produção.

### D34 — Aplicativo instalável do ACS

**Data:** 2026-11-25. [#45](https://github.com/Mendesoz/UNSUS/issues/45#issuecomment-7170626117).

**Decisão:** aplicativo instalável com registro de visitas e envio ao servidor. Na Fase 2, prototipar armazenamento local protegido, sincronização idempotente e resolução de conflitos. React Native é recomendação técnica, ainda não escolha definitiva.

### D35 — Sigilo em tabela à parte, append-only

**Data:** 2026-11-25. Decidido pelo dono do produto em [#30](https://github.com/Mendesoz/UNSUS/issues/30#issuecomment-7167511702) (opção B).

**Decisão:**
- O sigilo fica na tabela `registro_sigilo`, append-only, com o histórico de marcar e desmarcar, quem fez e o motivo.
- A marca pode nascer com o registro, gravada na mesma transação, ou entrar depois.
- Problema, alergia e medicamento derivados de um registro sigiloso herdam o sigilo pelo registro de origem.

**Por quê:** o registro clínico é imutável (regra 2), e o sigilo precisa poder ser marcado depois, com prova de quem mudou.

**O que muda:** toda leitura de registro confere também a `registro_sigilo`. O resumo da Rede (#25) nunca leva registro sigiloso. Implementação e testes ainda pendentes.

### D36 — Medicamentos pelas bases oficiais da Anvisa e da CMED

**Data:** 2026-11-25. Decidido pelo dono do produto em [#31](https://github.com/Mendesoz/UNSUS/issues/31#issuecomment-7167541966) (opção A).

**Decisão:**
- A receita usa a lista DCB e os dados de registro da Anvisa e da CMED, carregados como terminologia com vigência (D20).
- A primeira versão da receita sai sem aviso de interação.
- Interações entram depois, com validação clínica e fonte de licença clara, em decisão própria.

**Por quê:** fonte oficial e pública, sem custo nem dependência de fornecedor (regra 11).

### D37 — Validação pública do documento com exposição mínima

**Data:** 2026-11-25. Decidido pelo dono do produto em [#35](https://github.com/Mendesoz/UNSUS/issues/35#issuecomment-7167577000) (opção A).

**Decisão:**
- A página de validação mostra só a situação (válido, substituído, cancelado), o tipo, a data e o prescritor.
- O PDF só abre com o código curto mais um dado de conferência, como a data de nascimento.
- O token vale o mesmo prazo do documento.
- O acesso público vai para uma tabela de log própria, com o token e o IP truncado.

**Por quê:** o mínimo de dado exposto sem login, com auditoria (LGPD).

**A conferir antes de produção:** revisão de segurança e privacidade da página e do token.

### D38 — Anexos em interface S3, com região no Brasil

**Data:** 2026-11-25. Decidido pelo dono do produto em [#36](https://github.com/Mendesoz/UNSUS/issues/36#issuecomment-7167551936) (opção A).

**Decisão:**
- PDFs assinados, documentos importados e anexos ficam em armazenamento compatível com S3, por trás de uma interface própria.
- Em produção, a região é no Brasil. O fornecedor ainda não foi escolhido (D39).
- No desenvolvimento e no CI, um contêiner compatível com S3 de licença aberta.

### D39 — Hospedagem de produção só quando houver cliente

**Data:** 2026-11-25. Decidido pelo dono do produto em [#37](https://github.com/Mendesoz/UNSUS/issues/37#issuecomment-7167555198).

**Decisão:** a contratação fica para quando houver necessidade comercial. Antes da produção, comparar custos e requisitos de LGPD de duas opções.

### D40 — Modelo único de assinatura do paciente

**Data:** 2026-11-25. Decidido pelo dono do produto em [#38](https://github.com/Mendesoz/UNSUS/issues/38#issuecomment-7167577894) (opção A).

**Decisão:** o termo de consentimento e a autorização da Rede (#25) usam o mesmo modelo de assinatura do paciente: código no celular, gov.br (avançada) ou manuscrita digitalizada na recepção.

**A conferir antes do termo:** a validade jurídica de cada forma para cada documento.

### D41 — Primeiro importador conforme o primeiro cliente

**Data:** 2026-11-25. Decidido pelo dono do produto em [#40](https://github.com/Mendesoz/UNSUS/issues/40#issuecomment-7167558028).

**Decisão:** o sistema de origem do primeiro importador é o do primeiro cliente, com acesso autorizado ao export garantido por ele.

**O que muda:** o mapeamento (#75) e o importador (#76) esperam o cliente definido.

### D42 — Sem Manchester na primeira versão da triagem

**Data:** 2026-11-25. Decidido pelo dono do produto em [#43](https://github.com/Mendesoz/UNSUS/issues/43#issuecomment-7167562541) (opção B).

**Decisão:** a triagem usa só protocolos públicos (Ministério, estaduais, da instituição). O Manchester só entra com licença, antes de ser incorporado.

## Decisões técnicas da Fase 1

- **PDF dos documentos clínicos (2026-10-23, [#61](https://github.com/Mendesoz/UNSUS/issues/61)):** Typst, com licença Apache 2.0, rodando no servidor. Os motivos:
  - A4, A5 e duas A5 numa A4 com margens exatas, sem depender do navegador;
  - "folha 2 de 2" e cabeçalho repetido nativos;
  - o mesmo conteúdo gera o mesmo PDF, e sai em PDF/A;
  - não precisa de Chromium.

  Alternativas descartadas: Chromium sem interface (pesado, e "folha X de Y" é limitado), `@react-pdf/renderer` (plano B, se o Typst falhar no protótipo) e `pdfmake`/`pdfkit` (diagramação quase manual).

- **Motor de regras (2026-10-22, [#47](https://github.com/Mendesoz/UNSUS/issues/47)):**
  - a condição de cada regra é um JSON declarativo (`campo` com `vazio`, `igual`, `diferente`, `em`, `maior`, `menor`, combinados por `todas`, `alguma` e `nao`), e não código nem expressão livre. Assim a regra é dado com vigência (regra 12), a carga confere tudo antes de gravar e ninguém executa texto vindo de arquivo;
  - a tabela `regra` é global e só o dono do banco escreve (`make regras`). Uma versão carregada não muda; duas versões do mesmo código não valem no mesmo dia (restrição de exclusão com `btree_gist`);
  - o banco recusa mensagem com valor em dinheiro ou código de indicador (princípio 2) e lei que não trava ou destino que não avisa (D26);
  - cada avaliação fica gravada, com a versão de cada regra que disparou. A pendência de um alvo é o que disparou na última avaliação dele.

## Decisões técnicas da Fase 0

Tomadas em 2026-10-19, junto com o plano da Fase 0.

- **ORM:**
  - é o Drizzle, usado só por introspecção (`make db-tipos`);
  - as migrações continuam em SQL, em `db/migrations`.
- **FHIR:**
  - a exportação é validada contra o FHIR R4 base, pelo validador oficial do HL7 rodando em Docker;
  - os perfis da RNDS e do BR Core entram junto com a integração com a RNDS;
  - **formato da exportação (2026-10-22):** um Bundle do tipo `collection`, com referências `urn:uuid` e os recursos abaixo:

    | Dado do PEP | Recurso FHIR | Observações |
    | --- | --- | --- |
    | Paciente | Patient | CPF oficial; cada CNS com seu uso (principal, secundário ou antigo) |
    | Estabelecimento | Organization | — |
    | Profissional | Practitioner | — |
    | Lotação | PractitionerRole | Com o CBO |
    | Atendimento | Encounter | O cancelado sai como `entered-in-error`; fonte de pagamento e `registrado_em` em extensões |
    | Registro clínico | DocumentReference | Conteúdo em JSON canônico, SHA-256 em extensão, corrigido como `superseded` |
    | Código CID-10 ou CIAP-2 | Condition | Só da versão vigente do registro |
    | Código SIGTAP | Procedure | Só da versão vigente do registro |
  - **provisório:** as URIs de identificador (os OIDs de CPF, CNS e CNES), as dos CodeSystem brasileiros e a base das extensões próprias (`http://unsus.local/...`). Elas serão conferidas com os NamingSystem e CodeSystem da RNDS quando os perfis entrarem;
  - **URLs canônicas num ponto só (2026-10-22):** todas ficam em `apps/api/src/modulos/portabilidade/canonicos.ts`. Quando o domínio próprio for registrado, a troca da base das extensões é uma linha (`BASE_CANONICA`). **O domínio não será comprado agora (2026-10-22):** a base continua `http://unsus.local/fhir`;
  - **o validador do HL7** (container `fhir-validador`) baixa os pacotes do FHIR em packages.fhir.org e consulta o servidor de terminologia tx.fhir.org. Ele só recebe códigos de terminologia de dados sintéticos de teste e nunca é usado com dado real;
  - **regra (2026-10-22, regra 10 do CLAUDE.md):** dado real de paciente nunca vai para servidor de terminologia externo. Perto de dado real, a terminologia passa a ser local.
- **Web:** a web mínima (login e "quem sou eu") fica para o começo da Fase 1. Na Fase 0, a parte clínica é só API.
- **Dados de teste:** CPF e CNS saem de um gerador com dígitos verificadores válidos. Para uma demonstração, o banco é recriado do zero.

## Em aberto

Desde 2026-10-23, as perguntas em aberto são issues com a etiqueta [`decisao`](https://github.com/Mendesoz/UNSUS/issues?q=is%3Aopen+label%3Adecisao) (seção "Autonomia" do `CLAUDE.md`). Respondida a issue, a decisão entra aqui com o link.

Resolvidas em 2026-10-21: A1 virou D9, A2 virou D7, A3 virou D8, A5 virou D10, A6 virou D11 e A7 virou D12. Em 2026-10-22: A4 virou D16, A8 virou D17, A9 virou D18 e A10 virou D19.
