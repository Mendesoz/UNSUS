import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Contexto } from '../../infra/contexto.js';
import { tenant } from './tabelas.js';

export interface ConferenciaDePrazo {
  /** O início está dentro do prazo de registro tardio do tenant */
  dentro: boolean;
  /** Prazo do tenant em dias (7 por padrão) */
  dias: number;
}

@Injectable()
export class TenantService {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  /**
   * Regra 8 do CLAUDE.md: o início de um atendimento pode estar no passado
   * até o prazo do tenant (tenant.prazo_registro_tardio). A comparação é feita
   * no banco, com o relógio do banco.
   */
  async conferirPrazoRegistroTardio(inicio: string): Promise<ConferenciaDePrazo> {
    const { tx, tenantId } = this.contexto.atual;
    const r = await tx.execute<{ dentro: boolean; dias: number }>(sql`
      select ${inicio}::timestamptz >= now() - ${tenant.prazoRegistroTardio} as dentro,
             (extract(epoch from ${tenant.prazoRegistroTardio}) / 86400)::float8 as dias
        from ${tenant} where ${tenant.id} = ${tenantId}`);
    const linha = r.rows[0];
    if (!linha) throw new Error('Tenant da requisição não encontrado');
    return { dentro: linha.dentro, dias: Number(linha.dias) };
  }
}
