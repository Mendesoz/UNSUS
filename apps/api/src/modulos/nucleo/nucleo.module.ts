import { Module } from '@nestjs/common';
import { EuController } from './eu.controller.js';
import { UsuarioService } from './usuario.service.js';

@Module({
  controllers: [EuController],
  providers: [UsuarioService],
  exports: [UsuarioService],
})
export class NucleoModule {}
