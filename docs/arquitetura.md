# PEP do Zero — Arquitetura e Modelo de Dados

Oct 18, 2026 · @Eric

## Visão do produto

O produto é um PEP em nuvem (SaaS) com um único modelo de dados para SUS, convênio e particular. A ordem de entrada é: clínicas privadas, depois Atenção Básica municipal, depois hospitais. A tese central é a **portabilidade**: o histórico do paciente entra inteiro quando o cliente chega e sai inteiro quando ele vai embora, num formato que outros sistemas e a RNDS entendem.

Cada mercado tem seu papel nessa ordem:

- **Clínica:** decide rápido, paga mensalidade e cabe numa pessoa.
- **Município:** traz escala, mas a venda é lenta e passa por licitação.
- **Hospital:** é o maior e o mais caro, e fica para quando houver equipe.

O mesmo núcleo serve aos três. A fonte de pagamento é só um atributo do atendimento, como numa Santa Casa que atende SUS e convênio no mesmo sistema. O diferencial muda conforme o mercado:

- **Clínica:** num mercado lotado, é o prontuário que já nasce compatível com o SUS (CNS, CID, CBO, RNDS) e que importa o histórico do sistema anterior.
- **Município:** trocar de fornecedor deixa de apagar anos de histórico, porque a importação do PEC e-SUS e de outros sistemas faz parte do produto.
- **Hospital:** usa o mesmo cadastro e o mesmo histórico da rede, sem prontuário paralelo.

| Fase | Cliente | Núcleo do produto | Integração obrigatória |
| --- | --- | --- | --- |
| 1 — Clínica | Consultórios e clínicas privadas | Agenda online, prontuário por especialidade, receita e atestado com ICP-Brasil, financeiro, importação do sistema anterior | ICP-Brasil, TISS (convênios), RNDS |
| 2 — Atenção Básica | Secretarias municipais de saúde (UBS/ESF) | Cadastro com CADSUS, escuta inicial, SOAP com CIAP-2, território/ACS, vacinação, importação do PEC e-SUS | e-SUS APS (LEDI → SISAB), CNES, CADSUS, RNDS |
| 3 — Hospitalar | Hospitais de pequeno porte, depois Santas Casas | Internação, leitos, prescrição e checagem, SAE, farmácia, faturamento | SIH/AIH, SIA/BPA, TISS, RNDS |

## Requisitos regulatórios

O sistema pode ser vendido sem certificação. Mas, para o cliente eliminar o papel, ele precisa ter assinatura ICP-Brasil e atender ao nível NGS2 da SBIS. Por isso, a arquitetura já nasce preparada para o NGS2. A assinatura ICP-Brasil entra já na Fase 1, porque a receita digital é o que o médico de clínica mais usa. A certificação SBIS fica para a Fase 2.

| Norma | O que exige do sistema | Impacto na arquitetura |
| --- | --- | --- |
| Resolução CFM 1.638/2002 | Define o prontuário e o que ele deve conter | Campos mínimos de identificação e evolução |
| Resolução CFM 1.821/2007 | Uso de sistemas informatizados e eliminação do papel condicionada ao NGS2 da SBIS | Trilha de auditoria, controle de acesso e assinatura digital desde o início |
| Lei 13.787/2018 | Digitalização e guarda do prontuário (prazo mínimo de 20 anos) | Retenção longa, registros imutáveis, backup com restauração testada |
| Resolução CFM 2.299/2021 | Documentos médicos eletrônicos (receitas, atestados) com assinatura digital | Módulo de assinatura ICP-Brasil (A1/A3/nuvem) e validação por QR code |
| LGPD (Lei 13.709/2018), art. 11 e 46 | Dado de saúde é sensível; segurança técnica obrigatória | Base legal de tutela da saúde, RIPD, registro de acessos, criptografia |
| Certificação SBIS S-RES | Manual de Certificação 2021, versão 5.2: categorias como PEP (por modalidade), Telessaúde e Segurança da Informação; níveis NGS1 e NGS2 | Requisitos do manual tratados como backlog da Fase 2 |

