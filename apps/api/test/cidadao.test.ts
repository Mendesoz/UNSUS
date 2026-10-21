// Cadastro de paciente: validação de CPF/CNS, unicidade no tenant,
// isolamento entre tenants, auditoria de toda leitura e escrita, e
// importação idempotente com procedência.
import { gerarCns, gerarCpf } from '@pep/dominio';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clienteDe, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, limparTenants } from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let tenantA: string;
let tenantB: string;
let usuarioRecepcaoA: { id: string; sub: string };
let usuarioB: { id: string; sub: string };
let recepcaoA: ReturnType<typeof clienteDe>;
let gestorA: ReturnType<typeof clienteDe>;
let recepcaoB: ReturnType<typeof clienteDe>;
let gestorB: ReturnType<typeof clienteDe>;

beforeAll(async () => {
  const { chaves, assinar } = await emissorLocal();
  app = await criarApp(configuracaoTeste(), chaves);
  dono = conexaoDono();
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  usuarioRecepcaoA = await criarUsuario(dono, tenantA, { perfil: 'recepcao' });
  usuarioB = await criarUsuario(dono, tenantB, { perfil: 'recepcao' });
  recepcaoA = clienteDe(app, assinar, usuarioRecepcaoA, tenantA);
  gestorA = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'gestor' }), tenantA);
  recepcaoB = clienteDe(app, assinar, usuarioB, tenantB);
  gestorB = clienteDe(app, assinar, await criarUsuario(dono, tenantB, { perfil: 'gestor' }), tenantB);
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

const id = (r: { body: unknown }) => (r.body as { id: string }).id;
const campos = (r: { body: unknown }) => (r.body as { problemas?: { campo: string }[] }).problemas?.map((p) => p.campo);
const novo = (extra: Record<string, unknown> = {}) => ({
  nome: 'Paciente Sintético', dataNascimento: '1985-03-10', sexo: 'F', cpf: gerarCpf(), ...extra,
});

async function auditoria(filtro: { pacienteId?: string; usuarioId?: string; recurso?: string }) {
  const r = await dono.query<{ acao: string; recurso: string; usuario_id: string }>(
    `select acao, recurso, usuario_id from log_acesso
      where tenant_id = any($1)
        and ($2::uuid is null or paciente_id = $2) and ($3::uuid is null or usuario_id = $3) and ($4::text is null or recurso = $4)
      order by id`,
    [[tenantA, tenantB], filtro.pacienteId ?? null, filtro.usuarioId ?? null, filtro.recurso ?? null],
  );
  return r.rows;
}

describe('cadastro', () => {
  it('a recepção cadastra, e o cadastro fica no log de acesso', async () => {
    const r = await recepcaoA.post('/pacientes', novo({ nomeSocial: 'Nome Social', cns: gerarCns() }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ nome: 'Paciente Sintético', nomeSocial: 'Nome Social', origemSistema: null });
    expect(await auditoria({ pacienteId: id(r) })).toEqual([{ acao: 'criar', recurso: 'paciente', usuario_id: usuarioRecepcaoA.id }]);
  });

  it('CPF ou CNS inválido, data no futuro, sexo fora da lista ou campo desconhecido: 400', async () => {
    expect(campos(await recepcaoA.post('/pacientes', novo({ cpf: '11111111111' })))).toEqual(['cpf']);
    expect(campos(await recepcaoA.post('/pacientes', novo({ cns: '100000000000008' })))).toEqual(['cns']);
    expect(campos(await recepcaoA.post('/pacientes', novo({ dataNascimento: '2999-01-01' })))).toEqual(['dataNascimento']);
    expect(campos(await recepcaoA.post('/pacientes', novo({ sexo: 'X' })))).toEqual(['sexo']);
    expect((await recepcaoA.post('/pacientes', novo({ religiao: 'x' }))).status).toBe(400);
  });

  it('CPF já usado por outro paciente do tenant: 409; em outro tenant, pode', async () => {
    const cpf = gerarCpf();
    expect((await recepcaoA.post('/pacientes', novo({ cpf }))).status).toBe(201);
    const r = await recepcaoA.post('/pacientes', novo({ cpf }));
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ message: 'Já existe paciente com este CPF' });
    expect((await recepcaoB.post('/pacientes', novo({ cpf }))).status).toBe(201);
  });
});

