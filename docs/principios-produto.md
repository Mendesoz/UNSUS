# Princípios de produto

Princípios de UI e UX que valem para **toda tela clínica**. São obrigatórios: uma tela nova, ou uma mudança de tela, é conferida contra cada um antes do PR. Se um princípio não couber num caso, a exceção vira decisão no `docs/decisoes.md`.

O contexto está em [`docs/producao-indicadores.md`](producao-indicadores.md). No SUS, a verba depende do que foi registrado, aceito e contado (regra 12 do `CLAUDE.md`). Estes princípios dizem como chegar lá sem jogar o peso no profissional.

## 1. O profissional registra o cuidado, e o sistema transforma em produção

O profissional descreve o que fez com o paciente. Traduzir isso em código, procedimento e indicador é trabalho do sistema. **Tudo o que dá para deduzir é deduzido**, e ninguém digita de novo o que o sistema já sabe.

| O profissional faz | O sistema deduz |
| --- | --- |
| Registra uma aferição nos sinais vitais | O procedimento SIGTAP correspondente |
| Atende um paciente que veio pela agenda | O tipo de atendimento do LEDI. A porta de entrada preenche o padrão, e o profissional pode corrigir (D18) |
| Atende com a sua lotação | O CBO, o CNES e a equipe |
| Escolhe um problema | O CID-10 ou a CIAP-2 ativo no prontuário (D19) |
| Pede um exame | O código do exame, conferido contra o CBO de quem pediu |

## 2. Pedir só o que falta, só daquele paciente, na hora certa

- **Só o que falta:** a tela não mostra uma lista genérica de campos. Ela mostra o que falta para o registro deste paciente contar.
- **Só daquele paciente:** nada de pendência de outros pacientes, nem números da equipe, no meio do atendimento.
- **Na hora certa:** o pedido aparece no momento do cuidado em que faz sentido. Não aparece antes, nem depois que o paciente saiu.
- **Na linguagem clínica:** a tela diz "teste rápido do 3º trimestre", e nunca a linguagem da gestão, como "C3, critério 7".
- **Nunca com valor em dinheiro:** a tela clínica não mostra quanto um registro vale. A decisão clínica não é guiada por verba.

## 3. Dividir o trabalho, para a tela do médico ficar curta

Cada parte do registro é feita por quem está mais perto dela:

| Quem | O que registra |
| --- | --- |
| Triagem e enfermagem | Sinais vitais, medições e vacinas |
| Recepção | Cadastro, CPF e revisão cadastral |
| ACS | Busca ativa no território |
| Médico | O que só ele pode registrar: avaliação, conduta, problema, prescrição e pedido de exame |

A tela do médico **não repete** o que outro perfil já registrou: ela mostra, e ele confirma se precisar.

## 4. Pré-crítica em duas camadas ao finalizar

Quando o profissional finaliza o atendimento, o sistema confere o registro em duas camadas:

| Camada | O que entra nela | Efeito |
| --- | --- | --- |
| **Trava** | Só o que invalida o registro **por lei**, como a falta de assinatura | Não finaliza até corrigir |
| **Aviso** | O que faz a produção não contar (campo faltando, CID incompatível, cadastro vencido...) | Mostra a correção, que se faz **em um clique** |

- O profissional **pode finalizar mesmo com aviso**.
- O aviso ignorado não some: ele vira pendência no painel da gestão, com a causa e quem resolve (as seis causas da conferência de produção).
- As regras das duas camadas são dado com vigência, e não código (regra 12). São as mesmas regras do painel.

## 5. Cada perfil vê a sua tela

| Perfil | A tela mostra |
| --- | --- |
| Profissional | O paciente, os cuidados pendentes dele e o finalizar |
| Recepção | A fila e o cadastro |
| ACS | A busca ativa |
| Gestão | O painel de produção |

Uma tela não mistura o trabalho de dois perfis.

## 6. Medidas de sucesso, sempre juntas

| Medida | Direção |
| --- | --- |
| Tempo para finalizar um atendimento | **Cair** |
| Parcela da produção aceita | **Subir** |

As duas são medidas juntas. Uma tela que acelera o atendimento e perde produção falhou. Uma tela que aumenta a produção e alonga o atendimento também falhou.
