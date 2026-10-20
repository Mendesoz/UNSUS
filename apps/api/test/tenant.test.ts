// Tenant da requisição: vem do cabeçalho X-Tenant-Id e só vale se o usuário
// existir (ativo) naquele tenant, o que a própria RLS confere.
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, http, limparTenants } from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let assinar: Awaited<ReturnType<typeof emissorLocal>>['assinar'];
let tenantA: string;
let tenantB: string;
let usuarioA: { id: string; sub: string };
let usuarioB: { id: string; sub: string };
let desativado: { id: string; sub: string };

beforeAll(async () => {
  const emissor = await emissorLocal();
  assinar = emissor.assinar;
  app = await criarApp(configuracaoTeste(), emissor.chaves);
  dono = conexaoDono();
  tenantA = await criarTenant(dono);
  tenantB = await criarTenant(dono);
  usuarioA = await criarUsuario(dono, tenantA);
  usuarioB = await criarUsuario(dono, tenantB);
  desativado = await criarUsuario(dono, tenantA, { desativado: true });
});

afterAll(async () => {
  await limparTenants(dono, [tenantA, tenantB]);
  await dono.end();
  await app.close();
});

/** GET /eu como o usuário (sub) pedindo o tenant; devolve status e corpo. */
async function eu(sub: string, tenant?: string): Promise<{ status: number; body: unknown }> {
  const r = http(app).get('/eu').set('authorization', `Bearer ${await assinar({ sub })}`);
  const resposta = await (tenant === undefined ? r : r.set('x-tenant-id', tenant));
  return { status: resposta.status, body: resposta.body as unknown };
}

describe('cabeçalho X-Tenant-Id', () => {
  it('ausente: 400', async () => {
    expect((await eu(usuarioA.sub)).status).toBe(400);
  });

  it('que não é uuid: 400', async () => {
    expect((await eu(usuarioA.sub, "' or 1=1 --")).status).toBe(400);
  });
});

describe('vínculo com o tenant', () => {
  it('usuário no próprio tenant: 200 com os dados dele', async () => {
    const r = await eu(usuarioA.sub, tenantA);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ usuarioId: usuarioA.id, tenantId: tenantA, perfil: 'recepcao', profissionalId: null });
  });

  it('usuário de A pedindo o tenant B: 403', async () => {
    expect((await eu(usuarioA.sub, tenantB)).status).toBe(403);
  });

  it('tenant que não existe: 403', async () => {
    expect((await eu(usuarioA.sub, randomUUID())).status).toBe(403);
  });

  it('login sem usuário em nenhum tenant: 403', async () => {
    expect((await eu(randomUUID(), tenantA)).status).toBe(403);
  });

  it('usuário desativado: 403', async () => {
    expect((await eu(desativado.sub, tenantA)).status).toBe(403);
  });
});

describe('isolamento entre requisições', () => {
  it('requisições simultâneas de tenants diferentes não se misturam', async () => {
    const pedidos = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? { u: usuarioA, t: tenantA } : { u: usuarioB, t: tenantB }));
    const respostas = await Promise.all(pedidos.map(async ({ u, t }) => ({ t, r: await eu(u.sub, t) })));
    for (const { t, r } of respostas) {
      expect(r.status).toBe(200);
      expect((r.body as { tenantId: string }).tenantId).toBe(t);
    }
  });
});
