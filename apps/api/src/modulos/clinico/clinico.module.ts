import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/index.js';
import { CidadaoModule } from '../cidadao/index.js';
import { NucleoModule } from '../nucleo/index.js';
import { TerminologiaModule } from '../terminologia/index.js';
import { AtendimentoService } from './atendimento.service.js';
import { ClinicoController } from './clinico.controller.js';
import { RegistroService } from './registro.service.js';

@Module({
  imports: [AuditoriaModule, CidadaoModule, NucleoModule, TerminologiaModule],
  controllers: [ClinicoController],
  providers: [AtendimentoService, RegistroService],
  exports: [AtendimentoService, RegistroService],
})
export class ClinicoModule {}
