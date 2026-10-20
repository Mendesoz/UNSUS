import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { lerConfiguracao } from './configuracao.js';

const configuracao = lerConfiguracao();
const app = await NestFactory.create(AppModule.criar(configuracao));
app.enableShutdownHooks();
await app.listen(configuracao.porta, configuracao.host);
