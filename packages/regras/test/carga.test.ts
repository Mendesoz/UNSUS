// Carga das regras contra o Postgres real. Cada teste roda numa transação
// desfeita no fim, com códigos próprios: a tabela regra é global.
import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { aplicarCarga, conferirRegras, type RegraArquivo } from '../src/carga.js';

const cliente = new pg.Client({
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.PEP_BANCO_TESTE ?? 'pep_teste',
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
});

beforeAll(() => cliente.connect());
afterAll(() => cliente.end());
beforeEach(() => cliente.query('begin'));
afterEach(() => cliente.query('rollback'));

const v1: RegraArquivo = {
  codigo: 'teste_carga.cpf',
  versao: 1,
  contexto: 'finalizar_atendimento',
  nivel: 'destino',
  severidade: 'aviso',
  vigenteDe: '2026-01-01',
  condicao: { campo: 'paciente.cpf', vazio: true },
  mensagem: 'Paciente sem CPF',
  correcao: 'Peça o CPF na recepção',
};

async function vigentes(data: string) {
  const r = await cliente.query<{ versao: number }>(
    `select versao from regra where codigo = 'teste_carga.cpf'
        and vigente_de <= $1 and (vigente_ate is null or vigente_ate >= $1)`,
    [data],
  );
  return r.rows.map((x) => x.versao);
}

describe('carga de regras', () => {
  it('carrega, é idempotente e encerra a versão anterior ao entrar a nova', async () => {
    expect(await aplicarCarga(cliente, conferirRegras([v1]))).toEqual({ novas: 1, encerradas: 0, inalteradas: 0 });
    expect(await aplicarCarga(cliente, conferirRegras([v1]))).toEqual({ novas: 0, encerradas: 0, inalteradas: 1 });

    const v2 = { ...v1, versao: 2, vigenteDe: '2026-10-15', mensagem: 'Paciente sem CPF no cadastro' };
    const r = await aplicarCarga(cliente, conferirRegras([{ ...v1, vigenteAte: '2026-10-14' }, v2]));
    expect(r).toEqual({ novas: 1, encerradas: 1, inalteradas: 0 });
    expect(await vigentes('2026-10-14')).toEqual([1]);
    expect(await vigentes('2026-10-15')).toEqual([2]);
  });

  it('uma versão já carregada não muda', async () => {
    await aplicarCarga(cliente, conferirRegras([v1]));
    await expect(aplicarCarga(cliente, conferirRegras([{ ...v1, mensagem: 'Outra mensagem' }]))).rejects.toThrow(/não muda/);
  });

  it('vigências sobrepostas são recusadas pelo banco', async () => {
    await expect(aplicarCarga(cliente, conferirRegras([v1, { ...v1, versao: 2, vigenteDe: '2026-06-01' }]))).rejects.toThrow(
      /regra_vigencia_sem_sobreposicao/,
    );
  });

  it('confere tudo antes de gravar', () => {
    expect(() => conferirRegras([{ ...v1, nivel: 'lei' }])).toThrow(/lei trava/);
    expect(() => conferirRegras([{ ...v1, nivel: 'padrao', severidade: 'trava' }])).toThrow(/D31/);
    expect(() => conferirRegras([{ ...v1, mensagem: 'Perde R$ 10' }])).toThrow(/princípio 2/);
    expect(() => conferirRegras([{ ...v1, correcao: 'Ajuste para o C1' }])).toThrow(/indicador/);
    expect(() => conferirRegras([{ ...v1, condicao: { campo: 'x', parecido: 1 } }])).toThrow(/operador/);
    expect(() => conferirRegras([v1, v1])).toThrow(/repetida/);
    expect(() => conferirRegras([])).toThrow(/lista/);
  });
});
