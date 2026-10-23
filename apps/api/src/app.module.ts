import { type DynamicModule, Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { type Banco, criarBanco } from '@pep/db';
import { createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';
import type { Configuracao } from './configuracao.js';
import { AutenticacaoGuard, CHAVES_OIDC, CONFIGURACAO } from './infra/autenticacao.js';
import { Contexto } from './infra/contexto.js';
import { FiltroDeErros } from './infra/erros.js';
import { DESTINO_LOG_SEGURANCA, type DestinoLogSeguranca, LogSeguranca, stdout } from './infra/log-seguranca.js';
import { BANCO, TransacaoInterceptor } from './infra/transacao.js';
import { AuditoriaModule } from './modulos/auditoria/index.js';
import { CidadaoModule } from './modulos/cidadao/index.js';
import { ClinicoModule } from './modulos/clinico/index.js';
import { NucleoModule } from './modulos/nucleo/index.js';
import { PortabilidadeModule } from './modulos/portabilidade/index.js';
import { RegrasModule } from './modulos/regras/index.js';
import { TerminologiaModule } from './modulos/terminologia/index.js';
import { SaudeController } from './saude.controller.js';

/** Infraestrutura compartilhada por todos os módulos: configuração, banco e contexto. */
@Global()
@Module({})
class InfraModule implements OnApplicationShutdown {
  constructor(@Inject(BANCO) private readonly banco: Banco) {}

  static criar(configuracao: Configuracao, opcoes: OpcoesApp): DynamicModule {
    const { chavesOidc } = opcoes;
    const chaves =
      chavesOidc ?? createRemoteJWKSet(new URL(`${configuracao.oidc.emissor}/protocol/openid-connect/certs`));
    const provedores = [
      { provide: CONFIGURACAO, useValue: configuracao },
      { provide: CHAVES_OIDC, useValue: chaves },
      { provide: BANCO, useFactory: () => criarBanco(configuracao.banco) },
      { provide: DESTINO_LOG_SEGURANCA, useValue: opcoes.destinoLogSeguranca ?? stdout },
      LogSeguranca,
      Contexto,
    ];
    return { module: InfraModule, providers: provedores, exports: provedores };
  }

  async onApplicationShutdown() {
    await this.banco.$client.end();
  }
}

/** Só os testes passam opções: chaves locais e um destino que captura o log de segurança. */
export interface OpcoesApp {
  chavesOidc?: JWTVerifyGetKey;
  destinoLogSeguranca?: DestinoLogSeguranca;
}

@Module({})
export class AppModule {
  static criar(configuracao: Configuracao, opcoes: OpcoesApp = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [InfraModule.criar(configuracao, opcoes), AuditoriaModule, TerminologiaModule, NucleoModule, CidadaoModule, ClinicoModule, PortabilidadeModule, RegrasModule],
      controllers: [SaudeController],
      providers: [
        // Ordem do Nest: guard (quem é) antes do interceptor (em qual tenant)
        { provide: APP_GUARD, useClass: AutenticacaoGuard },
        { provide: APP_INTERCEPTOR, useClass: TransacaoInterceptor },
        { provide: APP_FILTER, useClass: FiltroDeErros },
      ],
    };
  }
}
