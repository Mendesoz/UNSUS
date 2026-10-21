// Auditoria de acesso (regra 3 do CLAUDE.md): o log é gravado na mesma
// transação do acesso, e dado de paciente não sai sem log.
import { randomUUID } from 'node:crypto';
import { Controller, Get, Inject, type INestApplication, Param, Post } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Contexto } from '../src/infra/contexto.js';
import { AcessaPaciente, AuditoriaModule, AuditoriaService } from '../src/modulos/auditoria/index.js';
import { conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, http, limparTenants } from './apoio.js';

// Rotas só de teste, no papel de um módulo que lê dado de paciente
@Controller('teste-auditoria')
class RotasDeTeste {
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  private async nomeDoPaciente(id: string) {
    const r = await this.contexto.atual.tx.execute<{ nome: string }>(sql`select nome from paciente where id = ${id}`);
    return r.rows[0]?.nome;
  }

  @AcessaPaciente()
  @Get('auditada/:id')
  async auditada(@Param('id') id: string) {
    await this.auditoria.registrar({ acao: 'ler', recurso: 'paciente', pacienteId: id });
    return { nome: await this.nomeDoPaciente(id) };
  }

  @AcessaPaciente()
  @Get('esquecida/:id')
  async esquecida(@Param('id') id: string) {
    return { nome: await this.nomeDoPaciente(id) };
  }

  @AcessaPaciente()
  @Get('log-falha/:id')
  async logFalha(@Param('id') id: string) {
    const nome = await this.nomeDoPaciente(id);
    await this.auditoria.registrar({ acao: 'ler', recurso: 'paciente', pacienteId: 'nao-e-uuid' });
    return { nome };
  }

  @AcessaPaciente()
  @Post('cria-e-falha/:id')
  async criaEFalha(@Param('id') id: string) {
    const { tx, tenantId } = this.contexto.atual;
    await this.auditoria.registrar({ acao: 'criar', recurso: 'paciente', pacienteId: id });
    await tx.execute(sql`insert into paciente (id, tenant_id, nome, data_nascimento, sexo)
                         values (${id}, ${tenantId}, 'Paciente Sintético', '2000-01-01', 'F')`);
    throw new Error('falha depois de gravar');
  }

  @AcessaPaciente()
  @Post('quebra-de-vidro/:id')
  async quebraDeVidro(@Param('id') id: string) {
    await this.auditoria.registrar({ acao: 'quebra_de_vidro', recurso: 'paciente', pacienteId: id, motivo: '  ' });
    return { nome: await this.nomeDoPaciente(id) };
  }
}

let app: INestApplication;
let dono: pg.Pool;
let assinar: Awaited<ReturnType<typeof emissorLocal>>['assinar'];
let tenant: string;
let usuario: { id: string; sub: string };
const paciente = randomUUID();
const NOME = 'Paciente Sintético Auditado';

beforeAll(async () => {
  const emissor = await emissorLocal();
  assinar = emissor.assinar;
  app = await criarApp(configuracaoTeste(), emissor.chaves, { controllers: [RotasDeTeste], imports: [AuditoriaModule] });
  dono = conexaoDono();
  tenant = await criarTenant(dono);
  usuario = await criarUsuario(dono, tenant);
  await dono.query(
    `insert into paciente (id, tenant_id, nome, data_nascimento, sexo) values ($1, $2, $3, '1980-01-01', 'F')`,
    [paciente, tenant, NOME],
  );
});

afterAll(async () => {
  // log_acesso é append-only só para a aplicação; o dono limpa os dados de teste
  await dono.query('delete from log_acesso where tenant_id = $1', [tenant]);
  await dono.query('delete from paciente where tenant_id = $1', [tenant]);
  await limparTenants(dono, [tenant]);
  await dono.end();
  await app.close();
});

async function chamar(metodo: 'get' | 'post', caminho: string) {
  const r = await http(app)[metodo](`/teste-auditoria/${caminho}`)
    .set('authorization', `Bearer ${await assinar({ sub: usuario.sub })}`)
    .set('x-tenant-id', tenant);
  return { status: r.status, texto: r.text };
}

async function logsDoPaciente(id: string) {
  const r = await dono.query<{ usuario_id: string; tenant_id: string; acao: string; recurso: string; ip: string | null }>(
    'select usuario_id, tenant_id, acao, recurso, host(ip) as ip from log_acesso where paciente_id = $1',
    [id],
  );
  return r.rows;
}

describe('registro de acesso', () => {
  it('grava quem, onde, o quê e de qual IP, junto com a leitura', async () => {
    const r = await chamar('get', `auditada/${paciente}`);
    expect(r.status).toBe(200);
    expect(r.texto).toContain(NOME);
    const logs = await logsDoPaciente(paciente);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ usuario_id: usuario.id, tenant_id: tenant, acao: 'ler', recurso: 'paciente' });
    expect(logs[0]?.ip).toMatch(/127\.0\.0\.1|::1/);
  });
});

describe('dado de paciente não sai sem log', () => {
  it('rota marcada que esquece de auditar responde 500 e não entrega o dado', async () => {
    const antes = (await logsDoPaciente(paciente)).length;
    const r = await chamar('get', `esquecida/${paciente}`);
    expect(r.status).toBe(500);
    expect(r.texto).not.toContain(NOME);
    expect(await logsDoPaciente(paciente)).toHaveLength(antes);
  });

  it('se gravar o log falha, a requisição falha e não entrega o dado', async () => {
    const r = await chamar('get', `log-falha/${paciente}`);
    expect(r.status).toBe(500);
    expect(r.texto).not.toContain(NOME);
  });

  it('se a operação falha depois do log, o log e a escrita são desfeitos juntos', async () => {
    const novo = randomUUID();
    const r = await chamar('post', `cria-e-falha/${novo}`);
    expect(r.status).toBe(500);
    expect(await logsDoPaciente(novo)).toHaveLength(0);
    expect((await dono.query('select 1 from paciente where id = $1', [novo])).rowCount).toBe(0);
  });

  it('quebra de vidro sem motivo é recusada', async () => {
    const antes = (await logsDoPaciente(paciente)).length;
    const r = await chamar('post', `quebra-de-vidro/${paciente}`);
    expect(r.status).toBe(500);
    expect(r.texto).not.toContain(NOME);
    expect(await logsDoPaciente(paciente)).toHaveLength(antes);
  });
});
