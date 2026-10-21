import { Inject, Injectable } from '@nestjs/common';
import { Contexto } from '../../infra/contexto.js';
import { logAcesso } from './tabelas.js';

export type AcaoAuditada = 'ler' | 'criar' | 'corrigir' | 'imprimir' | 'exportar' | 'quebra_de_vidro';

export interface RegistroDeAcesso {
  acao: AcaoAuditada;
  /** O que foi acessado: paciente, registro_clinico, prontuario_fhir... */
  recurso: string;
  pacienteId?: string | null;
  /** Obrigatório na quebra de vidro */
  motivo?: string;
}

/**
 * Log de acesso a dado de paciente (regra 3 do CLAUDE.md). Grava na mesma
 * transação da requisição: se o log falhar, a operação falha junto, e se a
 * operação for desfeita, o log também é. log_acesso é append-only para a
 * aplicação (sem UPDATE nem DELETE).
 */
@Injectable()
export class AuditoriaService {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  async registrar(registro: RegistroDeAcesso): Promise<void> {
    if (registro.acao === 'quebra_de_vidro' && !registro.motivo?.trim()) {
      throw new Error('Quebra de vidro exige motivo');
    }
    const { tx, tenantId, usuario, ip, auditoria } = this.contexto.atual;
    await tx.insert(logAcesso).values({
      tenantId,
      usuarioId: usuario.id,
      pacienteId: registro.pacienteId ?? null,
      acao: registro.acao,
      recurso: registro.recurso,
      motivo: registro.motivo ?? null,
      ip,
    });
    auditoria.registros++;
  }
}
