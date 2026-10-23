# Documentos clínicos

> **Status:** desenho de produto para a Fase 1. Ler antes de implementar qualquer documento.
> Prioridade de produto, nesta ordem: **simples, bonito, fácil de imprimir.**
> Documento é onde a implantação mais sofre crítica do profissional de saúde. Se o documento for ruim, o sistema inteiro é ruim aos olhos de quem usa.

## 1. Princípio

O documento sai do atendimento já preenchido. O profissional só escreve o que é clínico e só ele sabe. Tudo o que o sistema já conhece (paciente, profissional, instituição, medicamentos em uso, problemas ativos, exames recentes) entra sozinho.

Todo documento é um registro clínico:
- imutável (correção = novo documento com `substitui_id`; cancelamento exige motivo);
- assinado (ICP-Brasil quando houver certificado; senão, espaço para assinatura e carimbo);
- com conteúdo estruturado por tipo, e não só texto livre;
- exportável em FHIR (Composition / DocumentReference).

Os layouts são desenhados do zero (regra 11). Onde existe layout oficial, segue-se a especificação oficial, não a tela de outro sistema.

## 2. Inventário

Os documentos caem em três classes, e cada classe tem um tratamento diferente.

### Classe A — layout nosso

O UNSUS desenha. É aqui que "simples, bonito, fácil de imprimir" faz diferença.

| Documento | Nível | Observação |
| --- | --- | --- |
| Receita simples | Todos | Prioridade 1 |
| Receita de controle especial (2 vias) | Todos | Lista C1 e afins, Portaria SVS/MS 344/1998 |
| Receita de antimicrobiano (2 vias) | Todos | Validade e retenção conforme RDC Anvisa vigente |
| Solicitação de exames | Todos | Prioridade 1. Uma folha por destino |
| Encaminhamento externo (referência) | Todos | Prioridade 1 |
| Contrarreferência | Especializada, hospitalar | Resposta do especialista à origem |
| Encaminhamento interno | APS, especializada | Para outro profissional da mesma unidade |
| Atestado médico (afastamento) | Todos | CID só com autorização do paciente |
| Declaração de comparecimento | Todos | Do paciente e do acompanhante |
| Atestado de aptidão (escola, atividade física, trabalho) | APS, clínica | |
| Relatório médico | Todos | Texto livre com cabeçalho e dados preenchidos |
| Laudo | Especializada, hospitalar | Com resultado estruturado quando houver |
| Orientações ao paciente | Todos | Linguagem simples, com pictogramas de horário |
| Plano de cuidado / PTS | APS, CAPS | |
| Termo de consentimento | Todos | Por procedimento |
| Termo de recusa | Todos | Recusa de procedimento ou de remoção |
| Comprovante de vacinação | APS | |
| Cartão da gestante (resumo) | APS | |
| Plano de tratamento odontológico | APS, clínica | Com odontograma |
| Sumário de alta | Hospitalar | Fase 3 |
| Boletim de atendimento de urgência | PS | Fase 3 |
| Etiquetas de coleta | Laboratório, clínica | Impressora de etiqueta |

### Classe B — layout oficial

O UNSUS preenche, mas o layout é definido pela norma. Segue a especificação, não se redesenha.

| Documento | Quem define |
| --- | --- |
| Guias TISS (consulta, SP/SADT, honorários) | ANS, padrão TISS vigente |
| Laudo de solicitação de APAC | Ministério da Saúde / SIA |
| Laudo de AIH | Ministério da Saúde / SIH |
| LME (componente especializado da assistência farmacêutica) | Ministério da Saúde |
| Ficha de notificação compulsória | SINAN |
| Laudo de TFD (tratamento fora de domicílio) | Regra estadual/municipal |

### Classe C — formulário numerado de terceiros

O papel tem numeração controlada por outro órgão. O UNSUS **registra** os dados e o número do formulário; a impressão depende da regra local.

| Documento | Controle |
| --- | --- |
| Notificação de receita A (amarela) e B (azul) | Talonário numerado pela Vigilância Sanitária |
| Declaração de óbito (DO) | Formulário numerado do Ministério da Saúde |
| Declaração de nascido vivo (DNV) | Formulário numerado do Ministério da Saúde |

Regras legais que ficam **travadas** (o tenant não desliga). Conferir a norma vigente antes de codificar e gravar a vigência junto:
- receita com nome do paciente, identificação do prescritor (nome, conselho, UF, número), data e assinatura;
- no SUS, prescrição pela Denominação Comum Brasileira (Lei 9.787/1999);
- controle especial e antimicrobiano com 2 vias e os campos exigidos pela Anvisa;
- atestado segue a resolução do CFM vigente; CID só com autorização do paciente, registrada.

## 3. Simples

- **Um clique a partir do atendimento.** O documento abre preenchido. Nada de cadastrar o paciente de novo.
- **Repetir.** "Repetir última receita" e "repetir últimos exames", com edição antes de gerar. É o que o profissional mais faz em doente crônico.
- **Kits.** Conjuntos prontos por equipe ou por profissional: "pré-natal 1º trimestre", "hipertenso anual", "pré-operatório". Um clique adiciona todos os itens.
- **Busca por nome comum.** "hemograma", "glicemia", "raio x de tórax", "amoxicilina". Sinônimos e erros de digitação aceitos. O código (SIGTAP, TUSS) é preenchido pelo sistema e nunca é exigido do profissional.
- **Posologia guiada.** Escolher "1 comprimido", "de 8 em 8 horas", "por 7 dias" em vez de digitar. O texto final sai em linguagem clara. Texto livre continua possível.
- **Avisos no lugar certo.** Alergia registrada, interação grave e dose fora do usual aparecem na hora de incluir o item, sem travar.
- **Tudo do atendimento num botão.** "Imprimir documentos" gera receita, exames e encaminhamento juntos, na ordem certa.
- **Fila de assinatura.** O profissional gera ao longo do turno e assina em lote, com uma única autenticação do certificado em nuvem.

