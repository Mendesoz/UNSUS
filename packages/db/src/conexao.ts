import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as relacoes from './gerado/relations.js';
import * as tabelas from './gerado/schema.js';

const schema = { ...tabelas, ...relacoes };

/**
 * Conexão da aplicação. Use sempre o papel pep_app (sem BYPASSRLS e sem ser
 * dono das tabelas) e acesse dados de negócio só por dentro de comTenant().
 */
export function criarBanco(config: pg.PoolConfig) {
  return drizzle({ client: new pg.Pool(config), schema });
}

export type Banco = ReturnType<typeof criarBanco>;
