import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

// Restrições do banco com mensagem própria. As outras recebem a mensagem genérica.
const MENSAGENS: Record<string, string> = {
  paciente_cpf_uk: 'Já existe paciente com este CPF',
  paciente_cns_numero_uk: 'Já existe paciente com este CNS',
  paciente_cns_principal_uk: 'O paciente já tem um CNS principal; tente de novo',
  profissional_tenant_id_cpf_key: 'Já existe profissional com este CPF',
  estabelecimento_tenant_id_cnes_key: 'Já existe estabelecimento com este CNES',
  lotacao_profissional_fk: 'Profissional não encontrado',
  lotacao_estabelecimento_fk: 'Estabelecimento não encontrado',
  atendimento_paciente_fk: 'Paciente não encontrado',
  registro_clinico_substitui_uk: 'Este registro já foi corrigido; corrija o mais recente',
  atendimento_cancelado_sem_registro: 'Atendimento com registro clínico não pode ser cancelado: finalize e corrija por adendo',
  atendimento_cancelado_final: 'Atendimento cancelado não muda de status',
  registro_clinico_atendimento_ativo: 'Atendimento cancelado não recebe registro clínico',
  regra_config_nivel: 'Regra exigida por lei ou pelo destino não pode ser ligada nem desligada',
  regra_config_regra_existe: 'Regra não encontrada',
};

interface ErroPostgres {
  code: string;
  constraint?: string;
}

/** Erro do Postgres, direto ou embrulhado pelo Drizzle (em cause). */
export function erroPostgres(erro: unknown): ErroPostgres | null {
  for (let atual = erro, passos = 0; atual && passos < 3; passos++) {
    if (typeof atual === 'object' && 'code' in atual && typeof atual.code === 'string' && /^[0-9A-Z]{5}$/.test(atual.code)) {
      return atual as ErroPostgres;
    }
    atual = typeof atual === 'object' && 'cause' in atual ? atual.cause : undefined;
  }
  return null;
}

/**
 * Respostas de erro da API. Violação de unicidade vira 409; referência a
 * registro inexistente (inclusive de outro tenant) e regra do banco com
 * mensagem própria (CHECK ou gatilho) viram 422, sem detalhes do banco. Qualquer outro erro inesperado vira 500 e vai para o log do servidor.
 */
@Catch()
export class FiltroDeErros implements ExceptionFilter {
  private readonly logger = new Logger('Erros');

  catch(erro: unknown, host: ArgumentsHost): void {
    const resposta = host.switchToHttp().getResponse<Response>();

    if (erro instanceof HttpException) {
      const corpo = erro.getResponse();
      resposta.status(erro.getStatus()).json(typeof corpo === 'string' ? { statusCode: erro.getStatus(), message: corpo } : corpo);
      return;
    }

    const pg = erroPostgres(erro);
    if (pg?.code === '23505' || pg?.code === '23503') {
      const status = pg.code === '23505' ? 409 : 422;
      const padrao = pg.code === '23505' ? 'Já existe um registro com estes dados' : 'Referência a registro inexistente';
      resposta.status(status).json({ statusCode: status, message: MENSAGENS[pg.constraint ?? ''] ?? padrao });
      return;
    }

    // CHECK ou gatilho com regra de negócio conhecida; os outros caem no 500
    if (pg?.code === '23514' && pg.constraint && MENSAGENS[pg.constraint]) {
      resposta.status(422).json({ statusCode: 422, message: MENSAGENS[pg.constraint] });
      return;
    }

    this.logger.error(erro instanceof Error ? (erro.stack ?? erro.message) : String(erro));
    resposta.status(500).json({ statusCode: 500, message: 'Erro interno' });
  }
}
