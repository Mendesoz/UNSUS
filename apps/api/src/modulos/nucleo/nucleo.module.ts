import { Module } from '@nestjs/common';
import { TerminologiaModule } from '../terminologia/index.js';
import { EstabelecimentoController, EstabelecimentoService } from './estabelecimento.js';
import { EuController } from './eu.controller.js';
import { LotacaoController, LotacaoService } from './lotacao.js';
import { ProfissionalController, ProfissionalService } from './profissional.js';
import { TenantService } from './tenant.service.js';
import { UsuarioService } from './usuario.service.js';

@Module({
  imports: [TerminologiaModule],
  controllers: [EuController, EstabelecimentoController, ProfissionalController, LotacaoController],
  providers: [UsuarioService, EstabelecimentoService, ProfissionalService, LotacaoService, TenantService],
  exports: [UsuarioService, LotacaoService, TenantService, ProfissionalService, EstabelecimentoService],
})
export class NucleoModule {}
