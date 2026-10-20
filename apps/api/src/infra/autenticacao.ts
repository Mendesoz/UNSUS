import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { type JWTPayload, type JWTVerifyGetKey, jwtVerify } from 'jose';
import type { Configuracao } from '../configuracao.js';
import { PUBLICO } from './publico.js';

export const CONFIGURACAO = Symbol('CONFIGURACAO');
/** Chaves públicas do emissor (JWKS). Em produção vêm do Keycloak; nos testes, de um par local. */
export const CHAVES_OIDC = Symbol('CHAVES_OIDC');

export interface Identidade {
  /** sub do token: identifica o login no Keycloak (usuario.keycloak_sub) */
  sub: string;
}

export type RequisicaoAutenticada = Request & { identidade: Identidade };

/**
 * Exige um token válido do Keycloak em toda rota não pública:
 * assinatura, emissor, audiência e validade conferidos (401 se falhar),
 * e login com segundo fator, amr contendo "otp" (403 se faltar).
 */
@Injectable()
export class AutenticacaoGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CHAVES_OIDC) private readonly chaves: JWTVerifyGetKey,
    @Inject(CONFIGURACAO) private readonly configuracao: Configuracao,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, [contexto.getHandler(), contexto.getClass()])) {
      return true;
    }
    const requisicao = contexto.switchToHttp().getRequest<RequisicaoAutenticada>();
    const [tipo, token] = (requisicao.header('authorization') ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Token ausente');

    let carga: JWTPayload;
    try {
      ({ payload: carga } = await jwtVerify(token, this.chaves, {
        issuer: this.configuracao.oidc.emissor,
        audience: this.configuracao.oidc.audiencia,
        algorithms: ['RS256'],
      }));
    } catch {
      throw new UnauthorizedException('Token inválido');
    }
    if (typeof carga.sub !== 'string' || !carga.sub) throw new UnauthorizedException('Token sem sub');

    const amr = Array.isArray(carga.amr) ? carga.amr : [];
    if (!amr.includes('otp')) throw new ForbiddenException('Login sem segundo fator (MFA)');

    requisicao.identidade = { sub: carga.sub };
    return true;
  }
}
