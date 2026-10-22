# UNSUS — Produção e indicadores

Oct 21, 2026 · @Eric

## Por que importa

O dinheiro federal que chega ao município depende do que foi **registrado, aceito e contado**, e não do que foi feito. Um atendimento sem assinatura, um CBO errado ou um cadastro vencido é verba perdida. Por isso a UNSUS precisa mostrar ao gestor, de relance, onde a produção está escapando e o que fazer.

| Nível | O que vira verba | Onde a produção se perde |
| --- | --- | --- |
| Atenção Primária | Cofinanciamento por equipe: componente fixo, vínculo e acompanhamento territorial, e qualidade (indicadores C1 a C7) | Cadastro incompleto ou vencido, atendimento não finalizado, registro que não conta para o indicador |
| Atenção Especializada | Produção MAC no teto e o programa Agora Tem Especialistas, pago por produção via FAEC | APAC sem autorização, atributo ou habilitação errados, CPF ausente |
| Hospitalar | AIH e o cumprimento das metas do contrato com o gestor | Sub-registro, glosa, produção no sistema diferente do contrato |

## Atenção Primária

O cofinanciamento federal da APS (Portaria GM/MS 3.493/2024) paga cada equipe eSF e eAP por três componentes mensais. Dois deles dependem de dados que o sistema registra: o vínculo e acompanhamento territorial, e a qualidade. Pelo [FAQ do Ministério da Saúde](https://www.gov.br/saude/pt-br/composicao/saps/esf/faq-novo-modelo-de-cofinanciamento-federal-da-aps):

| Componente | Como é medido | O que o sistema precisa garantir |
| --- | --- | --- |
| Fixo | Estrato do município no Índice de Equidade e Dimensionamento | Equipe cadastrada e homologada no SCNES |
| Vínculo e acompanhamento territorial | Cadastro (30%) e acompanhamento (70%). Cadastro atualizado = revisado nos últimos 24 meses e válido no SISAB. Acompanhada = mais de um contato em 12 meses, sendo ao menos um atendimento | Alertar cadastro vencendo; mostrar quem não teve contato no ano |
| Qualidade | Resultado nos indicadores pactuados (C1 a C7) | Cada registro feito do jeito que o indicador conta |

A equipe eSF classificada como ótima no vínculo recebe R$ 8.000 por mês nesse componente. A diferença entre ótimo e regular é dinheiro que o município deixa de receber todo mês.

### Indicadores de qualidade das equipes eSF e eAP

Resumo do [guia de bolso dos indicadores C1 a C7 (LabInova APS/Fiocruz)](https://labinovaapsfiocruz.com.br/portal/Guia_02.html):

| Indicador | O que mede | O que faz o registro não contar |
| --- | --- | --- |
| C1 · Mais acesso | Atendimentos programados sobre o total (programados + espontâneos) | Tipo de atendimento não marcado; registro não finalizado |
| C2 · Desenvolvimento infantil | Criança até 2 anos: 1ª consulta até 30 dias, 9 consultas, 9 pesos e alturas, 2 visitas do ACS, vacinas completas | Peso e altura em dias diferentes; falta uma dose |
| C3 · Gestante e puérpera | 11 critérios: 1ª consulta até 12 semanas, 7 consultas, 7 aferições de PA, testes no 1º e 3º trimestres, dTpa, consulta puerperal, saúde bucal | CID ou CIAP de gestação não ativo no prontuário |
| C4 · Diabetes | Consulta e PA em 6 meses; peso, altura, 2 visitas do ACS, hemoglobina glicada e avaliação dos pés em 12 meses | Hemoglobina glicada pedida por enfermeiro (não habilitado no SIGTAP); CID E12 não conta |
| C5 · Hipertensão | Consulta e PA em 6 meses; peso, altura e 2 visitas do ACS em 12 meses | CID ou CIAP de hipertensão não ativo |
| C6 · Pessoa idosa | 60+: consulta, 2 pesos e alturas em datas diferentes, 2 visitas do ACS e vacina de influenza em 12 meses | Peso sem altura no mesmo registro |
| C7 · Prevenção do câncer | Preventivo de 25 a 64 anos (36 meses), HPV de 9 a 14, saúde sexual e reprodutiva, mamografia de 50 a 69 (24 meses) | Mamografia pedida por enfermeiro (não habilitado) |

Padrão que se repete: **o atendimento aconteceu, mas o registro não conta**. Faltou um campo, o CBO não é habilitado, o CID não estava ativo ou o registro não foi finalizado. É exatamente isso que a pré-crítica e o painel pegam. As regras de cada indicador mudam por nota técnica, então entram como dado com vigência.

## Atenção Especializada

Na especializada, a verba vem de produção: BPA e APAC dentro do teto MAC e, fora dele, o programa **Agora Tem Especialistas**, que substituiu o Mais Acesso a Especialistas (Portaria GM/MS 7.266/2025). Ele paga as Ofertas de Cuidados Integrados (OCI) e as cirurgias eletivas pelo FAEC, ou seja, cada registro aceito é dinheiro novo. Pela [apresentação do COSEMS-SP de 2026](https://www.cosemssp.org.br/wp-content/uploads/2026/05/Katia-Vital-Navarro-Watanabe.pdf):

| Regra da OCI | O que o sistema confere antes do envio |
| --- | --- |
| Registro em APAC com quinto dígito 7 | Número da APAC no formato do componente |
| Atributo complementar 053 no SIGTAP | Procedimento elegível para OCI |
| Habilitação 38.01 no CNES | Estabelecimento habilitado |
| Procedimentos principais e secundários programados na FPO (aba FAEC) | Programação feita |
| CPF obrigatório (CNS só para indígenas) | CPF válido no cadastro |
| Número de autorização do gestor | Autorização presente, salvo na modalidade suspensa |

A fonte oficial da produção do programa passa a ser a **RNDS**, com o CMD (Conjunto Mínimo de Dados) substituindo aos poucos o SIA e o SIH. Isso reforça a decisão de nascer integrado à RNDS. As regras de conclusão de cada OCI estão na Portaria SAES/MS 3.200/2025 e devem entrar como regra com vigência.

## Hospitalar

No hospital contratualizado, como uma Santa Casa, o repasse depende de cumprir as metas quantitativas e qualitativas do plano operativo. Essas metas são comparadas com a produção registrada no SIH e no SIA, e não com o que o hospital diz ter feito. Pelo [material do COSEMS-SP sobre contratualização](http://www.cosemssp.org.br/downloads/Cursos/Contratualizacao-Elaine-06-03.pdf):

- Os repasses ficam vinculados ao desempenho nas metas pactuadas, com parcelas fixas e variáveis.
- Uma comissão de acompanhamento compara a meta física do sistema de informação com a meta do contrato.
- Sub-registro, falha de informação e glosa aparecem como causas da diferença entre o contratado e o registrado.

Para o sistema, isso vira um painel de **meta × produção registrada**, por linha do plano operativo, mostrando quanto falta e o que está parado sem faturar: AIH aberta, prontuário sem alta registrada, procedimento sem laudo.

Ponto em aberto: os percentuais e faixas de cumprimento estão na Portaria de Consolidação nº 2/2017 e em cada contrato. Eles entram na Fase 3 como configuração por contrato.

## Conferência de produção

Toda produção perdida cai numa de seis causas. O sistema detecta cada uma automaticamente e diz o motivo, quem resolve e como.

| Causa | Exemplo | Quem resolve |
| --- | --- | --- |
| 1. Não registrada | Atendimento iniciado e não finalizado; registro sem assinatura | O próprio profissional |
| 2. Registrada, mas inválida | CBO não habilitado para o procedimento; CID incompatível; idade ou sexo fora da regra | Profissional, com orientação |
| 3. Problema de cadastro | Cadastro individual vencido (mais de 24 meses), sem CPF, sem domicílio | Recepção ou ACS |
| 4. Problema de CNES | Profissional sem vínculo na competência; habilitação ou serviço faltando | Responsável pelo CNES |
| 5. Não enviada ou rejeitada | Lote LEDI com erro; APAC sem autorização; glosa | Faturamento |
| 6. Oportunidade perdida | Gestante com 5 consultas e parto em 3 semanas; diabético sem hemoglobina glicada no ano; idoso sem vacina | Equipe, por busca ativa |

As causas 1 a 5 são produção feita que não está contando. A causa 6 é a mais valiosa: são pessoas que ainda dá tempo de atender para o indicador fechar. Vira uma **lista de busca ativa** por equipe e por ACS, com o que falta para cada paciente.

## O painel

O painel mostra a produção como um funil: de tudo o que deveria acontecer até o que foi aceito e vira verba. Cada degrau que perde gente tem uma causa e um responsável, e um clique leva da visão geral até o paciente.

&#91;embedded content: funil da produção · 6 etapas, 5 pontos de vazamento\]

Três cliques, do gestor até a correção:

1. **Visão geral:** cada unidade e equipe com um semáforo por indicador (C1 a C7, cadastro, acompanhamento) e o valor em risco no quadrimestre.
2. **Clicou na equipe:** as pendências agrupadas pelas seis causas, com a quantidade e o motivo. Exemplo: "12 atendimentos sem finalizar da Dra. Helena" ou "8 cadastros vencem este mês".
3. **Clicou na causa:** a lista de pacientes ou registros com a ação de cada um. Exemplo: "Maria, gestante, 31 semanas: falta teste rápido do 3º trimestre". Ali mesmo dá para mandar a lista ao profissional ou ao ACS.

O painel usa as mesmas regras da pré-crítica do documento de backoffice. Quando o Ministério muda um indicador, entra uma regra nova com vigência, sem versão nova do sistema. A próxima etapa é desenhar essa tela no protótipo para validar com gestores.

## Fontes

As regras mudam por portaria. Antes de codificar cada regra, confira a versão vigente na fonte oficial e grave a vigência junto.

- [Ministério da Saúde: perguntas frequentes sobre o novo modelo de cofinanciamento federal da APS](https://www.gov.br/saude/pt-br/composicao/saps/esf/faq-novo-modelo-de-cofinanciamento-federal-da-aps)
- [LabInova APS/Fiocruz: guia dos indicadores de qualidade](https://labinovaapsfiocruz.com.br/portal/Guia_02.html)
- [COSEMS-SP: apresentação sobre o Agora Tem Especialistas e as OCI (2026)](https://www.cosemssp.org.br/wp-content/uploads/2026/05/Katia-Vital-Navarro-Watanabe.pdf)
- [COSEMS-SP: contratualização hospitalar](http://www.cosemssp.org.br/downloads/Cursos/Contratualizacao-Elaine-06-03.pdf)

Para confirmar com um faturista: as regras de OCI por estado e as metas de cada contrato hospitalar. Essas variam por contrato e não estão numa fonte nacional.
