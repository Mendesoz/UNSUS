import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/index.js';
import { CidadaoModule } from '../cidadao/index.js';
import { ClinicoModule } from '../clinico/index.js';
import { NucleoModule } from '../nucleo/index.js';
import { TerminologiaModule } from '../terminologia/index.js';
import { ExportacaoController } from './exportacao.controller.js';
import { ExportacaoService } from './exportacao.service.js';

@Module({
  imports: [AuditoriaModule, CidadaoModule, ClinicoModule, NucleoModule, TerminologiaModule],
  controllers: [ExportacaoController],
  providers: [ExportacaoService],
  exports: [ExportacaoService],
})
export class PortabilidadeModule {}
