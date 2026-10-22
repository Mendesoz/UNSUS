# Terminologias oficiais

Coloque aqui os arquivos oficiais, baixados à mão. Eles ficam fora do git, por
tamanho e porque mudam com frequência (o SIGTAP muda todo mês). Depois de
colocar um arquivo, carregue com `make terminologia` (com o `make dev` no ar).

Cada carga é uma **versão completa** da tabela, com a data em que ela passa a
valer. Código novo abre vigência, código alterado ou removido tem a vigência
fechada na véspera, e o histórico continua consultável: um atendimento é
conferido pela tabela da data em que aconteceu. Recarregar o mesmo arquivo não
muda nada; uma versão mais antiga que a já carregada é recusada.

| Tabela | Onde baixar | Pasta | Fase |
| --- | --- | --- | --- |
| CBO | Ministério do Trabalho, [CBO → Downloads](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/cbo/servicos/downloads): arquivo **"CBO2002 - Ocupação - ARQUIVO CSV"** (`cbo2002-ocupacao.csv`) | `data/terminologias/cbo/` | 0 (lotação) |
| CID-10 | DATASUS, CID-10 em CSV (`CID10CSV.zip`, em www2.datasus.gov.br/cid10). Extraia e use `CID-10-CATEGORIAS.CSV` e `CID-10-SUBCATEGORIAS.CSV` | `data/terminologias/cid10/` | 0 |
| SIGTAP | DATASUS, SIGTAP → Tabela Unificada → download (`TabelaUnificada_AAAAMM_v….zip`, um por competência). Extraia numa pasta por competência | `data/terminologias/sigtap/AAAAMM/` | 0 (carga); uso no faturamento SUS na Fase 2 |
| CIAP-2 | Não há um CSV oficial único. Monte um `CODIGO;DESCRICAO` a partir de uma fonte com licença de uso (a CIAP-2 é da WONCA; a tradução brasileira, da SBMFC) | `data/terminologias/ciap2/` | 2. **Só depois de confirmada a licença (D20)** |

O endereço da CBO foi conferido em 21/10/2026. Os do DATASUS não abriram nessa
data (conexão recusada); confira no portal do DATASUS antes de baixar.

Registre a origem e a data de cada arquivo baixado na D20 do `docs/decisoes.md`.

## Como carregar

```
make terminologia SISTEMA=CBO    VIGENTE_DE=2026-10-01 ARQUIVOS="data/terminologias/cbo/cbo2002-ocupacao.csv"
make terminologia SISTEMA=CID10  VIGENTE_DE=2026-10-01 ARQUIVOS="data/terminologias/cid10/CID-10-CATEGORIAS.CSV data/terminologias/cid10/CID-10-SUBCATEGORIAS.CSV"
make terminologia SISTEMA=SIGTAP ARQUIVOS=data/terminologias/sigtap/202610
make terminologia SISTEMA=CIAP2  VIGENTE_DE=2026-10-01 ARQUIVOS=data/terminologias/ciap2/ciap2.csv
```

- `VIGENTE_DE` é a data em que a versão passa a valer. No SIGTAP ela sai da
  própria competência do arquivo e não precisa ser informada.
- As duas tabelas da CID-10 entram **na mesma carga**: carregar uma de cada
  vez encerraria os códigos da outra.
- Carregue as competências do SIGTAP em ordem (a mais antiga primeiro).

## Formatos esperados

Os leitores (`packages/terminologias/src/formatos.ts`) foram escritos a partir
da documentação conhecida e testados com arquivos sintéticos no mesmo formato.
Na primeira carga real, confira a mensagem de resultado: se faltar coluna, o
carregador diz qual, e nada é gravado.

| Tabela | Formato |
| --- | --- |
| CBO | CSV com `;`, Latin-1, colunas `CODIGO;TITULO`, código com 6 dígitos |
| CID-10 | CSV com `;`, Latin-1; categorias com `CAT;…;DESCRICAO`, subcategorias com `SUBCAT;…;DESCRICAO`; código sem ponto (`A000`) |
| SIGTAP | `tb_procedimento.txt` em largura fixa, Latin-1, lido pelas posições de `tb_procedimento_layout.txt` (`CO_PROCEDIMENTO`, `NO_PROCEDIMENTO`, `DT_COMPETENCIA`) |
| CIAP-2 | CSV com `;`, colunas `CODIGO;DESCRICAO`, Latin-1 ou UTF-8 com BOM |
