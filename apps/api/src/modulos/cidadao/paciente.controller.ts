import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { esquemas, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { AcessaPaciente } from '../auditoria/index.js';
import { buscaPaciente, dadosPaciente, importacao, PacienteService } from './paciente.service.js';

@AcessaPaciente()
@Controller('pacientes')
export class PacienteController {
  constructor(@Inject(PacienteService) private readonly servico: PacienteService) {}

  @Post()
  criar(@Body() corpo: unknown) {
    return this.servico.criar(validar(dadosPaciente, corpo));
  }

  /** Busca por POST para o CPF não aparecer em URL (logs de proxy, histórico). */
  @Post('busca')
  @HttpCode(200)
  buscar(@Body() corpo: unknown) {
    return this.servico.buscar(validar(buscaPaciente, corpo));
  }

  @Perfis('gestor')
  @Post('importacao')
  @HttpCode(200)
  importar(@Body() corpo: unknown) {
    const { origemSistema, itens } = validar(importacao, corpo);
    return this.servico.importar(origemSistema, itens);
  }

  @Get(':id')
  buscarPorId(@Param('id') id: string) {
    return this.servico.buscarPorId(validar(esquemas.uuid, id));
  }
}
