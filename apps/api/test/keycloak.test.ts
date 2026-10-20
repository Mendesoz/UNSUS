// Ponta a ponta com o Keycloak do compose: token real, chaves buscadas no
// próprio Keycloak (JWKS remoto), usuário ligado ao tenant pelo sub.
import type { INestApplication } from '@nestjs/common';
import { apagarUsuarios, KEYCLOAK, lerToken, loginDireto, totp, criarUsuarios, type UsuarioSintetico } from '@pep/keycloak/teste';
import type pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, http, limparTenants } from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let tenant: string;
let usuarioKeycloak: UsuarioSintetico;

beforeAll(async () => {
  // Sem chaves locais: a API busca as chaves no Keycloak, como em produção
  app = await criarApp(configuracaoTeste({ emissor: `${KEYCLOAK}/realms/pep` }));
  dono = conexaoDono();
  tenant = await criarTenant(dono);
  [usuarioKeycloak] = (await criarUsuarios([{ nome: 'api-e2e', comOtp: true }])) as [UsuarioSintetico];
});

afterAll(async () => {
  await apagarUsuarios([usuarioKeycloak]);
  await limparTenants(dono, [tenant]);
  await dono.end();
  await app.close();
});

it('login real com senha + OTP dá acesso ao próprio tenant', async () => {
  const login = await loginDireto(usuarioKeycloak, { otp: totp(usuarioKeycloak.segredoOtp!) });
  expect(login.status).toBe(200);
  const token = login.corpo.access_token as string;
  const { sub } = lerToken(token) as { sub: string };
  const { id } = await criarUsuario(dono, tenant, { sub });

  const r = await http(app).get('/eu').set('authorization', `Bearer ${token}`).set('x-tenant-id', tenant);
  expect(r.status).toBe(200);
  expect((r.body as { usuarioId: string }).usuarioId).toBe(id);
});
