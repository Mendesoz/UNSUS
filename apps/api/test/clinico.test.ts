// Atendimento e registro clínico: registro tardio com prazo por tenant,
// lotação ativa na data, códigos pela tabela vigente no dia do atendimento,
// registro imutável com hash conferido na leitura, correção única.
import { sha256Canonico } from '@pep/dominio/hash';
import { gerarCpf } from '@pep/dominio';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CBOS_DE_TESTE, clienteDe, comGatilhoDesligado, conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal,
  garantirTerminologia, http, limparTenants,
} from './apoio.js';

type Cliente = ReturnType<typeof clienteDe>;
let app: INestApplication;
let dono: pg.Pool;
let assinar: Awaited<ReturnType<typeof emissorLocal>>['assinar'];
let tenantA: string;
let tenantB: string;
let gestor: Cliente;
let recepcao: Cliente;
let medico: Cliente;
let outroMedico: Cliente;
let recepcaoB: Cliente;
let lotacao: string;
let lotacaoEncerrada: string;
let paciente: string;

const id = (r: { body: unknown }) => (r.body as { id: string }).id;
const diasAtras = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
const diaSaoPaulo = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

async function profissionalComLotacao(nome: string, lotacaoExtra: Record<string, string> = {}) {
  const p = await gestor.post('/profissionais', { nome, cpf: gerarCpf(), conselho: 'CRM' });
  const e = await gestor.post('/estabelecimentos', { nome: `Consultório de ${nome}` });
  const l = await gestor.post('/lotacoes', { profissionalId: id(p), estabelecimentoId: id(e), cbo: '225125', inicio: '2026-01-01', ...lotacaoExtra });
  expect(l.status).toBe(201);
  return { profissional: id(p), estabelecimento: id(e), lotacao: id(l) };
}

beforeAll(async () => {
  const emissor = await emissorLocal();
  assinar = emissor.assinar;
  app = await criarApp(configuracaoTeste(), emissor.chaves);
  dono = conexaoDono();
  await garantirTerminologia(dono, [
    ...CBOS_DE_TESTE,
    { sistema: 'CID10', codigo: 'A000', descricao: 'Cólera devida a Vibrio cholerae 01, biótipo cholerae' },
    { sistema: 'CID10', codigo: 'I10', descricao: 'Hipertensão essencial (primária)' },
    // Só passa a valer em 2027: não serve para atendimento de hoje
    { sistema: 'CID10', codigo: 'U999', descricao: 'Código futuro (teste)', vigenteDe: '2027-01-01' },
    // Deixou de valer anteontem: serve para atendimento de 3 dias atrás, não para o de hoje
    { sistema: 'CID10', codigo: 'U998', descricao: 'Código encerrado (teste)', vigenteAte: diaSaoPaulo(diasAtras(2)) },
  ]);
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  gestor = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'gestor' }), tenantA);
  recepcao = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'recepcao' }), tenantA);
  recepcaoB = clienteDe(app, assinar, await criarUsuario(dono, tenantB, { perfil: 'recepcao' }), tenantB);

  const dra = await profissionalComLotacao('Dra. Sintética');
  lotacao = dra.lotacao;
  medico = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'medico', profissionalId: dra.profissional }), tenantA);
  const dr = await profissionalComLotacao('Dr. Sintético');
  outroMedico = clienteDe(app, assinar, await criarUsuario(dono, tenantA, { perfil: 'medico', profissionalId: dr.profissional }), tenantA);
  lotacaoEncerrada = (await profissionalComLotacao('Dra. Antiga', { inicio: '2025-01-01', fim: '2025-12-31' })).lotacao;

  paciente = id(await recepcao.post('/pacientes', { nome: 'Paciente Sintético', dataNascimento: '1980-01-01', sexo: 'F', cpf: gerarCpf() }));
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

const atendimento = (extra: Record<string, unknown> = {}) => ({
  pacienteId: paciente, lotacaoId: lotacao, tipo: 'consulta', fontePagamento: 'particular', inicio: new Date().toISOString(), ...extra,
});

async function logs(pacienteId: string, recurso: string) {
  const r = await dono.query<{ acao: string }>('select acao from log_acesso where paciente_id = $1 and recurso = $2 order by id', [pacienteId, recurso]);
  return r.rows.map((l) => l.acao);
}

