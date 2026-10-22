import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Contexto } from '../../infra/contexto.js';
import { LogSeguranca } from '../../infra/log-seguranca.js';
import { logAcesso } from './tabelas.js';

export type AcaoAuditada = 'ler' | 'criar' | 'alterar' | 'corrigir' | 'cancelar' | 'imprimir' | 'exportar' | 'quebra_de_vidro';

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
  constructor(
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(LogSeguranca) private readonly logSeguranca: LogSeguranca,
  ) {}

  async registrar(registro: RegistroDeAcesso): Promise<void> {
    const { tx, tenantId, usuario, origem, auditoria } = this.contexto.atual;
    if (registro.acao === 'quebra_de_vidro' && !registro.motivo?.trim()) {
      this.logSeguranca.registrar('quebra_de_vidro_negada', {
        status: 400, origem, tenantId, usuarioId: usuario.id, motivo: 'sem justificativa',
      });
      throw new BadRequestException('Quebra de vidro exige motivo');
    }
    await tx.insert(logAcesso).values({
      tenantId,
      usuarioId: usuario.id,
      pacienteId: registro.pacienteId ?? null,
      acao: registro.acao,
      recurso: registro.recurso,
      motivo: registro.motivo ?? null,
      ip: origem.ip,
    });
    auditoria.registros++;
  }
}
