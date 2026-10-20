import { sql } from 'drizzle-orm';
import type { Banco } from './conexao.js';

export type TransacaoTenant = Parameters<Parameters<Banco['transaction']>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Abre uma transação com app.tenant_id definido só para ela (SET LOCAL).
 * Ao terminar, com commit ou rollback, a conexão volta ao pool sem tenant:
 * fora daqui, qualquer consulta a tabela de negócio falha em vez de vazar.
 */
export async function comTenant<T>(
  banco: Banco,
  tenantId: string,
  fn: (tx: TransacaoTenant) => Promise<T>,
): Promise<T> {
  if (!UUID.test(tenantId)) throw new Error(`tenant_id inválido: ${tenantId}`);
  return banco.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}
