// Carga das regras de data/regras/*.json (make regras). Uma versão já
// carregada não muda: a mudança de norma vira versão nova, e a anterior só
// pode ganhar a data de fim. Quem chama abre e fecha a transação.
import type pg from 'pg';
import { CONTEXTOS, type Contexto, mensagemClinica, type Nivel, type Severidade } from './avaliar.js';
import { type Condicao, problemasDaCondicao } from './condicao.js';

/** Uma regra como está no arquivo. */
export interface RegraArquivo {
  codigo: string;
  versao: number;
  contexto: Contexto;
  nivel: Nivel;
  severidade: Severidade;
  destino?: string | null;
  vigenteDe: string;
  vigenteAte?: string | null;
  condicao: Condicao;
  mensagem: string;
  correcao?: string | null;
}

export interface RelatorioCarga {
  novas: number;
  encerradas: number;
  inalteradas: number;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Confere todas as regras antes de tocar no banco: ou carrega tudo, ou nada. */
export function conferirRegras(lista: unknown): RegraArquivo[] {
  if (!Array.isArray(lista) || lista.length === 0) throw new Error('O arquivo precisa ter uma lista de regras');
  const problemas: string[] = [];
  const vistas = new Set<string>();
  lista.forEach((bruta: Partial<RegraArquivo>, i) => {
    const r = bruta ?? {};
    const nome = `regra ${i + 1} (${r.codigo ?? 'sem código'} v${r.versao ?? '?'})`;
    const p = (m: string) => problemas.push(`${nome}: ${m}`);
    if (typeof r.codigo !== 'string' || !/^[a-z0-9_.]+$/.test(r.codigo)) p('código em minúsculas, números, "_" e "."');
    if (!Number.isInteger(r.versao) || (r.versao ?? 0) < 1) p('versão inteira a partir de 1');
    if (!CONTEXTOS.includes(r.contexto as Contexto)) p(`contexto entre ${CONTEXTOS.join(', ')}`);
    if (!['lei', 'destino', 'padrao', 'opcional'].includes(r.nivel ?? '')) p('nível entre lei, destino, padrao e opcional');
    if (!['trava', 'aviso'].includes(r.severidade ?? '')) p('severidade trava ou aviso');
    if (r.nivel === 'lei' && r.severidade !== 'trava') p('regra de lei trava (D26)');
    if (r.nivel === 'destino' && r.severidade !== 'aviso') p('regra de destino avisa ao finalizar (D26)');
    // Só na carga, e não no banco: se a severidade virar escolha do gestor, não precisa de migração
    if ((r.nivel === 'padrao' || r.nivel === 'opcional') && r.severidade !== 'aviso') p('regra padrao ou opcional avisa (D31)');
    if (r.destino != null && typeof r.destino !== 'string') p('destino em texto ou ausente');
    if (typeof r.vigenteDe !== 'string' || !DATA.test(r.vigenteDe)) p('vigenteDe no formato AAAA-MM-DD');
    if (r.vigenteAte != null && (typeof r.vigenteAte !== 'string' || !DATA.test(r.vigenteAte) || r.vigenteAte < (r.vigenteDe ?? ''))) {
      p('vigenteAte no formato AAAA-MM-DD e não antes de vigenteDe');
    }
    problemasDaCondicao(r.condicao).forEach(p);
    if (typeof r.mensagem !== 'string' || !r.mensagem.trim()) p('mensagem obrigatória');
    else if (!mensagemClinica(r.mensagem)) p('mensagem sem valor em dinheiro e sem código de indicador (princípio 2)');
    if (r.correcao != null && (typeof r.correcao !== 'string' || !mensagemClinica(r.correcao))) {
      p('correção em texto, sem valor em dinheiro e sem código de indicador');
    }
    const chave = `${r.codigo}:${r.versao}`;
    if (vistas.has(chave)) p('versão repetida no arquivo');
    vistas.add(chave);
  });
  if (problemas.length) {
    throw new Error(`${problemas.length} problema(s), nada foi carregado: ${problemas.slice(0, 10).join('; ')}`);
  }
  return lista as RegraArquivo[];
}

interface Gravada {
  contexto: string;
  nivel: string;
  severidade: string;
  destino: string | null;
  vigente_de: string;
  vigente_ate: string | null;
  condicao: unknown;
  mensagem: string;
  correcao: string | null;
}

const mesmaRegra = (g: Gravada, r: RegraArquivo) =>
  g.contexto === r.contexto &&
  g.nivel === r.nivel &&
  g.severidade === r.severidade &&
  g.destino === (r.destino ?? null) &&
  g.vigente_de === r.vigenteDe &&
  JSON.stringify(g.condicao) === JSON.stringify(r.condicao) &&
  g.mensagem === r.mensagem &&
  g.correcao === (r.correcao ?? null);

/** Aplica as regras conferidas. Vigências sobrepostas no mesmo código o banco recusa. */
export async function aplicarCarga(cliente: pg.ClientBase, regras: RegraArquivo[]): Promise<RelatorioCarga> {
  // Uma carga por vez
  await cliente.query(`select pg_advisory_xact_lock(hashtext('regras'))`);
  const relatorio: RelatorioCarga = { novas: 0, encerradas: 0, inalteradas: 0 };
  for (const r of regras) {
    const { rows: [gravada] } = await cliente.query<Gravada>(
      `select contexto, nivel, severidade, destino, vigente_de::text, vigente_ate::text, condicao, mensagem, correcao
         from regra where codigo = $1 and versao = $2`,
      [r.codigo, r.versao],
    );
    if (!gravada) {
      await cliente.query(
        `insert into regra (codigo, versao, contexto, nivel, severidade, destino, vigente_de, vigente_ate, condicao, mensagem, correcao)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [r.codigo, r.versao, r.contexto, r.nivel, r.severidade, r.destino ?? null, r.vigenteDe, r.vigenteAte ?? null,
          JSON.stringify(r.condicao), r.mensagem, r.correcao ?? null],
      );
      relatorio.novas++;
      continue;
    }
    const fim = r.vigenteAte ?? null;
    if (!mesmaRegra(gravada, r) || (gravada.vigente_ate !== null && gravada.vigente_ate !== fim)) {
      throw new Error(`${r.codigo} v${r.versao} já foi carregada e não muda; crie a versão ${r.versao + 1}`);
    }
    if (gravada.vigente_ate === fim) {
      relatorio.inalteradas++;
    } else {
      await cliente.query(`update regra set vigente_ate = $3 where codigo = $1 and versao = $2`, [r.codigo, r.versao, fim]);
      relatorio.encerradas++;
    }
  }
  return relatorio;
}
