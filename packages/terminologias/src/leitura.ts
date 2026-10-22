// Leitura dos arquivos oficiais. Os arquivos do DATASUS e do MTE vêm em
// ISO-8859-1 (Latin-1); se o arquivo tiver BOM UTF-8, lê como UTF-8.
import { readFileSync } from 'node:fs';

export function lerTexto(caminho: string): string {
  const bytes = readFileSync(caminho);
  const temBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  return new TextDecoder(temBom ? 'utf-8' : 'latin1').decode(temBom ? bytes.subarray(3) : bytes);
}

/** Linhas não vazias, sem o \r do Windows. */
export function linhas(texto: string): string[] {
  return texto.split(/\r?\n/).filter((l) => l.trim() !== '');
}

/** Uma linha de CSV com separador e aspas duplas ("" escapa aspas dentro do campo). */
export function camposCsv(linha: string, separador: string): string[] {
  const campos: string[] = [];
  let atual = '';
  let entreAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (entreAspas) {
      if (c === '"' && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else if (c === '"') {
        entreAspas = false;
      } else {
        atual += c;
      }
    } else if (c === '"') {
      entreAspas = true;
    } else if (c === separador) {
      campos.push(atual);
      atual = '';
    } else {
      atual += c;
    }
  }
  campos.push(atual);
  return campos.map((c) => c.trim());
}

/** CSV com cabeçalho: cada linha vira um objeto pelo nome da coluna (em maiúsculas). */
export function lerCsv(caminho: string, separador = ';'): Record<string, string>[] {
  const [cabecalho, ...resto] = linhas(lerTexto(caminho));
  if (!cabecalho) return [];
  const nomes = camposCsv(cabecalho, separador).map((n) => n.toUpperCase());
  return resto.map((linha) => {
    const valores = camposCsv(linha, separador);
    return Object.fromEntries(nomes.map((n, i) => [n, valores[i] ?? '']));
  });
}

export interface ColunaFixa {
  nome: string;
  /** Posição inicial, contando de 1 */
  inicio: number;
  /** Posição final, inclusiva */
  fim: number;
}

/** Layout do SIGTAP (arquivo _layout.txt): Coluna,Tamanho,Inicio,Fim,Tipo. */
export function lerLayout(caminho: string): ColunaFixa[] {
  return lerCsv(caminho, ',').map((l) => ({
    nome: (l.COLUNA ?? '').toUpperCase(),
    inicio: Number(l.INICIO),
    fim: Number(l.FIM),
  }));
}

/** Arquivo de largura fixa, lido pelas colunas do layout. */
export function lerLarguraFixa(caminho: string, layout: ColunaFixa[]): Record<string, string>[] {
  return linhas(lerTexto(caminho)).map((linha) =>
    Object.fromEntries(layout.map((c) => [c.nome, linha.slice(c.inicio - 1, c.fim).trim()])),
  );
}