describe('leitura e busca', () => {
  it('ler um paciente grava "ler" no log', async () => {
    const p = await recepcaoA.post('/pacientes', novo());
    expect((await recepcaoA.get(`/pacientes/${id(p)}`)).status).toBe(200);
    expect((await auditoria({ pacienteId: id(p) })).map((l) => l.acao)).toEqual(['criar', 'ler']);
  });

  it('paciente de outro tenant: 404, sem log de leitura', async () => {
    const p = await recepcaoA.post('/pacientes', novo());
    expect((await recepcaoB.get(`/pacientes/${id(p)}`)).status).toBe(404);
    expect((await auditoria({ pacienteId: id(p), usuarioId: usuarioB.id }))).toEqual([]);
  });

  it('busca por CPF acha no próprio tenant e registra a busca e o paciente devolvido', async () => {
    const cpf = gerarCpf();
    const p = await recepcaoA.post('/pacientes', novo({ cpf }));
    const r = await recepcaoA.post('/pacientes/busca', { cpf });
    expect(r.status).toBe(200);
    expect((r.body as { id: string }[]).map((x) => x.id)).toEqual([id(p)]);
    expect((await auditoria({ pacienteId: id(p) })).map((l) => l.acao)).toEqual(['criar', 'ler']);
  });

  it('o mesmo CPF buscado em outro tenant não acha nada, mas a busca fica registrada', async () => {
    const cpf = gerarCpf();
    await recepcaoA.post('/pacientes', novo({ cpf }));
    const antes = (await auditoria({ usuarioId: usuarioB.id, recurso: 'paciente_busca' })).length;
    const r = await recepcaoB.post('/pacientes/busca', { cpf });
    expect(r.body).toEqual([]);
    expect(await auditoria({ usuarioId: usuarioB.id, recurso: 'paciente_busca' })).toHaveLength(antes + 1);
  });

  it('busca por parte do nome, sem diferenciar maiúsculas', async () => {
    const p = await recepcaoA.post('/pacientes', novo({ nome: 'Joana Sintética Buscável' }));
    const r = await recepcaoA.post('/pacientes/busca', { nome: 'sintética busc' });
    expect((r.body as { id: string }[]).map((x) => x.id)).toContain(id(p));
  });

  it('busca sem filtro: 400', async () => {
    expect((await recepcaoA.post('/pacientes/busca', {})).status).toBe(400);
  });
});

describe('importação', () => {
  const cpfJaCadastrado = gerarCpf();
  const lote = () => ({
    origemSistema: 'planilha_teste',
    itens: [
      { origemId: 'P1', nome: 'Importado Um', dataNascimento: '1970-01-01', sexo: 'M', cpf: cpfFixo1 },
      { origemId: 'P2', nome: 'Importado Dois', dataNascimento: '1980-02-02', sexo: 'F' },
      { origemId: 'P3', nome: 'Importado Três', dataNascimento: '1990-03-03', sexo: 'I', cns: cnsFixo3 },
      { origemId: 'P2', nome: 'Importado Dois (repetido no lote)', dataNascimento: '1980-02-02', sexo: 'F' },
      { origemId: 'P4', nome: 'CPF ruim', dataNascimento: '1990-01-01', sexo: 'F', cpf: '12345678900' },
      { origemId: 'P5', nome: 'Campo extra', dataNascimento: '1990-01-01', sexo: 'F', tipoSanguineo: 'O+' },
      { origemId: 'P6', nome: 'CPF de outro paciente', dataNascimento: '1990-01-01', sexo: 'M', cpf: cpfJaCadastrado },
    ],
  });
  const cpfFixo1 = gerarCpf();
  const cnsFixo3 = gerarCns();

  it('a recepção não importa', async () => {
    expect((await recepcaoA.post('/pacientes/importacao', lote())).status).toBe(403);
  });

  it('importa o que mapeia e devolve o motivo do que não mapeia', async () => {
    const existente = await recepcaoA.post('/pacientes', novo({ cpf: cpfJaCadastrado }));
    const r = await gestorA.post('/pacientes/importacao', lote());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ total: 7, criados: 3, jaExistiam: 1, conflitos: 1, rejeitados: 2 });
    const itens = (r.body as { itens: Record<string, unknown>[] }).itens;
    expect(itens.find((i) => i.origemId === 'P4')).toMatchObject({ situacao: 'rejeitado', problemas: [{ campo: 'cpf' }] });
    expect(itens.find((i) => i.origemId === 'P5')).toMatchObject({ situacao: 'rejeitado' });
    expect(itens.find((i) => i.origemId === 'P6')).toMatchObject({
      situacao: 'conflito', motivo: 'CPF já cadastrado em outro paciente', pacienteExistenteId: id(existente),
    });
  });

  it('reimportar o mesmo lote não duplica', async () => {
    const r = await gestorA.post('/pacientes/importacao', lote());
    expect(r.body).toMatchObject({ criados: 0, jaExistiam: 4, conflitos: 1, rejeitados: 2 });
    const banco = await dono.query(
      `select origem_id, importado_em from paciente where tenant_id = $1 and origem_sistema = 'planilha_teste' order by origem_id`,
      [tenantA],
    );
    expect(banco.rows.map((l: { origem_id: string }) => l.origem_id)).toEqual(['P1', 'P2', 'P3']);
    expect(banco.rows.every((l: { importado_em: unknown }) => l.importado_em !== null)).toBe(true);
  });

  it('cada paciente importado fica no log, uma vez só', async () => {
    expect(await auditoria({ recurso: 'paciente_importado' })).toHaveLength(3);
    expect(await auditoria({ recurso: 'importacao:planilha_teste' })).toHaveLength(2);
  });

  it('o mesmo lote em outro tenant cria pacientes daquele tenant', async () => {
    // Em B o CPF de P6 não existe: lá ele não é conflito
    const r = await gestorB.post('/pacientes/importacao', lote());
    expect(r.body).toMatchObject({ criados: 4, jaExistiam: 1, conflitos: 0, rejeitados: 2 });
    const contar = async (t: string) =>
      (await dono.query<{ n: number }>(`select count(*)::int as n from paciente where tenant_id = $1 and origem_sistema = 'planilha_teste'`, [t])).rows[0];
    expect(await contar(tenantA)).toEqual({ n: 3 });
    expect(await contar(tenantB)).toEqual({ n: 4 });
  });
});