describe('atendimento', () => {
  it('lançado agora: 201, não é tardio, guarda a fonte de pagamento e vai para o log', async () => {
    const r = await recepcao.post('/atendimentos', atendimento({ fontePagamento: 'sus' }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: 'em_andamento', fontePagamento: 'sus', registroTardio: false });
    expect(await logs(paciente, 'atendimento')).toContain('criar');
  });

  it('lançado 3 dias depois: aceito e marcado como registro tardio', async () => {
    const r = await recepcao.post('/atendimentos', atendimento({ inicio: diasAtras(3) }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ registroTardio: true });
  });

  it('além do prazo de 7 dias: 422', async () => {
    const r = await recepcao.post('/atendimentos', atendimento({ inicio: diasAtras(8) }));
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: 'Atendimento além do prazo de registro tardio (7 dias)' });
  });

  it('o prazo é do tenant: com 3 dias, 4 dias atrás é recusado e 2 dias é aceito', async () => {
    await dono.query(`update tenant set prazo_registro_tardio = interval '3 days' where id = $1`, [tenantA]);
    try {
      expect((await recepcao.post('/atendimentos', atendimento({ inicio: diasAtras(4) }))).status).toBe(422);
      expect((await recepcao.post('/atendimentos', atendimento({ inicio: diasAtras(2) }))).status).toBe(201);
    } finally {
      await dono.query(`update tenant set prazo_registro_tardio = interval '7 days' where id = $1`, [tenantA]);
    }
  });

  it('no futuro: 400', async () => {
    expect((await recepcao.post('/atendimentos', atendimento({ inicio: new Date(Date.now() + 3_600_000).toISOString() }))).status).toBe(400);
  });

  it('fonte de pagamento fora da lista ou data sem fuso: 400', async () => {
    expect((await recepcao.post('/atendimentos', atendimento({ fontePagamento: 'cortesia' }))).status).toBe(400);
    expect((await recepcao.post('/atendimentos', atendimento({ inicio: '2026-10-20T10:00:00' }))).status).toBe(400);
  });

  it('lotação que não estava ativa no dia: 422', async () => {
    const r = await recepcao.post('/atendimentos', atendimento({ lotacaoId: lotacaoEncerrada }));
    expect(r.status).toBe(422);
    expect((r.body as { message: string }).message).toMatch(/^A lotação não estava ativa em/);
  });

  it('paciente de outro tenant: 422, como se não existisse', async () => {
    const deB = await recepcaoB.post('/pacientes', { nome: 'Paciente de B', dataNascimento: '1990-01-01', sexo: 'M' });
    const r = await recepcao.post('/atendimentos', atendimento({ pacienteId: id(deB) }));
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: 'Paciente não encontrado' });
  });
});

