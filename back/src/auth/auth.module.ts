import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CONFIGURACAO, Configuracao } from '../config/configuracao';
import { AutenticacaoController } from './autenticacao.controller';
import { AutenticacaoService } from './autenticacao.service';
import { AutorizacaoGuard } from './autorizacao.guard';
import { LimitadorTentativas } from './limitador-tentativas';
import { SenhaService } from './senha.service';
import { SessaoRepository } from './sessao.repository';
import { UsuarioRepository } from './usuario.repository';

@Module({
  controllers: [AutenticacaoController],
  providers: [
    AutenticacaoService,
    {
      provide: LimitadorTentativas,
      useFactory: (configuracao: Configuracao) => new LimitadorTentativas(configuracao),
      inject: [CONFIGURACAO],
    },
    SenhaService,
    SessaoRepository,
    UsuarioRepository,
    { provide: APP_GUARD, useClass: AutorizacaoGuard },
  ],
  exports: [AutenticacaoService, SenhaService, UsuarioRepository],
})
export class AuthModule {}