Os números de lei e resolução acima vieram do meu conhecimento, não de consulta às fontes oficiais. Confira o texto vigente de cada um antes de usar em proposta ou contrato. Já a versão 5.2 do manual e as categorias de certificação aparecem em [certificados emitidos pela SBIS em 2026](https://sbis.org.br/wp-content/uploads/2026/08/Certificado_SBIS_SRES_203_PRONTU.pdf).

## Stack e arquitetura

A recomendação é um **monólito modular** em TypeScript, do front ao back, sobre PostgreSQL. Cada cliente é um *tenant*, isolado por `tenant_id` e por Row-Level Security (RLS). Para uma equipe de uma a três pessoas, uma linguagem só e um único deploy rendem mais do que microsserviços. Os módulos têm fronteiras claras, então um deles (por exemplo, as integrações) pode virar serviço depois, sem reescrever o resto.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Front-end | Next.js + React + TypeScript, componentes shadcn/ui | Um só ecossistema; telas densas de formulário clínico |
| Back-end | NestJS (Node.js + TypeScript) | Módulos, injeção de dependência e validação prontos; casa com o monólito modular |
| Banco | PostgreSQL 16+ com RLS, JSONB para formulários variáveis | Relacional para o núcleo clínico; RLS garante o isolamento entre municípios |
| ORM / migrações | Prisma ou Drizzle + SQL puro para políticas RLS e triggers de auditoria | Tipagem ponta a ponta; o SQL crítico fica explícito |
| Identidade | Keycloak (OIDC), MFA obrigatório para profissionais | Login único, perfis, sessão e MFA sem reinventar |
| Filas / jobs | Redis + BullMQ | Envio de lotes LEDI/RNDS com nova tentativa e controle de falha |
| Arquivos | Armazenamento compatível com S3, criptografado | Laudos, anexos, PDFs assinados |
| Integrações | Apache Thrift (LEDI APS), cliente FHIR R4 (RNDS) | São os formatos exigidos pelo Ministério |
| Infra | Docker, nuvem em região Brasil, IaC com Terraform | Dados no país, ambientes reproduzíveis |
| Observabilidade | OpenTelemetry + logs centralizados, ligados ao seu SIEM (Wazuh) | Aproveita sua trilha de SOC: o produto já nasce monitorado |

Isolamento de tenant: o padrão é ter todos os municípios no mesmo banco, com `tenant_id` + RLS. Um cliente grande (um hospital, por exemplo) pode ganhar banco dedicado sem mudar o código, porque a conexão é escolhida pelo tenant.

&#91;embedded content: arquitetura · clientes, API modular, dados, fila de integração, sistemas externos\]

As telas só conversam com a API. Nenhum módulo chama sistemas do governo diretamente. O evento entra na fila, e um worker envia, registra o protocolo e tenta de novo se falhar.

## Módulos

São doze módulos. O MVP da clínica usa sete deles, mais a auditoria, que é transversal. A regra do monólito modular é que cada módulo tem suas próprias tabelas e expõe uma interface. Nenhum módulo lê direto a tabela de outro.

| Módulo | Responsabilidade | Fase |
| --- | --- | --- |
| Núcleo e identidade | Tenants, estabelecimentos (CNES), equipes (INE), profissionais, lotações (CBO), usuários, perfis | 0 |
| Cidadão (índice mestre) | Cadastro com CPF/CNS e deduplicação; busca no CADSUS e vínculo à equipe na Fase 2 | 0 |
| Portabilidade | Importadores (PEC e-SUS, planilhas, FHIR, outros fornecedores), procedência de cada dado, exportação em FHIR e PDF | 0 (base), 1 e 2 (importadores) |
| Agenda e recepção | Agendamento (online na clínica), fila, demanda espontânea, escuta inicial | 1 |
| Atendimento clínico | Evolução SOAP, CID-10/CIAP-2, sinais vitais, problemas, alergias, medicamentos em uso, modelos por especialidade | 1 |
| Prescrição e documentos | Receitas, atestados e pedidos de exame com assinatura ICP-Brasil | 1 |
| Financeiro e convênios | Particular, convênios (TISS), repasses | 1 |
| Produção SUS | Fichas LEDI para o SISAB; depois BPA e AIH | 2 (LEDI), 3 (BPA, AIH) |
| Território e ACS | Cadastro domiciliar e individual, visitas, app offline do ACS | 2 |
| Vacinação | Registro de doses, lotes, envio à RNDS | 2 |
| Hospitalar | Internação, mapa de leitos, prescrição e checagem, SAE de enfermagem, dispensação | 3 |
| Auditoria e segurança | Log de acesso a prontuário, quebra de vidro, consentimentos, relatórios LGPD | Transversal, desde a Fase 0 |

## Fluxo do paciente

Toda entrada na unidade segue o mesmo caminho: chegada, fila, triagem, atendimento e desfecho. O que muda entre os serviços é a porta de entrada e a ordem da fila. **O atendimento só nasce quando o profissional clica em Iniciar.** Agendamento e passagem pela unidade não são produção, então falta e desistência nunca viram faturamento nem envio ao SISAB.

&#91;embedded content: fluxo do paciente · 3 portas de entrada, 1 caminho comum\]

| Tipo de serviço | Porta principal | Ordem da fila | Fase |
| --- | --- | --- | --- |
| Especialidades | Agendado, às vezes vindo da regulação | Hora agendada | 1 (clínica) e 2 |
| APS | Agendado e demanda espontânea | Agendados pela hora; espontânea pela chegada e pela prioridade do acolhimento | 2 |
| PS | Urgência, sem agenda | Classificação de risco | 3 |
| Internação | Vinda do PS ou eletiva | Leito e prescrição | 3 |

### Configuração local

O que varia por estado, município ou unidade fica em configuração por setor, com vigência, e não no código:

- **Nomenclatura das etapas:** acolhimento, escuta inicial ou triagem; pronto atendimento ou UPA.
- **Triagem obrigatória:** sim por padrão; o município pode desligar por setor ou por tipo de atendimento.
- **Protocolo de classificação de risco:** o do Ministério, um estadual, um da instituição ou o Manchester, que só entra com licença da instituição.
- **Regulação:** SISREG ou o sistema do estado, como integração plugável.
- **Campos obrigatórios**, nos três níveis abaixo.

### Obrigatoriedade de campos

O gestor liga e desliga a obrigatoriedade dos campos, mas o que a lei ou uma regra externa exige fica travado. A lista do que é travado também é dado com vigência, porque as regras externas mudam.

| Nível | Pode mudar? | Exemplos |
| --- | --- | --- |
| Exigido por lei ou regra externa | Não, travado | Identificação do paciente, profissional e CBO, data, assinatura; CNS ou CPF quando fatura SUS; CID quando o SIGTAP exige |
| Obrigatório por padrão | O gestor pode desligar | Sinais vitais e queixa principal na triagem |
| Opcional | O gestor pode tornar obrigatório | Telefone de contato, e-mail, peso fora da triagem |

No modelo de dados, isso vira: a passagem do paciente pela unidade (chegada até desfecho), os itens de fila por etapa (destino, ordem, risco), a triagem, o atendimento criado só no Iniciar e as tabelas de configuração por setor e por campo. A Fase 1 implementa o recorte da clínica: porta agendada, triagem opcional e fila por hora.

## Modelo de dados

O modelo gira em torno de três ideias: **lotação**, **atendimento** e **registro clínico imutável**.

- **Lotação** é a combinação profissional + unidade + equipe + CBO. Todo ato clínico aponta para uma lotação, porque é exatamente isso que o LEDI e o faturamento exigem (CNS do profissional, CBO, CNES, INE).
- **Atendimento** é o encontro entre paciente e lotação.
- **Registro clínico** nunca é alterado. Uma correção vira um adendo.

### Regras do modelo

1. **Nada clínico é apagado nem editado.** Um trigger bloqueia `UPDATE` e `DELETE` em `registro_clinico`. A correção é uma nova linha, com `substitui_id` apontando para a anterior.
2. **Cada registro guarda um hash SHA-256 do conteúdo** e, quando houver, a assinatura ICP-Brasil. Isso dá a integridade exigida no NGS2.
3. **Os códigos clínicos ficam em tabela própria** (`registro_codigo`), e não só dentro do JSON. O texto livre e os formulários variáveis ficam em `JSONB`. Assim, relatórios e exportação LEDI viram consultas simples e indexadas.
4. **Terminologias têm vigência.** CID-10, CIAP-2, CBO e SIGTAP ficam em tabelas com `vigente_de` e `vigente_ate`, porque o SIGTAP muda todo mês.
5. **Toda tabela de negócio tem `tenant_id` e política RLS.** A API define `app.tenant_id` no início de cada transação.

**Registro tardio.** A UBS trabalha só online. Quando a internet cai, o atendimento é anotado e lançado depois, com prazo de até 7 dias, que é o padrão.

- O atendimento guarda duas datas: `inicio` (quando aconteceu) e `registrado_em` (quando foi digitado).
- A API recusa lançamentos com `inicio` anterior ao prazo. O prazo é configurável por tenant, com 7 dias como padrão.
- O registro tardio fica marcado e aparece na auditoria.
- A exportação LEDI usa a data em que o atendimento aconteceu.

**Procedência e fonte de pagamento.**

- Cada paciente e cada registro clínico guardam de onde vieram: `origem_sistema`, `origem_id` e `importado_em`. Assim dá para reimportar sem duplicar e auditar a migração.
- O atendimento tem `fonte_pagamento` (SUS, convênio ou particular). Com isso, o mesmo prontuário serve à clínica, à UBS e ao hospital misto.

### DDL de referência (núcleo das Fases 0 e 1)

```sql
-- Núcleo e identidade
create table tenant (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  tipo            text not null check (tipo in ('municipio','clinica','hospital')),
  ibge_municipio  char(7),
  criado_em       timestamptz not null default now()
);

create table estabelecimento (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenant(id),
  cnes       char(7) not null,
  nome       text not null,
  unique (tenant_id, cnes)
);

create table equipe (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenant(id),
  estabelecimento_id  uuid not null references estabelecimento(id),
  ine                 char(10) not null,
  tipo                text not null              -- eSF, eAP, eMulti, eSB...
);

create table profissional (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenant(id),
  cpf                char(11) not null,
  cns                char(15),
  nome               text not null,
  conselho           text,                       -- CRM, COREN, CRO...
  registro_conselho  text,
  uf_conselho        char(2),
  unique (tenant_id, cpf)
);

create table lotacao (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references tenant(id),
  profissional_id     uuid not null references profissional(id),
  estabelecimento_id  uuid not null references estabelecimento(id),
  equipe_id           uuid references equipe(id),
  cbo                 char(6) not null,
  inicio              date not null,
  fim                 date
);

-- Cidadão
create table paciente (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id             uuid not null references tenant(id),
  nome                  text not null,
  nome_social           text,
  data_nascimento       date not null,
  sexo                  char(1) not null,
  cpf                   char(11),
  cns                   char(15),                       -- saiu: ver D5 em docs/decisoes.md (tabela paciente_cns)
  nome_mae              text,
  equipe_referencia_id  uuid references equipe(id),
  unificado_em          uuid references paciente(id),   -- deduplicação
  origem_sistema        text,                           -- null = criado aqui
  origem_id             text,                           -- ID no sistema anterior
  importado_em          timestamptz,
  criado_em             timestamptz not null default now()
);
create unique index on paciente (tenant_id, cpf) where cpf is not null;
create unique index on paciente (tenant_id, cns) where cns is not null;  -- substituído por paciente_cns (D5)

-- Atendimento e registro clínico
create table atendimento (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenant(id),
  paciente_id        uuid not null references paciente(id),
  lotacao_id         uuid not null references lotacao(id),
  tipo               text not null,              -- consulta, escuta_inicial, visita...
  fonte_pagamento    text not null check (fonte_pagamento in ('sus','convenio','particular')),
  status             text not null check (status in ('em_andamento','finalizado','cancelado')),
  inicio             timestamptz not null,
  fim                timestamptz,
  exportado_ledi_em  timestamptz,
  registrado_em      timestamptz not null default now(),   -- quando foi digitado
  registro_tardio    boolean generated always as (registrado_em - inicio > interval '24 hours') stored
  -- prazo máximo (padrão 7 dias, configurável por tenant) validado na API
);

create table assinatura (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references tenant(id),
  tipo            text not null,                 -- interna, icp_a1, icp_a3, icp_nuvem
  titular_cpf     char(11) not null,
  hash_assinado   char(64) not null,
  pacote          bytea,                         -- PKCS#7 / CAdES
  carimbo_tempo   timestamptz not null
);

create table registro_clinico (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references tenant(id),
  atendimento_id    uuid not null references atendimento(id),
  autor_lotacao_id  uuid not null references lotacao(id),
  tipo              text not null,               -- soap, sinais_vitais, adendo...
  conteudo          jsonb not null,
  substitui_id      uuid references registro_clinico(id),
  hash_sha256       char(64) not null,
  assinatura_id     uuid references assinatura(id),
  origem_sistema    text,                        -- null = criado aqui
  origem_id         text,                        -- ID no sistema anterior
  importado_em      timestamptz,
  criado_em         timestamptz not null default now()
);

create table registro_codigo (
  registro_id  uuid not null references registro_clinico(id),
  sistema      text not null check (sistema in ('CID10','CIAP2','SIGTAP')),
  codigo       text not null,
  primary key (registro_id, sistema, codigo)
);

-- Auditoria (append-only)
create table log_acesso (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  usuario_id   uuid not null,
  paciente_id  uuid,
  acao         text not null,                    -- ler, criar, imprimir, quebra_de_vidro...
  recurso      text not null,
  motivo       text,
  ip           inet,
  ocorrido_em  timestamptz not null default now()
);

-- Isolamento entre clientes (repetir em toda tabela de negócio)
alter table paciente enable row level security;
create policy isolamento_tenant on paciente
  using (tenant_id = current_setting('app.tenant_id')::uuid);
```

| Tabela que vem depois | Para quê | Fase |
| --- | --- | --- |
| `agendamento`, `fila_atendimento` | Agenda e recepção | 1 |
| `problema`, `alergia`, `medicamento_em_uso` | Resumo clínico longitudinal do paciente | 1 |
| `prescricao`, `prescricao_item`, `documento` | Receitas, atestados, exames | 1 |
| `envio_lote` (LEDI/RNDS) | Fila de envio com status, protocolo e erro | 1 |
| `domicilio`, `familia`, `visita` | Território e ACS | 2 |
| `internacao`, `leito`, `checagem` | Hospitalar | 3 |

## Interoperabilidade

Na clínica, as integrações obrigatórias são a assinatura ICP-Brasil e o TISS. No município, sem o envio LEDI ao SISAB, ninguém compra, porque é essa produção que sustenta o financiamento da APS.

| Integração | Padrão | Para quê | Fase |
| --- | --- | --- | --- |
| SIGTAP, CID-10, CIAP-2, CBO | Tabelas oficiais, carga periódica | Codificação e validação | 0 |
| ICP-Brasil | Certificado A1, A3 ou em nuvem; assinatura CAdES/PAdES | Receitas, atestados e documentos com validade jurídica | 1 |
| TISS (ANS) | XML TISS | Faturamento a convênios | 1 |
| RNDS | [HL7 FHIR com perfis e terminologias nacionais](https://www.gov.br/saude/pt-br/composicao/seidigi/rnds/estrutura-do-projeto), APIs no Portal de Serviços do DATASUS | Registro de atendimento, vacinas, resultados de exame | 1 (preparação), 2 (produção) |
| e-SUS APS / SISAB | LEDI APS: fichas serializadas em [Apache Thrift](https://cosemssc.org.br/wp-content/uploads/2021/09/Apresentacao_eSUSAPS_20210922.pdf), enviadas ao PEC centralizador do município | Produção da APS (cadastros, atendimentos, procedimentos, visitas, vacinas) | 2 |
| CNES | Importação dos arquivos de estabelecimento, equipe e profissional | Popular unidades, INE e lotações sem digitação | 2 |
| CADSUS | Serviços do DATASUS | Buscar e validar cidadão por CPF/CNS | 2 |
| SIA/BPA e SIH/AIH | Arquivos de produção ambulatorial e hospitalar | Faturamento SUS de média e alta complexidade | 3 |

Toda integração passa por um mesmo padrão, que chamo de **caixa de saída** (*outbox*):

1. O módulo de origem grava o evento numa tabela `envio_lote`, na mesma transação do registro.
2. Um worker serializa o evento (Thrift ou FHIR), envia e grava o protocolo ou o erro.
3. Uma tela de pendências mostra os envios com erro para correção.

Para quem implanta, essa tela é o que mais conta, e você já sabe disso pela auditoria de vínculos e-SUS × CNES.

Ponto em aberto: a versão vigente do layout LEDI e os perfis FHIR atuais precisam ser baixados do portal do e-SUS APS e do DATASUS antes de codar. Os dois mudam a cada versão.

## Portabilidade e migração

O histórico do paciente nunca fica preso. Ele entra inteiro quando o cliente chega e sai inteiro quando ele vai embora. A troca de sistema é o momento em que os municípios mais perdem histórico, e é aí que o produto se diferencia.

| Princípio | Como funciona |
| --- | --- |
| A importação é parte do produto | Conectores para o PEC e-SUS (banco PostgreSQL), planilhas e FHIR; depois, conforme os clientes, dumps de outros fornecedores |
| Nada é descartado | O que dá para mapear vira dado estruturado. O resto vira documento histórico só de leitura, ligado ao paciente |
| Todo dado tem procedência | Cada dado guarda o sistema de origem, o ID original e a data da importação; reimportar não duplica |
| Identificação forte | CPF e CNS são a chave entre sistemas, com deduplicação no cadastro e na importação |
| Exportação garantida | Prontuário individual em FHIR e PDF a qualquer momento. No fim do contrato, a base completa sai em formato aberto, e isso fica como cláusula |

Uma migração segue sempre o mesmo roteiro:

1. Extrair do sistema anterior (dump, acesso ao banco ou arquivos fornecidos pelo cliente).
2. Mapear para o modelo: pacientes primeiro, depois atendimentos, problemas, alergias e prescrições.
3. Deduplicar por CPF/CNS e conferir uma amostra com o cliente.
4. Carregar em lote, com procedência. O que não mapear vira documento histórico.
5. Emitir o relatório de migração: quantos registros entraram estruturados, quantos viraram histórico e quantos foram rejeitados, e por quê.

O relatório de migração é o que dá segurança ao gestor para assinar a troca.

O acesso aos dados do sistema anterior depende do contrato do cliente com o fornecedor antigo. Por isso, a proposta deve deixar claro que é o cliente quem garante esse acesso.

## Segurança e LGPD

A segurança é o diferencial de venda que um PEP novo consegue provar mais rápido, e também é a sua área. Ela entra na Fase 0, antes da primeira tela clínica.

| Controle | Como implementar |
| --- | --- |
| Autenticação | Keycloak com OIDC; MFA obrigatório para profissionais; sessão curta com bloqueio por inatividade |
| Autorização | RBAC por perfil (médico, enfermeiro, ACS, recepção, gestor) + regra por unidade e equipe: o ACS só vê a própria microárea |
| Quebra de vidro | Acesso emergencial fora do escopo, com justificativa obrigatória, registro em `log_acesso` e alerta ao gestor |
| Auditoria | Todo acesso de leitura ou escrita ao prontuário gera uma linha em `log_acesso`. A tabela é append-only, e o papel da aplicação não tem `UPDATE`/`DELETE` nela |
| Isolamento | RLS por tenant no banco; testes automatizados que tentam ler dados de outro tenant e precisam falhar |
| Criptografia | TLS 1.2+ em trânsito; disco e backups criptografados; segredos em cofre, nunca no repositório |
| Integridade | Hash SHA-256 por registro clínico; assinatura ICP-Brasil nos documentos |
| Retenção e backup | Retenção mínima de 20 anos; backup diário com restauração testada todo mês |
| LGPD | Base legal de tutela da saúde; RIPD; encarregado (DPO) nomeado; atendimento aos direitos do titular; contrato de operador com cada município |
| Monitoramento | Logs de aplicação e de acesso enviados ao SIEM (Wazuh), com alertas para acesso em massa, login de local incomum e quebra de vidro |

Um detalhe que pouca gente faz e que vale como argumento de venda: dar ao gestor do município um relatório **"quem acessou o prontuário deste cidadão"**.

## Roadmap por fases

O produto passa a ser vendável no fim da Fase 1, quando houver clínicas pagando e pelo menos uma migração real concluída sem perda de histórico. Tudo antes disso é investimento. As durações ficam em aberto até o primeiro protótipo mostrar seu ritmo real.

&#91;embedded content: roadmap · 4 fases (fundação, clínica, APS, hospitalar), 3 critérios de passagem\]

Cada critério é um teste de aceite. A fase seguinte só começa quando o critério da anterior for cumprido.

## Riscos, decisões em aberto e próximos passos

O maior risco não é técnico, e sim contratual. Você trabalha numa empresa que vende PEP para municípios. Um produto concorrente feito em paralelo pode bater em cláusula de não concorrência, propriedade intelectual ou confidencialidade. Resolva isso antes da primeira linha de código.

| Risco | Mitigação |
| --- | --- |
| Conflito com o emprego atual | Ler o contrato e consultar um advogado trabalhista; desenvolver fora do expediente e em equipamento próprio; não usar nenhum código, documento, dado ou lista de clientes do empregador |
| Mercado de clínicas lotado | Diferencial claro: compatível com o SUS, importa o sistema anterior sem perder histórico, exportação garantida |
| Venda pública lenta (licitação, Lei 14.133) | As clínicas sustentam a receita enquanto o produto municipal amadurece; preparar CNPJ, atestados de capacidade técnica e prova de conceito |
| Concorrer com o PEC e-SUS gratuito | Vender o que o PEC não entrega: nuvem centralizada, gestão, integrações, migração sem perda, suporte |
| Migração depende do fornecedor anterior | A proposta exige que o cliente garanta o acesso aos dados antigos; importadores testados com dados sintéticos no formato do sistema de origem, e a migração real conferida por relatório de conciliação (D30) |
| Escopo grande demais para uma pessoa | Fase 3 só com equipe; até lá, recusar customizações fora do roadmap |
| UBS rural com internet instável | Tela da UBS só online; a queda de internet é coberta por registro tardio de até 7 dias; offline só no app do ACS |
| Responsabilidade por falha em sistema clínico | Termos de uso, SLA claro, seguro de responsabilidade civil profissional |

### Decisões em aberto

- Offline (decidido): a tela da UBS funciona só online. Atendimento feito durante uma queda de internet é lançado depois como registro tardio, em até 7 dias. O modo offline fica só no app do ACS.
- O app do ACS será PWA ou nativo (React Native)?
- Prisma ou Drizzle (escolher no primeiro protótipo)
- Nome do produto e domínio

### Próximos passos

- [ ] Ler o contrato de trabalho e tirar dúvidas sobre não concorrência e propriedade intelectual
- [ ] Baixar o layout LEDI vigente, o manual SBIS 5.2 e os perfis FHIR da RNDS
- [ ] Criar o monorepo com docker-compose (PostgreSQL, Keycloak, Redis)
- [ ] Fase 0: tenant, RLS, login com MFA, `log_acesso` e testes de isolamento
- [ ] Protótipo navegável da agenda e do atendimento da clínica
- [ ] Validar o protótipo com dois ou três médicos de clínica e uma recepcionista

* [ ] Estudar o esquema do banco do PEC e-SUS para o primeiro importador

## Fontes

- [Certificado SBIS S-RES nº 203 (manual 2021, v5.2, categoria PEP)](https://sbis.org.br/wp-content/uploads/2026/08/Certificado_SBIS_SRES_203_PRONTU.pdf)
- [RNDS — estrutura do projeto e padrão FHIR (Ministério da Saúde)](https://www.gov.br/saude/pt-br/composicao/seidigi/rnds/estrutura-do-projeto)
- [RNDS — APIs via Portal de Serviços do DATASUS (SES Goiás)](https://goias.gov.br/saude/estrutura-da-rnds/)
- [Apresentação e-SUS APS: modelo de informação em Thrift (COSEMS-SC)](https://cosemssc.org.br/wp-content/uploads/2021/09/Apresentacao_eSUSAPS_20210922.pdf)
