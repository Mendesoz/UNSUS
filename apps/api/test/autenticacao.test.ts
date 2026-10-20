// Autenticação: só passa token assinado pelo emissor, para a API, dentro da
// validade e com segundo fator. Tokens assinados por um par de chaves local.
import type { INestApplication } from '@nestjs/common';
import { generateKeyPair } from 'jose';
import type pg from 'pg';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { conexaoDono, configuracaoTeste, criarApp, criarTenant, criarUsuario, emissorLocal, http, limparTenants } from './apoio.js';

let app: INestApplication;
let dono: pg.Pool;
let emissor: Awaited<ReturnType<typeof emissorLocal>>;
let tenant: string;
let sub: string;

beforeAll(async () => {
  emissor = await emissorLocal();
  app = await criarApp(configuracaoTeste(), emissor.chaves);
  dono = conexaoDono();
  tenant = await criarTenant(dono);
  ({ sub } = await criarUsuario(dono, tenant));
});

afterAll(async () => {
  await limparTenants(dono, [tenant]);
  await dono.end();
  await app.close();
});

const eu = (token?: string) => {
  const r = http(app).get('/eu').set('x-tenant-id', tenant);
  return token === undefined ? r : r.set('authorization', `Bearer ${token}`);
};

describe('rota pública', () => {
  it('/saude responde sem token', async () => {
    await http(app).get('/saude').expect(200, { status: 'ok' });
  });
});

describe('token recusado (401)', () => {
  it('sem token', async () => {
    await eu().expect(401);
  });

  it('esquema diferente de Bearer', async () => {
    await http(app).get('/eu').set('x-tenant-id', tenant).set('authorization', `Basic ${await emissor.assinar({ sub })}`).expect(401);
  });

  it('texto que não é JWT', async () => {
    await eu('isto-nao-e-um-token').expect(401);
  });

  it('assinado por outra chave', async () => {
    const { privateKey } = await generateKeyPair('RS256');
    await eu(await emissor.assinar({ sub }, { chave: privateKey })).expect(401);
  });

  it('sem assinatura (alg none)', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const agora = Math.floor(Date.now() / 1000);
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub, aud: 'pep-api', iss: 'http://emissor.teste/realms/pep', amr: ['pwd', 'otp'], exp: agora + 300 })}.`;
    await eu(token).expect(401);
  });

  it('expirado', async () => {
    await eu(await emissor.assinar({ sub }, { expiraEm: '-1m' })).expect(401);
  });

  it('para outra audiência', async () => {
    await eu(await emissor.assinar({ sub, aud: 'outro-sistema' })).expect(401);
  });

  it('de outro emissor', async () => {
    await eu(await emissor.assinar({ sub, iss: 'http://outro.emissor/realms/pep' })).expect(401);
  });
});

describe('login sem segundo fator (403)', () => {
  it('amr só com senha', async () => {
    await eu(await emissor.assinar({ sub, amr: ['pwd'] })).expect(403);
  });

  it('sem amr', async () => {
    await eu(await emissor.assinar({ sub, amr: undefined })).expect(403);
  });
});

describe('token aceito', () => {
  it('assinado pelo emissor, para a API, com senha e OTP', async () => {
    await eu(await emissor.assinar({ sub })).expect(200);
  });
});
