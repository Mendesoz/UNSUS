import { Controller, Get } from '@nestjs/common';
import { Publico } from './infra/publico.js';

@Controller('saude')
export class SaudeController {
  @Publico()
  @Get()
  saude() {
    return { status: 'ok' };
  }
}
