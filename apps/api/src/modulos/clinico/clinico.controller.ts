import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import { esquemas, validar } from '../../infra/esquemas.js';
import { AcessaPaciente, AuditoriaService } from '../auditoria/index.js';
import { AtendimentoService, novoAtendimento } from './atendimento.service.js';
import { novoRegistro, RegistroService } from './registro.service.js';

// Não há rota de alteração nem de exclusão de registro clínico: correção é registro novo
@AcessaPaciente()
@Controller()
export class ClinicoController {
  constructor(
    @Inject(AtendimentoService) private readonly atendimentos: AtendimentoService,
    @Inject(RegistroService) private readonly registros: RegistroService,
    @Inject(AuditoriaService) private readonly auditoria: AuditoriaService,
  ) {}

  @Post('atendimentos')
  criarAtendimento(@Body() corpo: unknown) {
    return this.atendimentos.criar(validar(novoAtendimento, corpo));
  }

  @Get('atendimentos/:id')
  async atendimento(@Param('id') id: string) {
    const atend = await this.atendimentos.exigir(validar(esquemas.uuid, id));
    const registros = await this.registros.doAtendimento(atend.id);
    await this.auditoria.registrar({ acao: 'ler', recurso: 'atendimento', pacienteId: atend.pacienteId });
    return { ...atend, registros };
  }

  @Post('atendimentos/:id/registros')
  criarRegistro(@Param('id') id: string, @Body() corpo: unknown) {
    return this.registros.criar(validar(esquemas.uuid, id), validar(novoRegistro, corpo));
  }

  @Get('pacientes/:id/atendimentos')
  doPaciente(@Param('id') id: string) {
    return this.atendimentos.doPaciente(validar(esquemas.uuid, id));
  }
}
