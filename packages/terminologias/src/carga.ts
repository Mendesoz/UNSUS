// Carga de uma versão completa de uma terminologia, com vigência
// (regra 7 do CLAUDE.md). vigente_ate é inclusivo: o último dia em que o
// código vale. Quem chama abre e fecha a transação: a carga é tudo ou nada.
import type pg from 'pg';
import type { Item, Sistema } from './formatos.js';

const FORMATO: Record<Sistema, RegExp> = {
  CID10: /^[A-Z]\d{2}[0-9X]?$/,
  // Componentes e procedimentos (-30 a -69) do CIAP-2
  CIAP2: /^([A-Z]\d{2}|-\d{2})$/,
  CBO: /^\d{6}$/,
  SIGTAP: /^\d{10}$/,
};

export interface Relatorio {
  sistema: Sistema;
  vigenteDe: string;
  novos: number;
  alterados: number;
  encerrados: number;
  inalterados: number;
}

/** Confere a versão antes de tocar no banco: códigos no formato, sem descrição vazia, sem código repetido divergente. */
export function conferirItens(sistema: Sistema, itens: Item[]): Map<string, string> {
  if (itens.length === 0) throw new Error(`${sistema}: o arquivo não tem nenhum código`);
  const porCodigo = new Map<string, string>();
  const problemas: string[] = [];
  for (const { codigo, descricao } of itens) {
    if (!FORMATO[sistema].test(codigo)) problemas.push(`código fora do formato: "${codigo}"`);
    else if (!descricao) problemas.push(`código ${codigo} sem descrição`);
    else if (porCodigo.has(codigo) && porCodigo.get(codigo) !== descricao) problemas.push(`código ${codigo} repetido com descrições diferentes`);
    else porCodigo.set(codigo, descricao);
  }
  if (problemas.length) {
    const mostrados = problemas.slice(0, 10).join('; ');
    throw new Error(`${sistema}: ${problemas.length} problema(s) no arquivo, nada foi carregado: ${mostrados}`);
  }
  return porCodigo;
}

export async function aplicarCarga(
  cliente: pg.ClientBase,
  sistema: Sistema,
  vigenteDe: string,
  itens: Item[],
): Promise<Relatorio> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vigenteDe)) throw new Error(`Data de vigência inválida: ${vigenteDe}`);
  const novaVersao = conferirItens(sistema, itens);

  // Uma carga por vez para o mesmo sistema
  await cliente.query('select pg_advisory_xact_lock(hashtext($1))', [`terminologia:${sistema}`]);

  const { rows: [ultima] } = await cliente.query<{ data: string | null }>(
    `select max(vigente_de)::text as data from terminologia where sistema = $1`,
    [sistema],
  );
  if (ultima?.data && ultima.data > vigenteDe) {
    throw new Error(`${sistema}: já existe versão vigente desde ${ultima.data}; carga de ${vigenteDe} fora de ordem`);
  }

  const { rows: abertos } = await cliente.query<{ codigo: string; descricao: string; vigente_de: string }>(
    `select codigo, descricao, vigente_de::text from terminologia where sistema = $1 and vigente_ate is null`,
    [sistema],
  );
  const vigentes = new Map(abertos.map((a) => [a.codigo, a]));

  const inserir: [string, string][] = [];
  const corrigirNaMesmaVersao: [string, string][] = [];
  const encerrar: string[] = [];
  const apagarDaMesmaVersao: string[] = [];
  let novos = 0;
  let alterados = 0;
  let inalterados = 0;

  for (const [codigo, descricao] of novaVersao) {
    const atual = vigentes.get(codigo);
    if (!atual) {
      inserir.push([codigo, descricao]);
      novos++;
    } else if (atual.descricao === descricao) {
      inalterados++;
    } else if (atual.vigente_de === vigenteDe) {
      // Recarga da mesma versão com o arquivo corrigido
      corrigirNaMesmaVersao.push([codigo, descricao]);
      alterados++;
    } else {
      encerrar.push(codigo);
      inserir.push([codigo, descricao]);
      alterados++;
    }
  }
  let encerrados = 0;
  for (const [codigo, atual] of vigentes) {
    if (novaVersao.has(codigo)) continue;
    if (atual.vigente_de === vigenteDe) apagarDaMesmaVersao.push(codigo);
    else encerrar.push(codigo);
    encerrados++;
  }

  if (encerrar.length) {
    await cliente.query(
      `update terminologia set vigente_ate = $2::date - 1
        where sistema = $1 and vigente_ate is null and codigo = any($3)`,
      [sistema, vigenteDe, encerrar],
    );
  }
  if (apagarDaMesmaVersao.length) {
    await cliente.query(`delete from terminologia where sistema = $1 and vigente_de = $2 and codigo = any($3)`, [
      sistema, vigenteDe, apagarDaMesmaVersao,
    ]);
  }
  if (corrigirNaMesmaVersao.length) {
    await cliente.query(
      `update terminologia t set descricao = n.descricao
         from unnest($3::text[], $4::text[]) as n(codigo, descricao)
        where t.sistema = $1 and t.vigente_de = $2 and t.codigo = n.codigo`,
      [sistema, vigenteDe, corrigirNaMesmaVersao.map((c) => c[0]), corrigirNaMesmaVersao.map((c) => c[1])],
    );
  }
  if (inserir.length) {
    await cliente.query(
      `insert into terminologia (sistema, codigo, descricao, vigente_de)
       select $1, codigo, descricao, $2 from unnest($3::text[], $4::text[]) as n(codigo, descricao)`,
      [sistema, vigenteDe, inserir.map((c) => c[0]), inserir.map((c) => c[1])],
    );
  }

  return { sistema, vigenteDe, novos, alterados, encerrados, inalterados };
}
