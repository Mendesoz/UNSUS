// Cadastros do núcleo: estabelecimento, profissional e lotação. Só o gestor
// grava; validação de CPF/CNS/CNES/CBO; um tenant não vê nem aponta para
// cadastro de outro.
import { gerarCns, gerarCpf } from '@pep/dominio';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CBOS_DE_TESTE, clienteDe, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, garantirTerminologia,
  limparTenants,
} from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let tenantA: string;
let tenantB: string;
let gestorA: ReturnType<typeof clienteDe>;
let recepcaoA: ReturnType<typeof clienteDe>;
let gestorB: ReturnType<typeof clienteDe>;

beforeAll(async () => {
  const { chaves, assinar } = await emissorLocal();
  app = await criarApp(configuracaoTeste(), chaves);
  dono = conexaoDono();
  await garantirTerminologia(dono, CBOS_DE_TESTE);
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  gestorA = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'gestor' }), tenantA);
  recepcaoA = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'recepcao' }), tenantA);
  gestorB = clienteDe(app, assinar, await criarUsuario(dono, tenantB, { perfil: 'gestor' }), tenantB);
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

const id = (r: { body: unknown }) => (r.body as { id: string }).id;
const campos = (r: { body: unknown }) => (r.body as { problemas?: { campo: string }[] }).problemas?.map((p) => p.campo);
const cnes = () => String(Math.floor(Math.random() * 1e7)).padStart(7, '0');

describe('estabelecimento', () => {
  it('o gestor cadastra; a recepção não', async () => {
    const r = await gestorA.post('/estabelecimentos', { nome: 'Clínica Sintética Centro', cnes: cnes() });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ nome: 'Clínica Sintética Centro' });
    expect((await recepcaoA.post('/estabelecimentos', { nome: 'Outra' })).status).toBe(403);
  });

  it('qualquer perfil lista os do próprio tenant', async () => {
    const r = await recepcaoA.get('/estabelecimentos');
    expect(r.status).toBe(200);
    expect((r.body as { nome: string }[]).map((e) => e.nome)).toContain('Clínica Sintética Centro');
  });

  it('CNES com formato errado, campo desconhecido ou nome vazio: 400 dizendo o campo', async () => {
    expect(campos(await gestorA.post('/estabelecimentos', { nome: 'X', cnes: '123' }))).toEqual(['cnes']);
    expect((await gestorA.post('/estabelecimentos', { nome: 'X', apelido: 'y' })).status).toBe(400);
    expect(campos(await gestorA.post('/estabelecimentos', { nome: '   ' }))).toEqual(['nome']);
  });

  it('CNES repetido no tenant: 409', async () => {
    const c = cnes();
    expect((await gestorA.post('/estabelecimentos', { nome: 'Unidade 1', cnes: c })).status).toBe(201);
    const r = await gestorA.post('/estabelecimentos', { nome: 'Unidade 2', cnes: c });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ message: 'Já existe estabelecimento com este CNES' });
  });

  it('o mesmo CNES em outro tenant é permitido, e um tenant não vê o do outro', async () => {
    const c = cnes();
    const a = await gestorA.post('/estabelecimentos', { nome: 'Unidade A', cnes: c });
    expect((await gestorB.post('/estabelecimentos', { nome: 'Unidade B', cnes: c })).status).toBe(201);
    expect((await gestorB.get(`/estabelecimentos/${id(a)}`)).status).toBe(404);
    expect(((await gestorB.get('/estabelecimentos')).body as { id: string }[]).map((e) => e.id)).not.toContain(id(a));
  });

  it('id que não é uuid: 400', async () => {
    expect((await gestorA.get('/estabelecimentos/123')).status).toBe(400);
  });
});