describe('registro clínico', () => {
  let atend: string;
  const soap = { s: 'Dor de cabeça há 2 dias', o: { pa: '150x95', fc: 80 }, a: 'Hipertensão', p: 'Retorno em 30 dias' };

  beforeAll(async () => {
    atend = id(await recepcao.post('/atendimentos', atendimento()));
  });

  it('o médico registra com códigos; o hash é o SHA-256 do conteúdo canônico', async () => {
    const r = await medico.post(`/atendimentos/${atend}/registros`, {
      autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap, codigos: [{ sistema: 'CID10', codigo: 'I10' }, { sistema: 'CID10', codigo: 'A00.0' }],
    });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ hashSha256: sha256Canonico(soap), substituiId: null });
    const codigos = await dono.query('select sistema, codigo from registro_codigo where registro_id = $1 order by codigo', [id(r)]);
    expect(codigos.rows).toEqual([{ sistema: 'CID10', codigo: 'A000' }, { sistema: 'CID10', codigo: 'I10' }]);
    expect(await logs(paciente, 'registro_clinico')).toContain('criar');
  });

  it('a recepção (sem profissional) não registra: 403', async () => {
    expect((await recepcao.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap })).status).toBe(403);
  });

  it('com a lotação de outro profissional: 422', async () => {
    const r = await outroMedico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ message: 'A lotação não é do profissional logado' });
  });

  it('código que não existe, ou que não vale no dia do atendimento: 422 e nada gravado', async () => {
    const antes = (await dono.query('select count(*)::int as n from registro_clinico where atendimento_id = $1', [atend])).rows[0] as { n: number };
    for (const codigo of ['Z00000', 'U999']) {
      const r = await medico.post(`/atendimentos/${atend}/registros`, {
        autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap, codigos: [{ sistema: 'CID10', codigo }],
      });
      expect(r.status).toBe(422);
    }
    const depois = (await dono.query('select count(*)::int as n from registro_clinico where atendimento_id = $1', [atend])).rows[0] as { n: number };
    expect(depois.n).toBe(antes.n);
  });

  it('o código vale pela data do atendimento, não pela data em que é digitado', async () => {
    const codigos = [{ sistema: 'CID10', codigo: 'U998' }];
    const antigo = id(await recepcao.post('/atendimentos', atendimento({ inicio: diasAtras(3) })));
    expect((await medico.post(`/atendimentos/${antigo}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap, codigos })).status).toBe(201);
    expect((await medico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: soap, codigos })).status).toBe(422);
  });

  it('conteúdo vazio ou tipo fora do padrão: 400', async () => {
    expect((await medico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: {} })).status).toBe(400);
    expect((await medico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'SOAP!', conteudo: soap })).status).toBe(400);
  });
});

describe('correção', () => {
  let atend: string;
  let original: string;

  beforeAll(async () => {
    atend = id(await recepcao.post('/atendimentos', atendimento()));
    original = id(await medico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: { s: 'texto original' } }));
  });

  it('é um registro novo que aponta para o anterior; o anterior continua lá', async () => {
    const r = await medico.post(`/atendimentos/${atend}/registros`, {
      autorLotacaoId: lotacao, tipo: 'soap', conteudo: { s: 'texto corrigido' }, substituiId: original,
    });
    expect(r.status).toBe(201);
    const leitura = await medico.get(`/atendimentos/${atend}`);
    const registros = (leitura.body as { registros: { id: string; corrigidoPor: string | null; conteudo: unknown }[] }).registros;
    expect(registros.find((x) => x.id === original)).toMatchObject({ corrigidoPor: id(r), conteudo: { s: 'texto original' } });
    expect(await logs(paciente, 'registro_clinico')).toContain('corrigir');
  });

  it('o mesmo registro não é corrigido duas vezes: 409', async () => {
    const r = await medico.post(`/atendimentos/${atend}/registros`, {
      autorLotacaoId: lotacao, tipo: 'soap', conteudo: { s: 'outra versão' }, substituiId: original,
    });
    expect(r.status).toBe(409);
  });

  it('não corrige registro de outro atendimento: 422', async () => {
    const outro = id(await recepcao.post('/atendimentos', atendimento()));
    const r = await medico.post(`/atendimentos/${outro}/registros`, {
      autorLotacaoId: lotacao, tipo: 'adendo', conteudo: { s: 'x' }, substituiId: original,
    });
    expect(r.status).toBe(422);
  });

  it('não há rota para alterar ou apagar registro', async () => {
    const token = await assinar({ sub: 'qualquer' });
    for (const metodo of ['put', 'patch', 'delete'] as const) {
      const r = await http(app)[metodo](`/atendimentos/${atend}/registros/${original}`).set('authorization', `Bearer ${token}`);
      expect(r.status).toBe(404);
    }
  });
});

describe('leitura e integridade', () => {
  let atend: string;
  let registro: string;

  beforeAll(async () => {
    atend = id(await recepcao.post('/atendimentos', atendimento()));
    registro = id(await medico.post(`/atendimentos/${atend}/registros`, { autorLotacaoId: lotacao, tipo: 'soap', conteudo: { s: 'íntegro', n: 1.5 } }));
  });

  it('a leitura confere o hash e vai para o log', async () => {
    const r = await medico.get(`/atendimentos/${atend}`);
    expect(r.status).toBe(200);
    expect((r.body as { registros: { integro: boolean }[] }).registros).toEqual([expect.objectContaining({ id: registro, integro: true })]);
    expect(await logs(paciente, 'atendimento')).toContain('ler');
  });

  it('conteúdo adulterado no banco aparece como não íntegro', async () => {
    await comGatilhoDesligado(dono, async (c) => {
      await c.query(`update registro_clinico set conteudo = '{"s": "adulterado", "n": 1.5}' where id = $1`, [registro]);
    });
    const r = await medico.get(`/atendimentos/${atend}`);
    expect((r.body as { registros: { integro: boolean }[] }).registros[0]).toMatchObject({ integro: false });
  });

  it('outro tenant não lê o atendimento: 404', async () => {
    expect((await recepcaoB.get(`/atendimentos/${atend}`)).status).toBe(404);
  });

  it('prontuário do paciente: atendimentos do mais recente para o mais antigo, com log', async () => {
    const r = await recepcao.get(`/pacientes/${paciente}/atendimentos`);
    expect(r.status).toBe(200);
    const inicios = (r.body as { inicio: string }[]).map((a) => Date.parse(a.inicio));
    expect(inicios).toEqual([...inicios].sort((x, y) => y - x));
    expect(await logs(paciente, 'prontuario')).toContain('ler');
    expect((await recepcaoB.get(`/pacientes/${paciente}/atendimentos`)).status).toBe(404);
  });
});
