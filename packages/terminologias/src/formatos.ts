// Formatos dos arquivos oficiais de cada terminologia. Cada leitor devolve
// os itens (código e descrição) de uma versão completa da tabela.
// Os layouts foram escritos a partir da documentação conhecida; confira com
// o arquivo real quando ele for colocado em data/terminologias/.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { lerCsv, lerLarguraFixa, lerLayout } from './leitura.js';

export type Sistema = 'CID10' | 'CIAP2' | 'CBO' | 'SIGTAP';

export interface Item {
  codigo: string;
  descricao: string;
}

export interface Versao {
  itens: Item[];
  /** Quando o próprio arquivo diz a vigência (SIGTAP: competência AAAAMM) */
  vigenteDe?: string;
}

function exigirColunas(linhas: Record<string, string>[], colunas: string[], arquivo: string) {
  const primeira = linhas[0];
  const faltando = primeira ? colunas.filter((c) => !(c in primeira)) : colunas;
  if (faltando.length) throw new Error(`${path.basename(arquivo)}: faltam as colunas ${faltando.join(', ')}`);
}

/**
 * CID-10 do DATASUS: CID-10-CATEGORIAS.CSV (CAT;...;DESCRICAO) e
 * CID-10-SUBCATEGORIAS.CSV (SUBCAT;...;DESCRICAO), separados por ";".
 * Os dois vão na mesma carga. Código sem ponto e em maiúsculas (A000).
 */
export function lerCid10(arquivos: string[]): Versao {
  const itens: Item[] = [];
  for (const arquivo of arquivos) {
    const linhas = lerCsv(arquivo);
    const coluna = linhas[0] && 'SUBCAT' in linhas[0] ? 'SUBCAT' : 'CAT';
    exigirColunas(linhas, [coluna, 'DESCRICAO'], arquivo);
    for (const l of linhas) itens.push({ codigo: l[coluna]!.replace('.', '').toUpperCase(), descricao: l.DESCRICAO! });
  }
  return { itens };
}

/** CBO 2002 do MTE: "CBO2002 - Ocupacao.csv", CODIGO;TITULO. Código com 6 dígitos. */
export function lerCbo(arquivos: string[]): Versao {
  const itens: Item[] = [];
  for (const arquivo of arquivos) {
    const linhas = lerCsv(arquivo);
    exigirColunas(linhas, ['CODIGO', 'TITULO'], arquivo);
    for (const l of linhas) itens.push({ codigo: l.CODIGO!.replace(/\D/g, ''), descricao: l.TITULO! });
  }
  return { itens };
}

/**
 * CIAP-2: não há um arquivo oficial único; use um CSV CODIGO;DESCRICAO
 * (ex.: A01;Dor generalizada/múltipla). Código em maiúsculas.
 */
export function lerCiap2(arquivos: string[]): Versao {
  const itens: Item[] = [];
  for (const arquivo of arquivos) {
    const linhas = lerCsv(arquivo);
    exigirColunas(linhas, ['CODIGO', 'DESCRICAO'], arquivo);
    for (const l of linhas) itens.push({ codigo: l.CODIGO!.toUpperCase(), descricao: l.DESCRICAO! });
  }
  return { itens };
}

/**
 * SIGTAP: pasta da Tabela Unificada do mês, já extraída do zip, com
 * tb_procedimento.txt (largura fixa) e tb_procedimento_layout.txt.
 * A vigência vem da competência do arquivo (DT_COMPETENCIA, AAAAMM).
 */
export function lerSigtap(pastas: string[]): Versao {
  if (pastas.length !== 1) throw new Error('SIGTAP: informe uma pasta, a da competência');
  const pasta = pastas[0]!;
  const dados = path.join(pasta, 'tb_procedimento.txt');
  const layout = path.join(pasta, 'tb_procedimento_layout.txt');
  for (const f of [dados, layout]) if (!existsSync(f)) throw new Error(`SIGTAP: não achei ${f}`);

  const colunas = lerLayout(layout);
  const nomes = colunas.map((c) => c.nome);
  for (const c of ['CO_PROCEDIMENTO', 'NO_PROCEDIMENTO', 'DT_COMPETENCIA']) {
    if (!nomes.includes(c)) throw new Error(`SIGTAP: o layout não tem a coluna ${c}`);
  }
  const linhas = lerLarguraFixa(dados, colunas);
  const competencias = new Set(linhas.map((l) => l.DT_COMPETENCIA));
  if (competencias.size !== 1) throw new Error(`SIGTAP: o arquivo mistura competências (${[...competencias].join(', ')})`);
  const [competencia] = competencias;
  if (!/^\d{6}$/.test(competencia ?? '')) throw new Error(`SIGTAP: competência inválida: ${competencia}`);

  return {
    itens: linhas.map((l) => ({ codigo: l.CO_PROCEDIMENTO!, descricao: l.NO_PROCEDIMENTO! })),
    vigenteDe: `${competencia!.slice(0, 4)}-${competencia!.slice(4, 6)}-01`,
  };
}

export const leitores: Record<Sistema, (arquivos: string[]) => Versao> = {
  CID10: lerCid10,
  CIAP2: lerCiap2,
  CBO: lerCbo,
  SIGTAP: lerSigtap,
};
