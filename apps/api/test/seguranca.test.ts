// Log de segurança: cada negação vira uma linha JSON (para o Wazuh), fora
// da transação, sem token e sem dado de paciente. Acesso permitido não loga.
import { randomUUID } from 'node:crypto';
import { Controller, Get, Inject, type INestApplication, Param } from '@nestjs/common';
import { generateKeyPair } from 'jose';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AcessaPaciente, AuditoriaModule, AuditoriaService } from '../src/modulos/auditoria/index.js';
import { conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, http, limparTenants } from './apoio.js';

@Controller('teste-seguranca')
class RotasDeTeste {
  constructor(@Inject(AuditoriaService) private readonly auditoria: AuditoriaService) {}

  @AcessaPaciente()
  @Get('quebra-sem-motivo/:id')
  async quebraSemMotivo(@Param('id') id: string) {
    await this.auditoria.registrar({ acao: 'quebra_de_vidro', recurso: 'paciente', pacienteId: id });
  }

  @AcessaPaciente()
  @Get('sem-auditoria')
  semAuditoria() {
    return { ok: true };
  }
}

type Linha = Record<string, unknown>;
const linhas: string[] = [];
const eventos = (): Linha[] => linhas.map((l) => JSON.parse(l) as Linha);

let app: INestApplication;
let dono: pg.Pool;
let emissor: Awaited<ReturnType<typeof emissorLocal>>;
let tenantA: string;
let tenantB: string;
let usuario: { id: string; sub: string };

beforeAll(async () => {
  emissor = await emissorLocal();
  app = await criarApp(configuracaoTeste(), emissor.chaves, {
    controllers: [RotasDeTeste],
    imports: [AuditoriaModule],
    logSeguranca: (linha) => linhas.push(linha),
  });
  dono = conexaoDono();
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  usuario = await criarUsuario(dono, tenantA);
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

beforeEach(() => {
  linhas.length = 0;
});

async function pedir(caminho: string, opcoes: { token?: string; tenant?: string } = {}) {
  let r = http(app).get(caminho).set('user-agent', 'teste-seguranca');
  if (opcoes.token !== undefined) r = r.set('authorization', `Bearer ${opcoes.token}`);
  if (opcoes.tenant !== undefined) r = r.set('x-tenant-id', opcoes.tenant);
  return (await r).status;
}

/** Exatamente um evento, com o nome e o status esperados, e os campos comuns. */
function umEvento(evento: string, status: number): Linha {
  expect(eventos()).toHaveLength(1);
  const linha = eventos()[0]!;
  expect(linha).toMatchObject({ pep_log: 'seguranca', evento, status, metodo: 'GET', user_agent: 'teste-seguranca' });
  expect(new Date(linha.ocorrido_em as string).toISOString()).toBe(linha.ocorrido_em);
  expect(linha.ip).toMatch(/127\.0\.0\.1|::1/);
  return linha;
}

describe('negações de autenticação', () => {
  it('sem token: token_ausente, 401', async () => {
    expect(await pedir('/eu', { tenant: tenantA })).toBe(401);
    expect(umEvento('token_ausente', 401)).toMatchObject({ caminho: '/eu' });
  });

  it('token expirado: token_invalido com o motivo, e sem o token no log', async () => {
    const token = await emissor.assinar({ sub: usuario.sub }, { expiraEm: '-1m' });
    expect(await pedir('/eu', { token, tenant: tenantA })).toBe(401);
    expect(umEvento('token_invalido', 401)).toMatchObject({ motivo: 'ERR_JWT_EXPIRED' });
    expect(linhas[0]).not.toContain(token);
  });

  it('assinatura de outra chave: token_invalido', async () => {
    const { privateKey } = await generateKeyPair('RS256');
    const token = await emissor.assinar({ sub: usuario.sub }, { chave: privateKey });
    expect(await pedir('/eu', { token, tenant: tenantA })).toBe(401);
    expect(umEvento('token_invalido', 401)).toMatchObject({ motivo: 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED' });
  });

  it('audiência errada: token_invalido dizendo qual claim', async () => {
    const token = await emissor.assinar({ sub: usuario.sub, aud: 'outro-sistema' });
    expect(await pedir('/eu', { token, tenant: tenantA })).toBe(401);
    expect(umEvento('token_invalido', 401)).toMatchObject({ motivo: 'ERR_JWT_CLAIM_VALIDATION_FAILED (aud)' });
  });

  it('login sem OTP: sem_mfa, 403, com o sub', async () => {
    const token = await emissor.assinar({ sub: usuario.sub, amr: ['pwd'] });
    expect(await pedir('/eu', { token, tenant: tenantA })).toBe(403);
    expect(umEvento('sem_mfa', 403)).toMatchObject({ sub: usuario.sub, motivo: 'amr=["pwd"]' });
  });
});

describe('negações de tenant', () => {
  it('cabeçalho inválido: tenant_invalido, 400, com o valor cortado', async () => {
    const token = await emissor.assinar({ sub: usuario.sub });
    expect(await pedir('/eu', { token, tenant: 'x'.repeat(5000) })).toBe(400);
    const linha = umEvento('tenant_invalido', 400);
    expect((linha.tenant_id as string).length).toBeLessThanOrEqual(201);
  });

  it('tenant alheio: tenant_negado, 403, registrado apesar do rollback', async () => {
    const token = await emissor.assinar({ sub: usuario.sub });
    expect(await pedir('/eu', { token, tenant: tenantB })).toBe(403);
    expect(umEvento('tenant_negado', 403)).toMatchObject({ sub: usuario.sub, tenant_id: tenantB });
  });
});

describe('negações dentro da requisição', () => {
  it('quebra de vidro sem motivo: quebra_de_vidro_negada, 400, sem o id do paciente', async () => {
    const token = await emissor.assinar({ sub: usuario.sub });
    const paciente = randomUUID();
    expect(await pedir(`/teste-seguranca/quebra-sem-motivo/${paciente}`, { token, tenant: tenantA })).toBe(400);
    expect(umEvento('quebra_de_vidro_negada', 400)).toMatchObject({ usuario_id: usuario.id, tenant_id: tenantA });
    // O caminho da rota de teste tem o id; o que importa é nenhum campo próprio levar dado de paciente
    expect(Object.keys(eventos()[0]!)).not.toContain('paciente_id');
  });

  it('rota de paciente sem auditoria: auditoria_ausente, 500', async () => {
    const token = await emissor.assinar({ sub: usuario.sub });
    expect(await pedir('/teste-seguranca/sem-auditoria', { token, tenant: tenantA })).toBe(500);
    umEvento('auditoria_ausente', 500);
  });
});

describe('acesso permitido', () => {
  it('não gera linha no log de segurança', async () => {
    const token = await emissor.assinar({ sub: usuario.sub });
    expect(await pedir('/eu', { token, tenant: tenantA })).toBe(200);
    expect(await pedir('/saude')).toBe(200);
    expect(linhas).toHaveLength(0);
  });
});
