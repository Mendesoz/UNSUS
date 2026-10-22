# UNSUS — Regras de backoffice

Oct 20, 2026 · @Eric

## Mapa

A clínica (Fase 1) enfrenta três regras externas: receita eletrônica de controlados, TISS e a nota fiscal da reforma tributária. As regras pesadas do SUS (SIGTAP, CNES, BNAFAR) chegam com o município, na Fase 2. Cada regra vem de um órgão, muda por conta própria e tem que ser tratada como dado com vigência, e não escrita no código.

| Módulo | Regra que o sistema precisa cumprir | Quem define | Fase |
| --- | --- | --- | --- |
| Prescrição | Receitas de controlados e antimicrobianos eletrônicas com numeração do SNCR e assinatura adequada | Anvisa (RDC 1.000/2025) | 1 |
| Faturamento convênio | Guias e lotes no Padrão TISS, códigos TUSS | ANS | 1 |
| Financeiro | NFS-e com campos de IBS e CBS | Receita Federal, Comitê Gestor do IBS, município (LC 214/2025) | 1 |
| Faturamento SUS | Procedimento válido no SIGTAP e compatível com CBO, CID, idade, sexo, serviço e habilitação | Ministério da Saúde | 2 e 3 |
| Cadastro | Produção bate com o CNES: estabelecimento, profissional, CBO, carga horária, serviço | Ministério da Saúde | 2 |
| Atenção Básica | Fichas LEDI enviadas ao SISAB | Ministério da Saúde | 2 |
| Farmácia e estoque SUS | Envio diário de estoque e saídas à BNAFAR | Ministério da Saúde (Portaria GM/MS 5.713/2024) | 2 |
| Farmácia com controlados | Escrituração no SNGPC, quando o estabelecimento for obrigado | Anvisa | 3 |
| Faturamento hospitalar | AIH no SIH, BPA e APAC no SIA | Ministério da Saúde | 3 |

## Faturamento SUS

Cada procedimento faturado ao SUS precisa existir na Tabela SIGTAP da competência e passar em todas as compatibilidades dela. Se falhar em qualquer uma, a produção é glosada. O SIGTAP muda todo mês, então o sistema guarda cada atributo com vigência.

