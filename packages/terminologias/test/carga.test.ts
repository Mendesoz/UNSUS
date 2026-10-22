// Carga com vigência contra o Postgres real. Cada teste roda numa transação
// desfeita no fim: a tabela terminologia é global e outros testes a leem.
import path from 'node:path';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { aplicarCarga } from '../src/carga.js';
import { lerCbo, lerSigtap } from '../src/formatos.js';

const cliente = new pg.Client({
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.PEP_BANCO_TESTE ?? 'pep_teste',
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});

beforeAll(() => cliente.connect());
afterAll(() => cliente.end());
beforeEach(async () => {
  // repeatable read: linhas que outros testes inserirem em paralelo não
  // aparecem no meio deste teste e não mudam as contagens
  await cliente.query('begin isolation level repeatable read');
  // Começa do zero dentro da transação (o rollback devolve o que havia)
  await cliente.query(`delete from terminologia where sistema in ('CBO', 'SIGTAP')`);
});
afterEach(() => cliente.query('rollback'));

/** Descrição do código vigente na data (vigente_ate inclusivo), ou null. */
async function vigente(sistema: string, codigo: string, data: string): Promise<string | null> {
  const r = await cliente.query<{ descricao: string }>(
    `select descricao from terminologia
      where sistema = $1 and codigo = $2 and vigente_de <= $3 and (vigente_ate is null or vigente_ate >= $3)`,
    [sistema, codigo, data],
  );
  expect(r.rowCount).toBeLessThanOrEqual(1);
  return r.rows[0]?.descricao ?? null;
}

const v1 = [
  { codigo: '225125', descricao: 'Médico clínico' },
  { codigo: '223505', descricao: 'Enfermeiro' },
  { codigo: '225170', descricao: 'Médico generalista' },
];
const v2 = [
  { codigo: '225125', descricao: 'Médico clínico geral' }, // descrição mudou
  { codigo: '223505', descricao: 'Enfermeiro' }, // igual
  { codigo: '225142', descricao: 'Médico da estratégia de saúde da família' }, // novo; 225170 saiu
];

describe('vigência', () => {
  it('primeira carga abre todos os códigos a partir da data', async () => {
    expect(await aplicarCarga(cliente, 'CBO', '2026-01-01', v1)).toMatchObject({ novos: 3, alterados: 0, encerrados: 0, inalterados: 0 });
    expect(await vigente('CBO', '225125', '2026-01-01')).toBe('Médico clínico');
    expect(await vigente('CBO', '225125', '2025-12-31')).toBeNull();
  });

  it('recarregar o mesmo arquivo não muda nada', async () => {
    await aplicarCarga(cliente, 'CBO', '2026-01-01', v1);
    expect(await aplicarCarga(cliente, 'CBO', '2026-01-01', v1)).toMatchObject({ novos: 0, alterados: 0, encerrados: 0, inalterados: 3 });
    const { rows } = await cliente.query(`select count(*)::int as n from terminologia where sistema = 'CBO'`);
    expect(rows[0]).toEqual({ n: 3 });
  });

  it('versão nova: fecha o que mudou ou saiu na véspera e abre o novo; vale pela data consultada', async () => {
    await aplicarCarga(cliente, 'CBO', '2026-01-01', v1);
    expect(await aplicarCarga(cliente, 'CBO', '2026-02-01', v2)).toMatchObject({ novos: 1, alterados: 1, encerrados: 1, inalterados: 1 });

    // Atendimento de janeiro usa a tabela de janeiro
    expect(await vigente('CBO', '225125', '2026-01-31')).toBe('Médico clínico');
    expect(await vigente('CBO', '225170', '2026-01-31')).toBe('Médico generalista');
    expect(await vigente('CBO', '225142', '2026-01-31')).toBeNull();
    // Atendimento de fevereiro usa a de fevereiro
    expect(await vigente('CBO', '225125', '2026-02-01')).toBe('Médico clínico geral');
    expect(await vigente('CBO', '225170', '2026-02-01')).toBeNull();
    expect(await vigente('CBO', '225142', '2026-02-01')).toBe('Médico da estratégia de saúde da família');
    // O que não mudou continua no mesmo período, sem linha nova
    const { rows } = await cliente.query(`select count(*)::int as n from terminologia where sistema = 'CBO' and codigo = '223505'`);
    expect(rows[0]).toEqual({ n: 1 });
  });

  it('código que volta numa versão posterior ganha um período novo', async () => {
    await aplicarCarga(cliente, 'CBO', '2026-01-01', v1);
    await aplicarCarga(cliente, 'CBO', '2026-02-01', v2);
    await aplicarCarga(cliente, 'CBO', '2026-03-01', [...v2, { codigo: '225170', descricao: 'Médico generalista' }]);
    expect(await vigente('CBO', '225170', '2026-02-15')).toBeNull();
    expect(await vigente('CBO', '225170', '2026-03-01')).toBe('Médico generalista');
  });

  it('recarga corrigida da mesma versão ajusta no lugar, sem criar período', async () => {
    await aplicarCarga(cliente, 'CBO', '2026-01-01', v1);
    const corrigida = [{ codigo: '225125', descricao: 'Médico clínico (corrigido)' }, v1[1]!];
    expect(await aplicarCarga(cliente, 'CBO', '2026-01-01', corrigida)).toMatchObject({ alterados: 1, encerrados: 1 });
    expect(await vigente('CBO', '225125', '2026-01-01')).toBe('Médico clínico (corrigido)');
    expect(await vigente('CBO', '225170', '2026-01-01')).toBeNull();
  });

  it('carga mais antiga que a vigente é recusada', async () => {
    await aplicarCarga(cliente, 'CBO', '2026-02-01', v1);
    await expect(aplicarCarga(cliente, 'CBO', '2026-01-01', v1)).rejects.toThrow('fora de ordem');
  });
});

