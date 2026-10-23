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
import type { Perfil } from '../src/infra/perfis.js';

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
  opcoes: { sub?: string; desativado?: boolean; perfil?: Perfil; profissionalId?: string } = {},
): Promise<{ id: string; sub: string }> {
  const id = randomUUID();
  const sub = opcoes.sub ?? randomUUID();
  await dono.query(
    `insert into usuario (id, tenant_id, keycloak_sub, perfil, desativado_em, profissional_id) values ($1, $2, $3, $4, $5, $6)`,
    [id, tenantId, sub, opcoes.perfil ?? 'recepcao', opcoes.desativado ? new Date() : null, opcoes.profissionalId ?? null],
  );
  return { id, sub };
}

/** Roda fn como dono, numa transação com o gatilho de imutabilidade desligado. Só para testes. */
export async function comGatilhoDesligado(dono: pg.Pool, fn: (cliente: pg.PoolClient) => Promise<void>): Promise<void> {
  const cliente = await dono.connect();
  try {
    await cliente.query('begin');
    await cliente.query('alter table registro_clinico disable trigger registro_clinico_imutavel');
    await fn(cliente);
    await cliente.query('alter table registro_clinico enable trigger registro_clinico_imutavel');
    await cliente.query('commit');
  } catch (erro) {
    await cliente.query('rollback');
    throw erro;
  } finally {
    cliente.release();
  }
}

/** Apaga tudo dos tenants de teste, na ordem das FKs (o dono ignora a RLS). */
export async function limparTenants(dono: pg.Pool, tenants: string[]): Promise<void> {
  // registro_clinico é imutável até para o dono: o gatilho é desligado só
  // dentro desta transação (DDL é transacional; ninguém mais o vê desligado)
  await comGatilhoDesligado(dono, async (cliente) => {
    for (const tabela of ['registro_codigo', 'registro_clinico', 'atendimento']) {
      await cliente.query(`delete from ${tabela} where tenant_id = any($1)`, [tenants]);
    }
  });
  for (const tabela of ['avaliacao_regra_item', 'avaliacao_regra', 'regra_config_tenant', 'log_acesso', 'paciente_cns', 'paciente', 'usuario', 'lotacao', 'profissional', 'estabelecimento']) {
    await dono.query(`delete from ${tabela} where tenant_id = any($1)`, [tenants]);
  }
  await dono.query('delete from tenant where id = any($1)', [tenants]);
}

export interface Resposta {
  status: number;
  body: unknown;
}

/** Cliente HTTP já logado como o usuário, no tenant dado. */
export function clienteDe(
  app: INestApplication,
  assinar: (claims: JWTPayload) => Promise<string>,
  usuario: { sub: string },
  tenant: string,
) {
  const enviar = async (metodo: 'get' | 'post' | 'put', caminho: string, corpo?: unknown): Promise<Resposta> => {
    let r = http(app)[metodo](caminho)
      .set('authorization', `Bearer ${await assinar({ sub: usuario.sub })}`)
      .set('x-tenant-id', tenant);
    if (corpo !== undefined) r = r.send(corpo as object);
    const resposta = await r;
    return { status: resposta.status, body: resposta.body as unknown };
  };
  return {
    get: (caminho: string) => enviar('get', caminho),
    post: (caminho: string, corpo: unknown) => enviar('post', caminho, corpo),
    put: (caminho: string, corpo?: unknown) => enviar('put', caminho, corpo),
  };
}

/**
 * Códigos de referência na tabela global de terminologias. Idempotente e sem
 * limpeza: outros testes leem a mesma tabela ao mesmo tempo.
 */
export async function garantirTerminologia(
  dono: pg.Pool,
  itens: { sistema: string; codigo: string; descricao: string; vigenteDe?: string; vigenteAte?: string }[],
): Promise<void> {
  for (const i of itens) {
    await dono.query(
      `insert into terminologia (sistema, codigo, descricao, vigente_de, vigente_ate) values ($1, $2, $3, $4, $5)
       on conflict do nothing`,
      [i.sistema, i.codigo, i.descricao, i.vigenteDe ?? '2000-01-01', i.vigenteAte ?? null],
    );
  }
}

/** CBOs usados pelos testes: dois vigentes e um que deixou de valer em 2001. */
export const CBOS_DE_TESTE = [
  { sistema: 'CBO', codigo: '225125', descricao: 'Médico clínico' },
  { sistema: 'CBO', codigo: '223505', descricao: 'Enfermeiro' },
  { sistema: 'CBO', codigo: '225199', descricao: 'Ocupação encerrada (teste)', vigenteAte: '2001-12-31' },
];
