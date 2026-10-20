import { Injectable } from '@nestjs/common';
import type { TransacaoTenant } from '@pep/db';
import { and, eq, isNull } from 'drizzle-orm';
import { usuario } from './tabelas.js';

export interface UsuarioAtual {
  id: string;
  tenantId: string;
  perfil: string;
  profissionalId: string | null;
}

@Injectable()
export class UsuarioService {
  /**
   * Usuário ativo com este login no tenant da transação. Recebe a transação
   * porque roda antes do contexto da requisição existir (é ele que o monta).
   */
  async buscarAtivoPorSub(tx: TransacaoTenant, sub: string): Promise<UsuarioAtual | null> {
    const [encontrado] = await tx
      .select({ id: usuario.id, tenantId: usuario.tenantId, perfil: usuario.perfil, profissionalId: usuario.profissionalId })
      .from(usuario)
      .where(and(eq(usuario.keycloakSub, sub), isNull(usuario.desativadoEm)));
    return encontrado ?? null;
  }
}