## 4. Bonito

- **Hierarquia clara.** Nome do paciente em destaque; itens numerados; o que o paciente precisa fazer em letra legível.
- **Sem cara de formulário.** Nada de grade de caixas e linhas em toda a página. Cabeçalho discreto, muito espaço em branco, uma família tipográfica.
- **Linguagem do paciente.** "1 comprimido de 8 em 8 horas, por 7 dias" e não "1 cp VO 8/8h 7d". Opção de pictogramas de manhã, tarde e noite para quem tem dificuldade de leitura.
- **Identidade da instituição.** Logo e nome da instituição no cabeçalho; o UNSUS aparece só no rodapé, pequeno.
- **Agrupamento.** Receita agrupada por via (uso oral, uso tópico, uso inalatório). Exames agrupados por destino.

## 5. Fácil de imprimir

- **Preto e branco por padrão.** Sem fundo colorido, sem faixa cheia. Precisa sair bem em impressora laser velha com toner em economia.
- **Cabe numa página.** Se não couber, quebra em ponto lógico e repete o cabeçalho com "folha 2 de 2".
- **Tamanhos.** A4 e A5. Documentos de 2 vias saem como duas A5 numa A4, com "1ª via" e "2ª via" marcadas, para economizar papel.
- **Uma folha por destino.** Exames de laboratório numa folha, imagem em outra, porque vão para lugares diferentes.
- **PDF pronto.** O sistema gera o PDF com margens corretas. O profissional não configura margem, cabeçalho ou rodapé do navegador.
- **Validação.** QR code e código curto para a farmácia, o laboratório ou o especialista conferirem a autenticidade.
- **Reimpressão marcada.** Segunda impressão sai com "2ª via — reimpressão em DD/MM/AAAA".
- **Sem impressora.** Envio por link ou QR para o paciente (WhatsApp, e-mail), com o mesmo PDF.
- **Assinatura manual.** Sem certificado digital, o rodapé reserva espaço para assinatura e carimbo.

## 6. Os três primeiros

### Receita

- Tamanho: A5 (simples) ou duas A5 numa A4 (2 vias).
- Cabeçalho: instituição, endereço, telefone, CNES (pequeno).
- Paciente: nome em destaque; endereço quando a regra exigir (controle especial).
- Corpo: itens agrupados por via. Cada item: nome (DCB + concentração + forma) em negrito, quantidade total à direita, posologia em linguagem clara na linha de baixo.
- Validade, quando a regra exigir (ex.: antimicrobiano).
- Rodapé: data, nome do profissional, conselho/UF/número, assinatura digital (selo + QR) ou espaço para assinatura e carimbo.
- Efeito no prontuário: cada item alimenta "medicamentos em uso" do paciente.

### Solicitação de exames

- Uma folha por destino (laboratório, imagem, outros), gerada automaticamente.
- Itens: nome comum do exame em destaque, código pequeno ao lado.
- Indicação clínica (hipótese ou CID) quando a regra do destino exigir; urgência marcada quando houver.
- Orientações de preparo (jejum, bexiga cheia) numa folha separada para o paciente, gerada junto.
- Se `fonte_pagamento = convenio`, gera a guia TISS SP/SADT (classe B) no lugar ou junto, conforme o convênio.

### Encaminhamento externo

- Para: especialidade e, se conhecido, o serviço.
- Prioridade (classificação de risco para a regulação), com cor também em texto ("Prioridade: alta"), para funcionar em preto e branco.
- Pré-preenchido do prontuário: problemas ativos, medicamentos em uso, alergias, últimos exames com data e resultado.
- O profissional escreve só: motivo, resumo do caso e **a pergunta ao especialista**.
- Campo para o número de protocolo da regulação (integração com SISREG/CROSS fica para depois).
- Espaço de contrarreferência no próprio documento. No futuro, um link/QR para o especialista responder digitalmente, e a resposta volta ao prontuário de origem.

## 7. Critérios de aceite

- Repetir uma receita de 3 itens em até 3 cliques.
- Gerar receita, exames e encaminhamento de um atendimento e imprimir tudo com 1 clique.
- Todo documento de classe A cabe numa página no caso comum e sai legível em impressora laser preto e branco.
- Nenhum código (SIGTAP, TUSS, CID) exigido do profissional para gerar o documento.
- Validação com profissionais reais antes de fechar o layout (protótipo impresso em papel).

## 8. Fora de escopo agora

- Integração SNCR (receita digital de controle especial): o modelo nasce preparado, a integração entra depois.
- Integração com regulação (SISREG/CROSS).
- Documentos de Fase 3 (sumário de alta, boletim de urgência, prescrição hospitalar).

## 9. Perguntas em aberto

- Lista das reclamações mais comuns de profissionais sobre documentos, para virar critério de aceite (Eric).
- Provedores de certificado em nuvem a suportar primeiro.
- Base de medicamentos e de interações (fonte aberta e licença).
