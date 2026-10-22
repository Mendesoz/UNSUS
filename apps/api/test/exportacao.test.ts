// Exportação do prontuário em FHIR R4: um prontuário completo (paciente com
// CPF e vários CNS, atendimentos, registro corrigido, códigos, registro
// importado) sai num Bundle válido pelo validador oficial do HL7, com
// auditoria, perfis e isolamento entre tenants.
import { sha256Canonico } from '@pep/dominio/hash';
import { gerarCns, gerarCpf, jsonCanonico } from '@pep/dominio';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CBOS_DE_TESTE, clienteDe, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, garantirTerminologia,
  limparTenants,
} from './apoio.js';
import { erros, validarFhir } from './fhir-validador.js';

type Cliente = ReturnType<typeof clienteDe>;
type Recurso = { resourceType: string; id: string } & Record<string, unknown>;
interface Bundle {
  resourceType: string;
  type: string;
  entry: { fullUrl: string; resource: Recurso }[];
}

let app: INestApplication;
let dono: pg.Pool;
let tenantA: string;
let tenantB: string;
let medico: Cliente;
let gestorB: Cliente;
let recepcao: Cliente;
let usuarioMedico: { id: string; sub: string };
let paciente: string;
let cpf: string;
let cns: string[];
let original: string;
let correcao: string;
let importado: string;
let atendimentoFinalizado: string;
let atendimentoCancelado: string;
let bundle: Bundle;

const id = (r: { body: unknown }) => (r.body as { id: string }).id;
const recursos = (tipo: string) => bundle.entry.map((e) => e.resource).filter((r) => r.resourceType === tipo);
const recurso = (tipo: string, rid: string) => recursos(tipo).find((r) => r.id === rid)!;

beforeAll(async () => {
  const { chaves, assinar } = await emissorLocal();
  app = await criarApp(configuracaoTeste(), chaves);
  dono = conexaoDono();
  await garantirTerminologia(dono, [
    ...CBOS_DE_TESTE,
    { sistema: 'CID10', codigo: 'I10', descricao: 'Hipertensão essencial (primária)' },
    { sistema: 'CIAP2', codigo: 'K86', descricao: 'Hipertensão sem complicações' },
    { sistema: 'SIGTAP', codigo: '0301010064', descricao: 'CONSULTA MEDICA EM ATENÇÃO PRIMÁRIA' },
  ]);
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  const gestor = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'gestor' }), tenantA);
  recepcao = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'recepcao' }), tenantA);
  gestorB = clienteDe(app, assinar, await criarUsuario(dono, tenantB, { perfil: 'gestor' }), tenantB);

  const prof = await gestor.post('/profissionais', {
    nome: 'Dra. Sintética', cpf: gerarCpf(), cns: gerarCns(), conselho: 'CRM', registroConselho: '123456', ufConselho: 'SP',
  });
  const estab = await gestor.post('/estabelecimentos', { nome: 'Clínica Sintética', cnes: '1234567' });
  const lot = await gestor.post('/lotacoes', { profissionalId: id(prof), estabelecimentoId: id(estab), cbo: '225125', inicio: '2026-01-01' });
  expect(lot.status).toBe(201);
  usuarioMedico = await criarUsuario(dono, tenantA, { perfil: 'medico', profissionalId: id(prof) });
  medico = clienteDe(app, assinar, usuarioMedico, tenantA);

  // Paciente com CPF, dois CNS (um deles depois desativado) e nome da mãe
  cpf = gerarCpf();
  cns = [gerarCns(), gerarCns(), gerarCns()];
  const p = await recepcao.post('/pacientes', {
    nome: 'Paciente Sintética da Silva', nomeSocial: 'Sintética', dataNascimento: '1980-05-05', sexo: 'F', cpf, cns, nomeMae: 'Mãe Sintética',
  });
  expect(p.status).toBe(201);
  paciente = id(p);
  expect((await recepcao.post(`/pacientes/${paciente}/cns/${cns[2]}/desativacao`, { motivo: 'CNS de outra pessoa' })).status).toBe(200);

  // Atendimento finalizado, com registro corrigido e códigos de três sistemas
  const inicio = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const fim = new Date(Date.now() - 3_600_000).toISOString();
  const a1 = await recepcao.post('/atendimentos', {
    pacienteId: paciente, lotacaoId: id(lot), tipo: 'consulta', fontePagamento: 'sus', inicio, fim,
  });
  expect(a1.status).toBe(201);
  atendimentoFinalizado = id(a1);
  const r1 = await medico.post(`/atendimentos/${atendimentoFinalizado}/registros`, {
    autorLotacaoId: id(lot), tipo: 'soap', conteudo: { s: 'Cefaleia', a: 'Hipertensão' },
    codigos: [{ sistema: 'CID10', codigo: 'I10' }],
  });
  expect(r1.status).toBe(201);
  original = id(r1);
  const r2 = await medico.post(`/atendimentos/${atendimentoFinalizado}/registros`, {
    autorLotacaoId: id(lot), tipo: 'soap', conteudo: { s: 'Cefaleia há 3 dias', a: 'Hipertensão', p: 'Retorno em 30 dias' },
    codigos: [{ sistema: 'CID10', codigo: 'I10' }, { sistema: 'CIAP2', codigo: 'K86' }, { sistema: 'SIGTAP', codigo: '0301010064' }],
    substituiId: original,
  });
  expect(r2.status).toBe(201);
  correcao = id(r2);

  // Atendimento em andamento, sem registro
  const novo = () => recepcao.post('/atendimentos', {
    pacienteId: paciente, lotacaoId: id(lot), tipo: 'retorno', fontePagamento: 'particular', inicio: new Date().toISOString(),
  });
  expect((await novo()).status).toBe(201);

  // Atendimento iniciado por engano e cancelado: sai, marcado como erro
  atendimentoCancelado = id(await novo());
  expect((await medico.post(`/atendimentos/${atendimentoCancelado}/cancelamento`, { motivo: 'Iniciado por engano' })).status).toBe(200);

  // Registro vindo de outro sistema (procedência), gravado como dono: ainda não há importador de registros
  const conteudoImportado = { texto: 'Evolução do sistema anterior' };
  const imp = await dono.query<{ id: string }>(
    `insert into registro_clinico
       (tenant_id, atendimento_id, autor_lotacao_id, tipo, conteudo, hash_sha256, origem_sistema, origem_id, importado_em)
     values ($1, $2, $3, 'documento_historico', $4, $5, 'sistema_anterior', 'EV-1', now()) returning id`,
    [tenantA, atendimentoFinalizado, id(lot), JSON.stringify(conteudoImportado), sha256Canonico(conteudoImportado)],
  );
  importado = imp.rows[0]!.id;

  const r = await medico.get(`/pacientes/${paciente}/fhir`);
  expect(r.status).toBe(200);
  bundle = r.body as Bundle;
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

