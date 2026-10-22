// Consulta às terminologias oficiais pela API, sempre pela data informada.
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CBOS_DE_TESTE, clienteDe, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, garantirTerminologia,
  limparTenants,
} from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let tenant: string;
let recepcao: ReturnType<typeof clienteDe>;

beforeAll(async () => {
  const { chaves, assinar } = await emissorLocal();
  app = await criarApp(configuracaoTeste(), chaves);
  dono = conexaoDono();
  await garantirTerminologia(dono, [
    ...CBOS_DE_TESTE,
    { sistema: 'CID10', codigo: 'A000', descricao: 'Cólera devida a Vibrio cholerae 01, biótipo cholerae' },
  ]);
  tenant = await criarTenant(dono);
  recepcao = clienteDe(app, assinar, await criarUsuario(dono, tenant), tenant);
});

afterAll(async () => {
  await limparTenants(dono, [tenant]);
  await dono.end();
  await app.close();
});

describe('código', () => {
  it('devolve o código vigente na data', async () => {
    const r = await recepcao.get('/terminologias/CBO/225125?data=2026-05-10');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ codigo: '225125', descricao: 'Médico clínico', vigenteAte: null });
  });

  it('CID-10 com ponto é encontrado (guardado sem ponto)', async () => {
    expect((await recepcao.get('/terminologias/CID10/A00.0')).body).toMatchObject({ codigo: 'A000' });
  });

  it('fora da vigência: 404, mesmo que o código já tenha existido', async () => {
    expect((await recepcao.get('/terminologias/CBO/225199?data=2026-01-01')).status).toBe(404);
    expect((await recepcao.get('/terminologias/CBO/225199?data=2001-06-01')).status).toBe(200);
    expect((await recepcao.get('/terminologias/CBO/225125?data=1999-12-31')).status).toBe(404);
  });

  it('sistema desconhecido ou data malformada: 400', async () => {
    expect((await recepcao.get('/terminologias/TUSS/123')).status).toBe(400);
    expect((await recepcao.get('/terminologias/CBO/225125?data=10/05/2026')).status).toBe(400);
  });
});

describe('busca', () => {
  it('por parte da descrição, sem diferenciar maiúsculas, só entre os vigentes', async () => {
    const r = await recepcao.get(`/terminologias/CBO?texto=${encodeURIComponent('médico CLÍN')}`);
    const codigos = (r.body as { codigo: string }[]).map((c) => c.codigo);
    expect(codigos).toContain('225125');
    expect((await recepcao.get('/terminologias/CBO?texto=encerrada')).body).toEqual([]);
  });

  it('pelo começo do código', async () => {
    const codigos = ((await recepcao.get('/terminologias/CBO?texto=2235')).body as { codigo: string }[]).map((c) => c.codigo);
    expect(codigos).toContain('223505');
  });

  it('texto curto demais: 400', async () => {
    expect((await recepcao.get('/terminologias/CBO?texto=a')).status).toBe(400);
  });
});
