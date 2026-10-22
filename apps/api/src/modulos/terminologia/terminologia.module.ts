import { Module } from '@nestjs/common';
import { TerminologiaController, TerminologiaService } from './terminologia.js';

@Module({
  controllers: [TerminologiaController],
  providers: [TerminologiaService],
  exports: [TerminologiaService],
})
export class TerminologiaModule {}
