# UNSUS Resgate — conceito para desenvolvimento futuro

> Status: **ideia / backlog**, não implementar nesta etapa. Documento de concepção para discussão com o proprietário e Claude Code. Registrado em 12/11/2026.

## Visão de produto
Módulo do UNSUS para oferecer a Secretarias Municipais de Saúde e consórcios uma solução de gestão do SAMU, tendo como diferencial um **tablet embarcado na ambulância** integrado a uma plataforma de ocorrências, prontuário e indicadores. O cliente pagante é o gestor público, **não o paciente**.

## Fluxo operacional
1. Central recebe chamado e despacha viatura, mantendo a regulação médica e os sistemas oficiais existentes.
2. Tablet acompanha identificação da ocorrência, equipe, status da viatura e geolocalização em serviço (saída, trajeto, chegada, transporte, entrega, retorno e disponibilidade).
3. Uma **ocorrência compartilhada permanece aberta** durante o socorro; registros clínicos pertencem a profissionais individualmente autenticados e autorizados.
4. Cada executor documenta seus próprios procedimentos e evolução quando clinicamente seguro, inclusive posteriormente. Não obrigar digitação durante intervenções críticas.
5. Hospital recebe o paciente, abre atendimento próprio e registra transferência assistencial. O SAMU pode concluir documentação tardia referente a atos que efetivamente praticou **antes da transferência**, com trilha de auditoria.
6. Encerramento operacional da viatura é independente do fechamento documental e não deve impedir novo despacho.

## Autoria, cronologia e vínculo assistencial
- Uma jornada do paciente pode conter **ocorrência SAMU e atendimento hospitalar independentes, mas vinculados** por evento/identificador de transferência.
- O vínculo pode ser estabelecido depois quando identidade ou número do atendimento hospitalar forem inicialmente desconhecidos; nunca associar apenas por CPF/CNS sem validação.
- Cada ato deve guardar: ID da ocorrência, ID do paciente quando conhecido, ID da transferência e do atendimento destino quando conhecido, executor, autor do registro, função/conselho, tipo de procedimento, horário da execução, horário do lançamento, horário da assinatura, motivo de lançamento tardio, origem e trilha de alterações.
- **Horários sobrepostos entre SAMU e hospital não constituem por si só irregularidade**. A LGPD não exige bloquear todo registro simultâneo. Proibir edição cruzada entre serviços e novos atos indevidos após a transferência; permitir complementação tardia auditável do atendimento de origem.
- Registros assinados não devem ser sobrescritos silenciosamente; correções por adendo/versionamento conforme regras profissionais e legais.

## Equipamentos e usabilidade
- Proposta inicial: **um tablet por ambulância** para operação/GPS, com acesso individual seguro aos registros clínicos; avaliar dispositivos individuais opcionais conforme teste de campo.
- Credenciais nunca compartilhadas; sessão curta, troca rápida de usuário e acesso por perfil.
- Offline-first, sincronização com resolução de conflitos, registro de precisão/perda de sinal GPS, proteção de dados em repouso e em trânsito.
- Botões grandes, mínimo de digitação, registro posterior permitido e validação por profissional responsável.

## Painel para a Secretaria
Tempos de despacho e resposta; trajetos e quilometragem; disponibilidade de viaturas; procedimentos, medicamentos e materiais documentados; transferências; completude dos registros; custos operacionais e indicadores de qualidade. Diferenciar **custo/produção documentada** de faturamento ou repasse SUS: nenhum procedimento deve ser presumido como pagamento adicional.

## Confirmação do paciente
Feedback opcional e privado após atendimento, quando possível, inclusive por responsável verificado. Não exigir confirmação para socorro ou fechamento; ausência de resposta não significa fraude. Divergências seguem para auditoria, sem alterar automaticamente o prontuário.

## Cuidados e validações antes de construir
- Validar atribuições profissionais, protocolos do SAMU, normas de documentação e assinatura, LGPD, bases legais, minimização, segurança e regras de interoperabilidade.
- Entrevistar central de regulação, técnicos, enfermeiros, médicos, condutores, hospitais e gestores municipais.
- Prototipar fluxo com 1–2 ambulâncias, sem substituir a central de regulação.
- Definir identificadores, modelo de eventos e estados operacionais/documentais; testar uso offline e transferência entre instituições.
- Estudar contratação pública e financiamento do SAMU sem prometer cobrança por procedimento.

## Colaboração com Claude Code
Este arquivo registra **apenas planejamento futuro**, sem implementação. Claude Code deve considerar este conceito nas discussões futuras e seguir o protocolo de `docs/colaboracao-ias.md`. Toda alteração futura deve ser documentada e comunicada via branch/PR; não mesclar sem aprovação do proprietário.
