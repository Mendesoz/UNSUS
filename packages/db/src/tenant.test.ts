// Integração contra o Postgres do compose (banco pep_teste, criado pelo
// "make db-test"). Nunca com mock: o que se testa aqui é a RLS de verdade.
import { randomUUID } from 'node:crypto';
import { gerarCpf } from '@pep/dominio';
import { eq, inArray, sql } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarBanco } from './conexao.js';
import { paciente } from './gerado/schema.js';
import { comTenant } from './tenant.js';

const base = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  database: process.env.PEP_BANCO_TESTE ?? 'pep_teste',
};

// O dono prepara os dados (tenant é global e a aplicação não grava nele)
const dono = new pg.Pool({ ...base, user: process.env.POSTGRES_USER, password: process.env.POSTGRES_PASSWORD });
// Uma conexão só, para provar que o tenant não sobra na conexão reaproveitada
const app = criarBanco({ ...base, user: 'pep_app', password: process.env.PEP_APP_PASSWORD, max: 1 });

const tenantA = randomUUID();
const tenantB = randomUUID();
const pacienteA = randomUUID();
const pacienteB = randomUUID();

beforeAll(async () => {
  await dono.query(`insert into tenant (id, nome, tipo) values ($1, 'Teste A', 'clinica'), ($2, 'Teste B', 'clinica')`, [tenantA, tenantB]);
  await dono.query(
    `insert into paciente (id, tenant_id, nome, data_nascimento, sexo, cpf) values
       ($1, $2, 'Paciente Sintético A', '1990-01-01', 'F', $3),
       ($4, $5, 'Paciente Sintético B', '1990-01-01', 'M', $6)`,
    [pacienteA, tenantA, gerarCpf(), pacienteB, tenantB, gerarCpf()],
  );
});

afterAll(async () => {
  await dono.query('delete from paciente where tenant_id = any($1)', [[tenantA, tenantB]]);
  await dono.query('delete from tenant where id = any($1)', [[tenantA, tenantB]]);
  await dono.end();
  await app.$client.end();
});

describe('comTenant', () => {
  it('conecta como pep_app', async () => {
    const r = await comTenant(app, tenantA, (tx) => tx.execute<{ usuario: string }>(sql`select current_user as usuario`));
    expect(r.rows[0]?.usuario).toBe('pep_app');
  });

  it('só devolve linhas do próprio tenant', async () => {
    const vistos = await comTenant(app, tenantA, (tx) =>
      tx.select({ id: paciente.id }).from(paciente).where(inArray(paciente.id, [pacienteA, pacienteB])),
    );
    expect(vistos).toEqual([{ id: pacienteA }]);
  });

  it('não grava no tenant de outro', async () => {
    await expect(
      comTenant(app, tenantB, (tx) =>
        tx.insert(paciente).values({ tenantId: tenantA, nome: 'Intruso', dataNascimento: '2000-01-01', sexo: 'M' }),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } }); // violação de política RLS
  });

  it('desfaz tudo quando a função falha', async () => {
    const id = randomUUID();
    await expect(
      comTenant(app, tenantA, async (tx) => {
        await tx.insert(paciente).values({ id, tenantId: tenantA, nome: 'Temporário', dataNascimento: '2000-01-01', sexo: 'F' });
        throw new Error('falha proposital');
      }),
    ).rejects.toThrow('falha proposital');
    const r = await dono.query('select 1 from paciente where id = $1', [id]);
    expect(r.rowCount).toBe(0);
  });

  it('recusa tenant_id que não é uuid, antes de ir ao banco', async () => {
    await expect(comTenant(app, "' or 1=1 --", () => Promise.resolve())).rejects.toThrow('tenant_id inválido');
  });
});

describe('fora de comTenant', () => {
  it('consulta a tabela de negócio falha em vez de devolver tudo', async () => {
    // A conexão (única) já passou por comTenant nos testes acima: o tenant não pode ter sobrado
    await expect(app.select().from(paciente).where(eq(paciente.id, pacienteA))).rejects.toThrow();
  });
});
