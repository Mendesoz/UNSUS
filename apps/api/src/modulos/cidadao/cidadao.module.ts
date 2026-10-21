import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/index.js';
import { PacienteController } from './paciente.controller.js';
import { PacienteService } from './paciente.service.js';

@Module({
  imports: [AuditoriaModule],
  controllers: [PacienteController],
  providers: [PacienteService],
  exports: [PacienteService],
})
export class CidadaoModule {}