describe('conteúdo do prontuário exportado', () => {
  it('Bundle collection com todos os recursos, referências por urn:uuid', () => {
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'collection' });
    const contagem = Object.fromEntries(
      ['Patient', 'Organization', 'Practitioner', 'PractitionerRole', 'Encounter', 'DocumentReference', 'Condition', 'Procedure']
        .map((t) => [t, recursos(t).length]),
    );
    expect(contagem).toEqual({
      Patient: 1, Organization: 1, Practitioner: 1, PractitionerRole: 1, Encounter: 3, DocumentReference: 3, Condition: 2, Procedure: 1,
    });
    for (const e of bundle.entry) expect(e.fullUrl).toBe(`urn:uuid:${e.resource.id}`);
    // Toda referência aponta para um recurso do próprio Bundle
    const urls = new Set(bundle.entry.map((e) => e.fullUrl));
    const referencias = JSON.stringify(bundle).match(/"reference":"[^"]+"/g)!.map((m) => m.slice(13, -1));
    for (const ref of referencias) expect(urls).toContain(ref);
  });

  it('paciente: CPF oficial, CNS principal, secundário e desativado com data de fim', () => {
    const p = recurso('Patient', paciente);
    const ids = p.identifier as { use: string; value: string; period?: { end?: string } }[];
    expect(Object.fromEntries(ids.map((i) => [i.value, i.use]))).toEqual({
      [cpf]: 'official', [cns[0]!]: 'usual', [cns[1]!]: 'secondary', [cns[2]!]: 'old',
    });
    expect(ids.find((i) => i.use === 'old')!.period?.end).toBeTruthy();
    expect(p).toMatchObject({ gender: 'female', birthDate: '1980-05-05', contact: [{ name: { text: 'Mãe Sintética' } }] });
  });

  it('registro corrigido continua no prontuário, como substituído, e a correção aponta para ele', () => {
    expect(recurso('DocumentReference', original)).toMatchObject({ status: 'superseded', docStatus: 'final' });
    expect(recurso('DocumentReference', correcao)).toMatchObject({
      status: 'current', docStatus: 'amended', relatesTo: [{ code: 'replaces', target: { reference: `urn:uuid:${original}` } }],
    });
  });

  it('o conteúdo sai inteiro em JSON canônico, com o SHA-256 que o registro guarda', () => {
    const doc = recurso('DocumentReference', correcao);
    const anexo = (doc.content as { attachment: { data: string } }[])[0]!.attachment;
    const conteudo = JSON.parse(Buffer.from(anexo.data, 'base64').toString('utf8')) as unknown;
    expect(conteudo).toEqual({ s: 'Cefaleia há 3 dias', a: 'Hipertensão', p: 'Retorno em 30 dias' });
    expect(Buffer.from(anexo.data, 'base64').toString('utf8')).toBe(jsonCanonico(conteudo));
    expect(doc.extension).toContainEqual(expect.objectContaining({ valueString: sha256Canonico(conteudo) }));
  });

  it('diagnósticos e procedimento só da versão vigente, com a descrição da tabela', () => {
    const codigos = (tipo: string) => recursos(tipo).map((r) => (r.code as { coding: { code: string; display: string }[] }).coding[0]);
    expect(codigos('Condition').map((c) => c!.code).sort()).toEqual(['I10', 'K86']);
    expect(codigos('Procedure')).toEqual([expect.objectContaining({ code: '0301010064', display: 'CONSULTA MEDICA EM ATENÇÃO PRIMÁRIA' })]);
  });

  it('atendimento com status, fonte de pagamento, período e quem atendeu', () => {
    const encontro = recurso('Encounter', atendimentoFinalizado);
    expect(encontro.status).toBe('finished');
    expect((encontro.extension as { valueCode?: string }[]).map((e) => e.valueCode)).toContain('sus');
    expect(Object.keys(encontro.period as object)).toEqual(['start', 'end']);
    expect(recursos('Encounter').map((e) => e.status).sort()).toEqual(['entered-in-error', 'finished', 'in-progress']);
    expect(recurso('Encounter', atendimentoCancelado).status).toBe('entered-in-error');
    expect(recursos('PractitionerRole')[0]).toMatchObject({
      code: [{ coding: [expect.objectContaining({ code: '225125', display: 'Médico clínico' })] }],
    });
  });

  it('registro importado leva a procedência', () => {
    const procedencia = (recurso('DocumentReference', importado).extension as { url: string; extension?: unknown[] }[])
      .find((e) => e.url.endsWith('/procedencia'));
    expect(procedencia?.extension).toEqual(expect.arrayContaining([
      { url: 'sistema', valueString: 'sistema_anterior' }, { url: 'id', valueString: 'EV-1' },
    ]));
  });

  it('exportar de novo dá os mesmos ids', async () => {
    const outra = (await medico.get(`/pacientes/${paciente}/fhir`)).body as Bundle;
    expect(outra.entry.map((e) => e.fullUrl)).toEqual(bundle.entry.map((e) => e.fullUrl));
  });
});

