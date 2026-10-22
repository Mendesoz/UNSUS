import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import { esquemas, validar } from '../../infra/esquemas.js';
import { Perfis } from '../../infra/perfis.js';
import { AcessaPaciente } from '../auditoria/index.js';
import { ExportacaoService } from './exportacao.service.js';

@AcessaPaciente()
@Controller('pacientes')
export class ExportacaoController {
  constructor(@Inject(ExportacaoService) private readonly servico: ExportacaoService) {}

  /** Prontuário inteiro do paciente em FHIR R4 (Bundle do tipo collection). */
  @Perfis('medico', 'enfermeiro', 'gestor')
  @Get(':id/fhir')
  @Header('Content-Type', 'application/fhir+json; charset=utf-8')
  prontuarioFhir(@Param('id') id: string) {
    return this.servico.prontuarioFhir(validar(esquemas.uuid, id));
  }
}
