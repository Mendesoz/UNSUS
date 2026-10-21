import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';

/** Para onde vão as linhas do log de segurança. Padrão: stdout (o Docker captura). */
export const DESTINO_LOG_SEGURANCA = Symbol('DESTINO_LOG_SEGURANCA');
export type DestinoLogSeguranca = (linha: string) => void;
export const stdout: DestinoLogSeguranca = (linha) => {
  process.stdout.write(`${linha}\n`);
};

export type EventoSeguranca =
  | 'token_ausente'
  | 'token_invalido'
  | 'sem_mfa'
  | 'tenant_invalido'
  | 'tenant_negado'
  | 'perfil_negado'
  | 'quebra_de_vidro_negada'
  | 'auditoria_ausente';

export interface OrigemRequisicao {
  ip: string | null;
  metodo: string;
  /** Só o caminho: a query string pode carregar dado */
  caminho: string;
  userAgent: string | null;
}

export function origemDe(requisicao: Request): OrigemRequisicao {
  return {
    ip: requisicao.ip ?? null,
    metodo: requisicao.method,
    caminho: requisicao.path,
    userAgent: requisicao.header('user-agent') ?? null,
  };
}

export interface DetalhesEvento {
  status: number;
  origem: OrigemRequisicao;
  sub?: string | undefined;
  /** Tenant pedido no cabeçalho, mesmo quando negado */
  tenantId?: string | undefined;
  usuarioId?: string | undefined;
  /** Motivo técnico (ex.: código de erro do JWT). Nunca o token nem dado de paciente. */
  motivo?: string | undefined;
}

// Valores que vêm do cliente (cabeçalhos) não passam deste tamanho no log
const LIMITE = 200;
const cortar = (valor: string | null | undefined) =>
  valor == null ? undefined : valor.length > LIMITE ? `${valor.slice(0, LIMITE)}…` : valor;

/**
 * Log de segurança: uma linha JSON por negação, escrita na hora e fora da
 * transação (um rollback não apaga). Feito para o SIEM (Wazuh com
 * log_format json): filtre por "pep_log":"seguranca".
 */
@Injectable()
export class LogSeguranca {
  constructor(@Inject(DESTINO_LOG_SEGURANCA) private readonly destino: DestinoLogSeguranca) {}

  registrar(evento: EventoSeguranca, detalhes: DetalhesEvento): void {
    const { origem } = detalhes;
    const linha = {
      pep_log: 'seguranca',
      ocorrido_em: new Date().toISOString(),
      evento,
      status: detalhes.status,
      metodo: origem.metodo,
      caminho: cortar(origem.caminho),
      ip: origem.ip ?? undefined,
      user_agent: cortar(origem.userAgent),
      sub: cortar(detalhes.sub),
      tenant_id: cortar(detalhes.tenantId),
      usuario_id: detalhes.usuarioId,
      motivo: cortar(detalhes.motivo),
    };
    // Um log que falha não pode derrubar a resposta de negação
    try {
      this.destino(JSON.stringify(linha));
    } catch {
      // sem destino não há o que fazer; a negação continua valendo
    }
  }
}
