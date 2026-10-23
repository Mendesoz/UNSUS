import { Module } from '@nestjs/common';
import { RegrasController } from './regras.controller.js';
import { RegrasService } from './regras.service.js';

@Module({
  controllers: [RegrasController],
  providers: [RegrasService],
  exports: [RegrasService],
})
export class RegrasModule {}
