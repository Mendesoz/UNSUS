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
import { ACESSA_PACIENTE } from './acessa-paciente.js';
import { LogSeguranca, origemDe } from './log-seguranca.js';
import { type Perfil, PERFIS } from './perfis.js';
import { PUBLICO } from './publico.js';

export const BANCO = Symbol('BANCO');

/**
 * Uma transação por requisição, com o tenant do cabeçalho X-Tenant-Id.
 * O vínculo do usuário com o tenant é conferido pela própria RLS: dentro da
 * transação do tenant pedido, só aparece o usuario daquele tenant.
 * Rota marcada com @AcessaPaciente que termina sem registro de auditoria
 * falha, e a transação é desfeita: o dado não sai sem log.
 */
@Injectable()
export class TransacaoInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(Contexto) private readonly contexto: Contexto,
    @Inject(UsuarioService) private readonly usuarios: UsuarioService,
    @Inject(LogSeguranca) private readonly logSeguranca: LogSeguranca,
  ) {}

  intercept(execucao: ExecutionContext, proximo: CallHandler<unknown>): Observable<unknown> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, [execucao.getHandler(), execucao.getClass()])) {
      return proximo.handle();
    }
    const alvos = [execucao.getHandler(), execucao.getClass()];
    const exigeAuditoria = this.reflector.getAllAndOverride<boolean>(ACESSA_PACIENTE, alvos);
    const perfisPermitidos = this.reflector.getAllAndOverride<Perfil[] | undefined>(PERFIS, alvos);
    const requisicao = execucao.switchToHttp().getRequest<RequisicaoAutenticada>();
    const origem = origemDe(requisicao);
    const { sub } = requisicao.identidade;
    const tenantId = requisicao.header('x-tenant-id');
    if (!tenantId || !ehUuid(tenantId)) {
      this.logSeguranca.registrar('tenant_invalido', { status: 400, origem, sub, tenantId });
      throw new BadRequestException('Cabeçalho X-Tenant-Id ausente ou inválido');
    }

    return from(
      comTenant(this.banco, tenantId, async (tx) => {
        const usuario = await this.usuarios.buscarAtivoPorSub(tx, sub);
        if (!usuario) {
          // Fora da transação: o log de segurança não é desfeito pelo rollback
          this.logSeguranca.registrar('tenant_negado', { status: 403, origem, sub, tenantId });
          throw new ForbiddenException('Sem acesso a este tenant');
        }
        if (perfisPermitidos && !perfisPermitidos.includes(usuario.perfil as Perfil)) {
          this.logSeguranca.registrar('perfil_negado', {
            status: 403, origem, sub, tenantId, usuarioId: usuario.id, motivo: `perfil=${usuario.perfil}`,
          });
          throw new ForbiddenException('Seu perfil não permite esta operação');
        }
        const auditoria = { registros: 0 };
        const resposta = await this.contexto.executar({ tx, tenantId, usuario, origem, auditoria }, () =>
          lastValueFrom(proximo.handle(), { defaultValue: undefined }),
        );
        if (exigeAuditoria && auditoria.registros === 0) {
          // Erro de programação, não do usuário: 500, e alerta no log de segurança
          this.logSeguranca.registrar('auditoria_ausente', { status: 500, origem, sub, tenantId, usuarioId: usuario.id });
          throw new Error(`Rota de dado de paciente sem registro de auditoria: ${requisicao.method} ${requisicao.path}`);
        }
        return resposta;
      }),
    );
  }
}