describe('conferência do arquivo antes de carregar', () => {
  it('código fora do formato ou repetido com descrição diferente: nada é carregado', async () => {
    await expect(aplicarCarga(cliente, 'CBO', '2026-01-01', [{ codigo: '2251', descricao: 'X' }])).rejects.toThrow('fora do formato');
    await expect(
      aplicarCarga(cliente, 'CBO', '2026-01-01', [{ codigo: '225125', descricao: 'A' }, { codigo: '225125', descricao: 'B' }]),
    ).rejects.toThrow('descrições diferentes');
    const { rows } = await cliente.query(`select count(*)::int as n from terminologia where sistema = 'CBO'`);
    expect(rows[0]).toEqual({ n: 0 });
  });

  it('arquivo vazio é recusado (senão encerraria a tabela inteira)', async () => {
    await expect(aplicarCarga(cliente, 'CBO', '2026-01-01', [])).rejects.toThrow('nenhum código');
  });
});

describe('arquivos oficiais de ponta a ponta', () => {
  const arquivo = (...p: string[]) => path.join(import.meta.dirname, 'arquivos', ...p);

  it('CBO do arquivo do MTE', async () => {
    const { itens } = lerCbo([arquivo('cbo', 'CBO2002 - Ocupacao.csv')]);
    expect(await aplicarCarga(cliente, 'CBO', '2026-01-01', itens)).toMatchObject({ novos: 3 });
    expect(await vigente('CBO', '223505', '2026-06-01')).toBe('Enfermeiro');
  });

  it('SIGTAP da competência, com a vigência tirada do arquivo', async () => {
    const versao = lerSigtap([arquivo('sigtap-202609')]);
    expect(await aplicarCarga(cliente, 'SIGTAP', versao.vigenteDe!, versao.itens)).toMatchObject({ novos: 2 });
    expect(await vigente('SIGTAP', '0301010064', '2026-09-15')).toBe('CONSULTA MEDICA EM ATENÇÃO PRIMÁRIA');
    expect(await vigente('SIGTAP', '0301010064', '2026-08-31')).toBeNull();
  });
});