Atributos de cada procedimento que o sistema precisa carregar e checar, conforme a [nota técnica do SIGTAP](https://www.saude.sc.gov.br/edocman/legislacao/legislacao-geral/notas-tecnicas/nota_tecnica_cgsi_sigtap_2018_01.pdf):

| Atributo | O que o sistema confere antes de faturar |
| --- | --- |
| Instrumento de registro | Se o procedimento vai em BPA consolidado, BPA individualizado, APAC ou AIH |
| Modalidade e complexidade | Ambulatorial ou hospitalar; atenção básica, média ou alta complexidade |
| Financiamento | PAB, MAC, FAEC, assistência farmacêutica |
| CBO | O CBO do profissional que fez está entre os permitidos |
| CID | O CID registrado está entre os aceitos para aquele procedimento |
| Idade e sexo | O paciente está na faixa e no sexo permitidos |
| Quantidade máxima | A quantidade não passa do limite por paciente ou por registro |
| Serviço e classificação | O estabelecimento tem no CNES o serviço exigido (ex.: 125-001) |
| Habilitação | O estabelecimento tem a habilitação exigida (ex.: UNACON) |
| Atributos complementares | Ex.: exige CNS do paciente, admite APAC de continuidade |
| Compatibilidades | Quais procedimentos podem ou não ser registrados juntos para o mesmo paciente |
| Valores | SA (ambulatorial), SH (hospitalar) e SP (profissional) |

Instrumentos de envio:

- **BPA consolidado:** contagem de procedimentos, sem identificar o paciente.
- **BPA individualizado:** um registro por paciente, com CNS e dados do atendimento.
- **APAC:** procedimentos de alta complexidade e tratamentos contínuos, com autorização prévia e validade.
- **AIH:** internação hospitalar, enviada ao SIH.
- **Atenção Básica:** não usa BPA para a produção da APS. Ela vai ao SISAB pelas fichas LEDI.

A produção é mensal, por competência. Deixar de alimentar o SIA por dois meses seguidos pode bloquear repasses ao município, conforme a Portaria GM/MS 3.252/2009, citada em [instrutivo do SIA/SUS](https://www.saude.pr.gov.br/sites/default/arquivos_restritos/files/documento/2020-04/instrutivoparapreenchimentosiasus.pdf).

Ponto em aberto: o prazo máximo para apresentar produção de competências anteriores e o layout vigente do BPA precisam ser conferidos nos manuais atuais do DATASUS antes de codar.

## CNES

O SIA só aceita produção que bata com o CNES da competência. Por isso o sistema precisa conferir o cadastro antes de faturar, e não depois da glosa. Isso é a sua auditoria de vínculos e-SUS × CNES transformada em função do produto.

Causas de glosa ligadas ao CNES, segundo [material da SMS-RJ de 2025](https://saude.prefeitura.rio/wp-content/uploads/sites/47/2025/03/APRESCNES2025.pdf):

| Regra | O que o sistema confere |
| --- | --- |
| Profissional com CBO | O profissional está vinculado ao estabelecimento com o mesmo CBO usado na produção. O SIA rejeita atendimento de profissional sem CBO informado |
| Carga horária | O vínculo tem carga horária ambulatorial ou hospitalar compatível com o tipo de atendimento |
| Serviço e classificação | O serviço exigido pelo procedimento está cadastrado no estabelecimento |
| Vínculo com o SUS | Estabelecimento privado precisa ter vínculo SUS para faturar ao SUS |
| Versão do arquivo | A base exportada está na versão vigente no dia do envio |

Cada profissional pode ter até 5 CBOs no SCNES. A manutenção ainda é feita no SCNES desktop, e a consulta, no CNES web.

O que isso vira no produto:

- **Importação mensal do CNES:** estabelecimentos, equipes (INE), profissionais, vínculos, CBOs, cargas horárias, serviços e habilitações, com vigência por competência.
- **Lotação amarrada ao CNES:** o sistema só deixa um profissional atender com um CBO que exista no vínculo daquela competência.
- **Relatório de divergências:** quem atendeu sem vínculo, CBO que não bate, serviço faltando. Ele sai antes do fechamento da competência.

Ponto em aberto: regras de composição mínima das equipes (INE) e os prazos de envio da base variam por portaria e por estado. Confirme nas normas vigentes quando a Fase 2 começar.

## Convênio, particular e receita

Na clínica, três regras externas valem desde o primeiro cliente: o TISS para cobrar dos convênios, a NFS-e com os campos da reforma tributária e a receita eletrônica de controlados. A última tem prazo neste mês.

### Convênio: Padrão TISS

O TISS é o padrão obrigatório da ANS para troca de dados entre prestador e operadora: guias, lotes, demonstrativos e recursos de glosa. A [versão de julho de 2026](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-julho-2026) tem cinco componentes:

| Componente | Versão vigente | O que traz |
| --- | --- | --- |
| Organizacional | 202607 | Regras operacionais entre prestador e operadora |
| Conteúdo e Estrutura | 202511 | Os modelos das guias e mensagens |
| Representação de Conceitos (TUSS) | 202607 | Os códigos de procedimentos, materiais e medicamentos |
| Segurança e Privacidade | 202511 | Requisitos de proteção dos dados |
| Comunicação | 04.03.00 e 01.06.00 | Os esquemas XML e o envio por webservice |

A ANS publica atualizações várias vezes por ano. O módulo precisa carregar a TUSS com vigência e gerar o XML na versão que cada operadora aceita.

### Particular: NFS-e com IBS e CBS

Desde 1º/1/2026, a NFS-e deve destacar CBS e IBS por operação, conforme a LC 214/2025. Segundo a [Prefeitura de São Paulo](https://prefeitura.sp.gov.br/web/fazenda/w/nfs-e_orientacoes), 2026 é ano de teste: quem cumpre as obrigações acessórias fica dispensado de recolher os dois tributos. O leiaute novo com ISS, IBS e CBS convive com o antigo durante a transição.

Para o produto, o caminho mais simples é **não emitir nota diretamente**. Integre com um emissor de NFS-e que já acompanha cada município e cada mudança da reforma. Isso fica a confirmar com um contador antes do primeiro cliente.

### Receita eletrônica de controlados (RDC 1.000/2025)

A Anvisa criou o SNCR, que gera e controla a numeração das receitas de controlados. Pelas [perguntas e respostas da Anvisa](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/sncr/farmacias/perguntas-e-respostas-rdc-1000-2025-2a-edicao.pdf/@@display-file/file):

| Data | O que muda |
| --- | --- |
| 13/02/2026 | "Receita de Controle Especial" obrigatório no cabeçalho |
| 30/09/2026 | Notificações de receita eletrônicas passam a poder ser emitidas pelo SNCR |
| 31/10/2026 | Receitas de controle especial (RCE) e sujeitas à retenção (RET) eletrônicas exigem numeração do SNCR |

O que isso exige do módulo de prescrição:

- **Integração com o SNCR** para pedir a numeração. A farmácia não deve aceitar receita eletrônica emitida fora de um serviço integrado.
- **Assinatura conforme o tipo:** qualificada ICP-Brasil para controlados da Portaria 344/1998; avançada para RET, como antimicrobianos. A assinatura gov.br é avançada e não serve para controlados.
- **Campos obrigatórios:** endereço do prescritor ou da instituição, e CPF do paciente (ou "não possui", ou passaporte).
- **Receitas comuns** (sem controle especial) seguem fora do SNCR.

Como a Fase 1 vem depois de outubro de 2026, o módulo já nasce com a regra nova. A especificação técnica da integração está nos documentos do SNCR e no ambiente de treinamento da Anvisa.

## Farmácia e estoque

No SUS, a obrigação mais forte é a BNAFAR: os municípios precisam enviar diariamente estoque e saídas. Um sistema próprio tem que transmitir por webservice. Farmácia e almoxarifado dividem o mesmo módulo de estoque, e a farmácia é um local com regras a mais.

### BNAFAR (Portaria GM/MS 5.713/2024)

Pela [Portaria GM/MS 5.713/2024](https://saude.campinas.sp.gov.br/lista_legislacoes/legis_2024/U_PT-MS-GM-5713_091224.pdf):

- **Envio diário e obrigatório** para os entes federativos de dois modelos: posição de estoque (REPE) e saídas por movimentação, perda por validade e outras (RESMPE).
- **Escopo:** produtos da RENAME, REMUME e RESME, além dos fornecidos por demanda judicial.
- **Meio:** sistemas do Ministério (HÓRUS, que será substituído pelo e-SUS AF) ou, para sistemas próprios, o serviço web.
- **Retificação:** até o último dia do mês seguinte, pelo ente que registrou.
- **Dispensação:** terá modelo próprio, por ato específico, enviado pela RNDS.

### Controlados (SNGPC)

A Anvisa [retomou a escrituração obrigatória no SNGPC](https://ictq.com.br/varejo-farmaceutico/4380-sngpc-anvisa-define-datas-para-retomada-obrigatoria-da-escrituracao-eletronica) por região: Sudeste em 1º/9/2025, Sul e Norte em 1º/11/2025, Centro-Oeste e Nordeste em 2/1/2026. Os arquivos XML são enviados a cada 1 a 7 dias. A obrigação é de farmácias e drogarias que movimentam itens da Portaria 344/1998 e da RDC 471/2021.

Ponto em aberto: se farmácias públicas e hospitalares estão obrigadas ao SNGPC precisa ser confirmado na norma antes da Fase 3.

### Regras internas do estoque

Estas são regras de boa prática que o módulo deve trazer prontas, não exigências de órgão:

- **Lote e validade obrigatórios** em toda entrada, com saída pelo lote que vence primeiro.
- **Saldo por local** (almoxarifado central, farmácia, unidade), com transferência registrada.
- **Nenhum ajuste sem motivo:** perda, vencimento, quebra e inventário ficam com justificativa e autor.
- **Controlados com escrituração separada** e acesso restrito ao farmacêutico responsável.
- **Dispensação ligada à prescrição**, quando houver, para rastrear quem recebeu qual lote.

## Como isso entra no sistema

O sistema roda as mesmas regras que o governo e as operadoras vão rodar, só que antes do envio. Essa **pré-crítica** é o que separa um faturamento que volta glosado de um que passa de primeira, e é o argumento de venda para quem fatura.

&#91;embedded content: fluxo de faturamento · regras com vigência, pré-crítica, envio e retorno\]

Três decisões de arquitetura sustentam isso:

1. **Regra é dado, não código.** SIGTAP, TUSS, CNES e as tabelas da Anvisa entram por carga de arquivo oficial, com vigência. Quando o governo muda uma regra, roda-se uma carga nova, sem precisar de versão nova do sistema.
2. **A regra vale pela data do atendimento.** Um atendimento de setembro é criticado pela tabela de setembro, mesmo que seja faturado em outubro.
3. **Todo envio passa pelo outbox** que já está no modelo de dados, com protocolo, retorno e motivo da glosa guardados para a tela de pendências.

## Fontes

- [Padrão TISS — julho de 2026 (ANS)](https://www.gov.br/ans/pt-br/assuntos/prestadores/padrao-para-troca-de-informacao-de-saude-suplementar-2013-tiss/padrao-tiss-julho-2026)
- [Orientações sobre a NFS-e a partir de 1º/1/2026 (Prefeitura de São Paulo)](https://prefeitura.sp.gov.br/web/fazenda/w/nfs-e_orientacoes)
- [RDC 1.000/2025 — perguntas e respostas, 2ª edição (Anvisa)](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/sncr/farmacias/perguntas-e-respostas-rdc-1000-2025-2a-edicao.pdf/@@display-file/file)
- [Portaria GM/MS 5.713/2024 — BNAFAR](https://saude.campinas.sp.gov.br/lista_legislacoes/legis_2024/U_PT-MS-GM-5713_091224.pdf)
- [SNGPC: datas de retomada da escrituração (ICTQ)](https://ictq.com.br/varejo-farmaceutico/4380-sngpc-anvisa-define-datas-para-retomada-obrigatoria-da-escrituracao-eletronica)
- [Nota técnica do SIGTAP com os atributos de procedimento (SES-SC)](https://www.saude.sc.gov.br/edocman/legislacao/legislacao-geral/notas-tecnicas/nota_tecnica_cgsi_sigtap_2018_01.pdf)
- [CNES e faturamento: causas de glosa (SMS-RJ, 2025)](https://saude.prefeitura.rio/wp-content/uploads/sites/47/2025/03/APRESCNES2025.pdf)
- [Instrutivo de preenchimento do SIA/SUS (SES-PR)](https://www.saude.pr.gov.br/sites/default/arquivos_restritos/files/documento/2020-04/instrutivoparapreenchimentosiasus.pdf)

Este documento resume regras para orientar o desenvolvimento e não substitui a leitura das normas nem a orientação de um contador ou advogado.
