import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Banco, comTenant } from '@pep/db';
import { ehUuid } from '@pep/dominio';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { UsuarioService } from '../modulos/nucleo/index.js';
import type { RequisicaoAutenticada } from './autenticacao.js';
import { Contexto } from './contexto.js';
import { PUBLICO } from './publico.js';

export const BANCO = Symbol('BANCO');

/**
 * Uma transação por requisição, com o tenant do cabeçalho X-Tenant-Id.
 * O vínculo do usuário com o tenant é conferido pela própria RLS: dentro da
 * transação do tenant pedido, só aparece o usuario daquele tenant.
 */
@Injectable()
export class TransacaoInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(UsuarioService) private readonly usuarios: UsuarioService,
  ) {}

  intercept(execucao: ExecutionContext, proximo: CallHandler<unknown>): Observable<unknown> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, [execucao.getHandler(), execucao.getClass()])) {
      return proximo.handle();
    }
    const requisicao = execucao.switchToHttp().getRequest<RequisicaoAutenticada>();
    const tenantId = requisicao.header('x-tenant-id');
    if (!tenantId || !ehUuid(tenantId)) throw new BadRequestException('Cabeçalho X-Tenant-Id ausente ou inválido');

    return from(
      comTenant(this.banco, tenantId, async (tx) => {
        const usuario = await this.usuarios.buscarAtivoPorSub(tx, requisicao.identidade.sub);
        if (!usuario) throw new ForbiddenException('Sem acesso a este tenant');
        return this.contexto.executar({ tx, tenantId, usuario }, () =>
          lastValueFrom(proximo.handle(), { defaultValue: undefined }),
        );
      }),
    );
  }
}
