import { type DynamicModule, Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { type Banco, criarBanco } from '@pep/db';
import { createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';
import type { Configuracao } from './configuracao.js';
import { AutenticacaoGuard, CHAVES_OIDC, CONFIGURACAO } from './infra/autenticacao.js';
import { Contexto } from './infra/contexto.js';
import { BANCO, TransacaoInterceptor } from './infra/transacao.js';
import { AuditoriaModule } from './modulos/auditoria/index.js';
import { NucleoModule } from './modulos/nucleo/index.js';
import { SaudeController } from './saude.controller.js';

/** Infraestrutura compartilhada por todos os módulos: configuração, banco e contexto. */
@Global()
@Module({})
class InfraModule implements OnApplicationShutdown {
  constructor(@Inject(BANCO) private readonly banco: Banco) {}

  static criar(configuracao: Configuracao, chavesOidc?: JWTVerifyGetKey): DynamicModule {
    const chaves =
      chavesOidc ?? createRemoteJWKSet(new URL(`${configuracao.oidc.emissor}/protocol/openid-connect/certs`));
    const provedores = [
      { provide: CONFIGURACAO, useValue: configuracao },
      { provide: CHAVES_OIDC, useValue: chaves },
      { provide: BANCO, useFactory: () => criarBanco(configuracao.banco) },
      Contexto,
    ];
    return { module: InfraModule, providers: provedores, exports: provedores };
  }

  async onApplicationShutdown() {
    await this.banco.$client.end();
  }
}

@Module({})
export class AppModule {
  /** chavesOidc só é passado nos testes, para assinar tokens com uma chave local. */
  static criar(configuracao: Configuracao, opcoes: { chavesOidc?: JWTVerifyGetKey } = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [InfraModule.criar(configuracao, opcoes.chavesOidc), AuditoriaModule, NucleoModule],
      controllers: [SaudeController],
      providers: [
        // Ordem do Nest: guard (quem é) antes do interceptor (em qual tenant)
        { provide: APP_GUARD, useClass: AutenticacaoGuard },
        { provide: APP_INTERCEPTOR, useClass: TransacaoInterceptor },
      ],
    };
  }
}
