import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AutenticacaoService } from './autenticacao.service';
import { NOME_COOKIE_SESSAO, opcoesCookieSessao } from './cookie-sessao';
import { ExigeOperacao, Publica, UsuarioAtual } from './decoradores';
import { EntrarDto } from './dto/entrar.dto';
import { LimitadorTentativas, MuitasTentativasException } from './limitador-tentativas';
import { Operacao, operacoesDoPapel } from './matriz-permissoes';
import { UsuarioAutenticado } from './papel-usuario';

interface SessaoDto {
  usuario: { id: string; nome: string; email: string; papel: string };
  /** Operações permitidas ao perfil; a verificação de verdade continua no AutorizacaoGuard. */
  permissoes: Operacao[];
  csrfToken: string;
}

function paraSessaoDto(usuario: UsuarioAutenticado): SessaoDto {
  return {
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel },
    permissoes: operacoesDoPapel(usuario.papel),
    csrfToken: usuario.csrfToken,
  };
}

/** UC-08 — Autenticar e encerrar sessão (tela T00). */
@Controller('auth')
export class AutenticacaoController {
  constructor(
    private readonly autenticacao: AutenticacaoService,
    private readonly limitador: LimitadorTentativas,
  ) {}

  /** Entrada com limitação de tentativas por conta e por IP (P3, L06): excesso recebe HTTP 429. */
  @Publica()
  @Post('entrar')
  @HttpCode(HttpStatus.OK)
  async entrar(
    @Body() dto: EntrarDto,
    @Req() requisicao: Request,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<SessaoDto> {
    const ip = requisicao.ip ?? 'desconhecido';
    try {
      this.limitador.verificar(dto.email, ip);
    } catch (erro) {
      if (erro instanceof MuitasTentativasException) {
        resposta.setHeader('Retry-After', String(erro.segundosRestantes));
      }
      throw erro;
    }
    try {
      const resultado = await this.autenticacao.entrar(dto.email, dto.senha);
      this.limitador.registrarSucesso(dto.email, ip);
      resposta.cookie(NOME_COOKIE_SESSAO, resultado.token, opcoesCookieSessao(resultado.expiraEm));
      return paraSessaoDto(resultado.usuario);
    } catch (erro) {
      if (erro instanceof UnauthorizedException) {
        this.limitador.registrarFalha(dto.email, ip);
      }
      throw erro;
    }
  }

  @ExigeOperacao(Operacao.SESSAO_PROPRIA)
  @Get('sessao')
  sessao(@UsuarioAtual() usuario: UsuarioAutenticado): SessaoDto {
    return paraSessaoDto(usuario);
  }

  @ExigeOperacao(Operacao.SESSAO_PROPRIA)
  @Post('sair')
  @HttpCode(HttpStatus.NO_CONTENT)
  async sair(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<void> {
    await this.autenticacao.invalidar(usuario.sessaoId);
    resposta.clearCookie(NOME_COOKIE_SESSAO, opcoesCookieSessao());
  }
}
