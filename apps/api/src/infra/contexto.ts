import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { TransacaoTenant } from '@pep/db';
import type { UsuarioAtual } from '../modulos/nucleo/index.js';
import type { OrigemRequisicao } from './log-seguranca.js';

export interface DadosRequisicao {
  /** Transação da requisição, já com app.tenant_id definido */
  tx: TransacaoTenant;
  tenantId: string;
  usuario: UsuarioAtual;
  /** De onde veio a requisição (IP, método, caminho), para os logs */
  origem: OrigemRequisicao;
  /** Quantos registros de auditoria a requisição já gravou */
  auditoria: { registros: number };
}

/** Dados da requisição em andamento, acessíveis pelos serviços sem passar parâmetro. */
@Injectable()
export class Contexto {
  private readonly armazenamento = new AsyncLocalStorage<DadosRequisicao>();

  executar<T>(dados: DadosRequisicao, fn: () => Promise<T>): Promise<T> {
    return this.armazenamento.run(dados, fn);
  }

  get atual(): DadosRequisicao {
    const dados = this.armazenamento.getStore();
    if (!dados) throw new Error('Acesso a dados fora de uma requisição com tenant');
    return dados;
  }
}