describe('validação pelo validador oficial do HL7 (FHIR R4)', () => {
  it('o prontuário completo é FHIR válido: nenhum erro', { timeout: 300_000 }, async () => {
    const problemas = await validarFhir(bundle);
    if (process.env.PEP_FHIR_AVISOS) console.log(JSON.stringify(problemas, null, 1));
    expect(erros(problemas)).toEqual([]);
  });

  it('o validador está de fato validando: um recurso quebrado dá erro', { timeout: 300_000 }, async () => {
    const quebrado = structuredClone(bundle);
    quebrado.entry[0]!.resource.gender = 'feminino';
    expect(erros(await validarFhir(quebrado)).length).toBeGreaterThan(0);
  });
});

describe('acesso', () => {
  it('a exportação fica no log de acesso', async () => {
    const r = await dono.query<{ acao: string; usuario_id: string }>(
      `select acao, usuario_id from log_acesso where paciente_id = $1 and recurso = 'prontuario_fhir'`, [paciente],
    );
    expect(r.rows[0]).toEqual({ acao: 'exportar', usuario_id: usuarioMedico.id });
  });

  it('a recepção não exporta: 403', async () => {
    expect((await recepcao.get(`/pacientes/${paciente}/fhir`)).status).toBe(403);
  });

  it('outro tenant não exporta o paciente: 404, sem log', async () => {
    const antes = await dono.query(`select count(*)::int as n from log_acesso where paciente_id = $1`, [paciente]);
    expect((await gestorB.get(`/pacientes/${paciente}/fhir`)).status).toBe(404);
    const depois = await dono.query(`select count(*)::int as n from log_acesso where paciente_id = $1`, [paciente]);
    expect(depois.rows[0]).toEqual(antes.rows[0]);
  });
});
