import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { LoggerAplicacao } from './common/observabilidade/logger-aplicacao';
import { configurarAplicacao } from './app.setup';
import { CONFIGURACAO, Configuracao } from './config/configuracao';

async function iniciar(): Promise<void> {
  // Logs sem corpo de requisição: senhas e conteúdo de datasets não são registrados (ADR-006).
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const configuracao = app.get<Configuracao>(CONFIGURACAO);
  app.useLogger(new LoggerAplicacao(configuracao.logFormato));
  app.flushLogs();
  configurarAplicacao(app, configuracao);
  app.enableShutdownHooks();
  await app.listen(configuracao.porta);
  Logger.log(`API DataQualiSUS ouvindo na porta ${configuracao.porta}`, 'Inicializacao');
}

void iniciar();
