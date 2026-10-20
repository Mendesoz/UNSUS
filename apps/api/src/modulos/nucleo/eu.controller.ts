import { Controller, Get, Inject } from '@nestjs/common';
import { Contexto } from '../../infra/contexto.js';

@Controller('eu')
export class EuController {
  constructor(@Inject(Contexto) private readonly contexto: Contexto) {}

  /** Quem está logado e em qual tenant. */
  @Get()
  eu() {
    const { usuario, tenantId } = this.contexto.atual;
    return { usuarioId: usuario.id, tenantId, perfil: usuario.perfil, profissionalId: usuario.profissionalId };
  }
}