describe('profissional', () => {
  it('cadastra com CPF e CNS válidos', async () => {
    const r = await gestorA.post('/profissionais', {
      nome: 'Dra. Sintética', cpf: gerarCpf(), cns: gerarCns(), conselho: 'CRM', registroConselho: '123456', ufConselho: 'SP',
    });
    expect(r.status).toBe(201);
    expect((await recepcaoA.get(`/profissionais/${id(r)}`)).status).toBe(200);
  });

  it('CPF ou CNS inválido, ou UF que não existe: 400', async () => {
    const cpf = gerarCpf();
    const cpfErrado = cpf.slice(0, 10) + String((Number(cpf[10]) + 1) % 10);
    expect(campos(await gestorA.post('/profissionais', { nome: 'X', cpf: cpfErrado }))).toEqual(['cpf']);
    expect(campos(await gestorA.post('/profissionais', { nome: 'X', cpf: '123.456.789-09' }))).toEqual(['cpf']);
    expect(campos(await gestorA.post('/profissionais', { nome: 'X', cpf: gerarCpf(), cns: '123' }))).toEqual(['cns']);
    expect(campos(await gestorA.post('/profissionais', { nome: 'X', cpf: gerarCpf(), ufConselho: 'XX' }))).toEqual(['ufConselho']);
  });

  it('CPF repetido no tenant: 409', async () => {
    const cpf = gerarCpf();
    expect((await gestorA.post('/profissionais', { nome: 'Um', cpf })).status).toBe(201);
    const r = await gestorA.post('/profissionais', { nome: 'Dois', cpf });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ message: 'Já existe profissional com este CPF' });
  });

  it('outro tenant não vê o profissional', async () => {
    const r = await gestorA.post('/profissionais', { nome: 'Só de A', cpf: gerarCpf() });
    expect((await gestorB.get(`/profissionais/${id(r)}`)).status).toBe(404);
  });
});

describe('lotação', () => {
  it('liga profissional, estabelecimento e CBO do mesmo tenant', async () => {
    const p = await gestorA.post('/profissionais', { nome: 'Lotado', cpf: gerarCpf() });
    const e = await gestorA.post('/estabelecimentos', { nome: 'Sede' });
    const r = await gestorA.post('/lotacoes', { profissionalId: id(p), estabelecimentoId: id(e), cbo: '225125', inicio: '2026-01-01' });
    expect(r.status).toBe(201);
    const lista = await recepcaoA.get(`/lotacoes?profissionalId=${id(p)}`);
    expect((lista.body as { id: string }[]).map((l) => l.id)).toEqual([id(r)]);
  });

  it('apontar para profissional de outro tenant: 422, como se não existisse', async () => {
    const deA = await gestorA.post('/profissionais', { nome: 'De A', cpf: gerarCpf() });
    const deB = await gestorB.post('/estabelecimentos', { nome: 'De B' });
    const r = await gestorB.post('/lotacoes', { profissionalId: id(deA), estabelecimentoId: id(deB), cbo: '225125', inicio: '2026-01-01' });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: 'Profissional não encontrado' });
  });

  it('CBO que não existe na tabela, ou que não vale no início da lotação: 422', async () => {
    const p = await gestorA.post('/profissionais', { nome: 'Sem CBO válido', cpf: gerarCpf() });
    const e = await gestorA.post('/estabelecimentos', { nome: 'Sede 2' });
    const base = { profissionalId: id(p), estabelecimentoId: id(e), inicio: '2026-01-01' };
    const inexistente = await gestorA.post('/lotacoes', { ...base, cbo: '999999' });
    expect(inexistente.status).toBe(422);
    expect(inexistente.body).toMatchObject({ message: 'CBO 999999 não está vigente em 2026-01-01' });
    // 225199 valeu até 2001: aceito para uma lotação de 2001, recusado para 2026
    expect((await gestorA.post('/lotacoes', { ...base, cbo: '225199' })).status).toBe(422);
    expect((await gestorA.post('/lotacoes', { ...base, cbo: '225199', inicio: '2001-06-01', fim: '2001-12-31' })).status).toBe(201);
  });

  it('CBO com formato errado ou fim antes do início: 400', async () => {
    const base = { profissionalId: '00000000-0000-4000-8000-000000000000', estabelecimentoId: '00000000-0000-4000-8000-000000000000' };
    expect(campos(await gestorA.post('/lotacoes', { ...base, cbo: 'abc', inicio: '2026-01-01' }))).toEqual(['cbo']);
    expect(campos(await gestorA.post('/lotacoes', { ...base, cbo: '225125', inicio: '2026-02-01', fim: '2026-01-01' }))).toEqual(['fim']);
  });
});
