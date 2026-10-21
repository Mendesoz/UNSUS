// Apoio dos testes da API: app montado com chaves locais, tokens com as
// claims que o teste quiser, e dados preparados como dono do banco.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createLocalJWKSet, exportJWK, generateKeyPair, type JWTPayload, type JWTVerifyGetKey, SignJWT } from 'jose';
import pg from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import type { Configuracao } from '../src/configuracao.js';
import type { DestinoLogSeguranca } from '../src/infra/log-seguranca.js';

export const EMISSOR_TESTE = 'http://emissor.teste/realms/pep';

export function configuracaoTeste(oidc: Partial<Configuracao['oidc']> = {}): Configuracao {
  return {
    porta: 0,
    host: '127.0.0.1',
    banco: {
      host: process.env.PGHOST ?? 'localhost',
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      database: process.env.PEP_BANCO_TESTE ?? 'pep_teste',
      user: 'pep_app',
      password: process.env.PEP_APP_PASSWORD ?? '',
    },
    oidc: { emissor: EMISSOR_TESTE, audiencia: 'pep-api', ...oidc },
  };
}

/**
 * extras: controllers e módulos só de teste, e o destino do log de segurança
 * (por padrão descartado, para não poluir a saída dos testes).
 */
export async function criarApp(
  configuracao: Configuracao,
  chavesOidc?: JWTVerifyGetKey,
  extras: { controllers?: Type<unknown>[]; imports?: Type<unknown>[]; logSeguranca?: DestinoLogSeguranca } = {},
): Promise<INestApplication> {
  const destinoLogSeguranca = extras.logSeguranca ?? (() => undefined);
  const modulo = await Test.createTestingModule({
    imports: [
      AppModule.criar(configuracao, chavesOidc ? { chavesOidc, destinoLogSeguranca } : { destinoLogSeguranca }),
      ...(extras.imports ?? []),
    ],
    controllers: extras.controllers ?? [],
  }).compile();
  const app = modulo.createNestApplication({ logger: false });
  await app.init();
  return app;
}

/** Cliente HTTP do supertest para o app (o Nest tipa o servidor como any). */
export const http = (app: INestApplication) => request(app.getHttpServer() as Server);

/** Par de chaves local, no papel do Keycloak, para assinar tokens de teste. */
export async function emissorLocal() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'teste', alg: 'RS256', use: 'sig' };
  const chaves = createLocalJWKSet({ keys: [jwk] });
  const assinar = (claims: JWTPayload, opcoes: { expiraEm?: string; chave?: Parameters<SignJWT['sign']>[0] } = {}) =>
    new SignJWT({ aud: 'pep-api', iss: EMISSOR_TESTE, amr: ['pwd', 'otp'], ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'teste' })
      .setIssuedAt()
      .setExpirationTime(opcoes.expiraEm ?? '5m')
      .sign(opcoes.chave ?? privateKey);
  return { chaves, assinar };
}

/** Conexão como dono, só para preparar e limpar dados de teste. */
export function conexaoDono() {
  const c = configuracaoTeste().banco;
  return new pg.Pool({ ...c, user: process.env.POSTGRES_USER, password: process.env.POSTGRES_PASSWORD });
}

export async function criarTenant(dono: pg.Pool): Promise<string> {
  const id = randomUUID();
  await dono.query(`insert into tenant (id, nome, tipo) values ($1, 'Clínica Sintética', 'clinica')`, [id]);
  return id;
}

export async function criarUsuario(
  dono: pg.Pool,
  tenantId: string,
  opcoes: { sub?: string; desativado?: boolean } = {},
): Promise<{ id: string; sub: string }> {
  const id = randomUUID();
  const sub = opcoes.sub ?? randomUUID();
  await dono.query(
    `insert into usuario (id, tenant_id, keycloak_sub, perfil, desativado_em) values ($1, $2, $3, 'recepcao', $4)`,
    [id, tenantId, sub, opcoes.desativado ? new Date() : null],
  );
  return { id, sub };
}

export async function limparTenants(dono: pg.Pool, tenants: string[]): Promise<void> {
  await dono.query('delete from usuario where tenant_id = any($1)', [tenants]);
  await dono.query('delete from tenant where id = any($1)', [tenants]);
}
