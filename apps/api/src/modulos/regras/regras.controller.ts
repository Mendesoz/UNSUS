import { Body, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { CONTEXTOS, type Contexto } from '@pep/regras';
import { z } from 'zod';
import { esquemas, hojeIso, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { RegrasService } from './regras.service.js';

const contexto = z.enum(CONTEXTOS as [Contexto, ...Contexto[]]);
const codigo = z.string().regex(/^[a-z0-9_.]{1,100}$/, 'Código de regra inválido');

export const configuracao = z.strictObject({
  ligada: z.boolean(),
  /** A partir de quando vale; sem ela, hoje */
  vigenteDe: esquemas.data.optional(),
});

@Controller('regras')
export class RegrasController {
  constructor(@Inject(RegrasService) private readonly servico: RegrasService) {}

  /** Regras de um contexto vigentes na data (padrão: hoje), com o estado para o tenant. */
  @Get()
  listar(@Query('contexto') c?: string, @Query('data') data?: string) {
    return this.servico.listar(validar(contexto, c), data === undefined ? hojeIso() : validar(esquemas.data, data));
  }

  /** Só o gestor, e só regras de nível padrao ou opcional (D4). */
  @Perfis('gestor')
  @Post(':codigo/configuracao')
  configurar(@Param('codigo') c: string, @Body() corpo: unknown) {
    const dados = validar(configuracao, corpo);
    return this.servico.configurar(validar(codigo, c), { ligada: dados.ligada, vigenteDe: dados.vigenteDe ?? hojeIso() });
  }
}
