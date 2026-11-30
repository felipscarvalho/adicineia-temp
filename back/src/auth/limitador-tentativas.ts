import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIGURACAO, Configuracao } from '../config/configuracao';

interface Registro {
  /** Instantes (ms) das falhas dentro da janela. */
  falhas: number[];
  bloqueadoAte: number;
}

/** Limite de chaves em memória; acima dele, as mais antigas são descartadas. */
const MAXIMO_CHAVES = 10_000;

export class MuitasTentativasException extends HttpException {
  constructor(readonly segundosRestantes: number) {
    const minutos = Math.max(1, Math.ceil(segundosRestantes / 60));
    super(
      {
        erro: 'MUITAS_TENTATIVAS',
        mensagem: `Muitas tentativas de entrada. Tente novamente em ${minutos} minuto${minutos > 1 ? 's' : ''}.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/**
 * Limitação de tentativas de autenticação por conta e por endereço IP (P3, L06/BK09).
 *
 * Cada falha é contada numa janela deslizante. Ao atingir o limite da conta ou do IP, novas
 * tentativas são recusadas com HTTP 429 durante o bloqueio, mesmo com a senha correta, para que a
 * força bruta não continue. Uma entrada bem-sucedida zera as falhas da conta e do IP, de modo que
 * erros ocasionais de digitação de um usuário legítimo não se acumulam.
 *
 * Os contadores ficam em memória: valem para a instância única da API do MVP e recomeçam quando
 * ela reinicia. Mais de uma instância exigiria um armazenamento compartilhado.
 */
@Injectable()
export class LimitadorTentativas {
  private readonly logger = new Logger('Autenticacao');
  private readonly registros = new Map<string, Registro>();

  constructor(
    @Inject(CONFIGURACAO) private readonly configuracao: Configuracao,
    private readonly agora: () => number = Date.now,
  ) {}

  /** Recusa a tentativa com 429 se a conta ou o IP estiverem bloqueados. */
  verificar(email: string, ip: string): void {
    const instante = this.agora();
    const restante = Math.max(
      this.restanteBloqueio(chaveConta(email), instante),
      this.restanteBloqueio(chaveIp(ip), instante),
    );
    if (restante > 0) {
      throw new MuitasTentativasException(Math.ceil(restante / 1000));
    }
  }

  registrarFalha(email: string, ip: string): void {
    const instante = this.agora();
    this.contarFalha(chaveConta(email), this.configuracao.loginMaxFalhasConta, instante, 'conta');
    this.contarFalha(chaveIp(ip), this.configuracao.loginMaxFalhasIp, instante, `IP ${ip}`);
  }

  registrarSucesso(email: string, ip: string): void {
    this.registros.delete(chaveConta(email));
    this.registros.delete(chaveIp(ip));
  }

  private contarFalha(chave: string, limite: number, instante: number, alvo: string): void {
    const janelaMs = this.configuracao.loginJanelaMinutos * 60_000;
    const registro = this.registros.get(chave) ?? { falhas: [], bloqueadoAte: 0 };
    registro.falhas = registro.falhas.filter((falha) => instante - falha < janelaMs);
    registro.falhas.push(instante);
    if (registro.falhas.length >= limite) {
      registro.bloqueadoAte = instante + this.configuracao.loginBloqueioMinutos * 60_000;
      registro.falhas = [];
      // O e-mail não vai para o log; o alvo da conta é identificado apenas como "conta".
      this.logger.warn(
        `Tentativas de autenticação excessivas: ${alvo} bloqueado(a) por ${this.configuracao.loginBloqueioMinutos} min.`,
      );
    }
    // Reinsere no fim do mapa (ordem de inserção) para descartar primeiro as chaves mais antigas.
    this.registros.delete(chave);
    this.registros.set(chave, registro);
    this.limitarTamanho();
  }

  private restanteBloqueio(chave: string, instante: number): number {
    const registro = this.registros.get(chave);
    return registro ? registro.bloqueadoAte - instante : 0;
  }

  private limitarTamanho(): void {
    while (this.registros.size > MAXIMO_CHAVES) {
      const maisAntiga = this.registros.keys().next().value as string;
      this.registros.delete(maisAntiga);
    }
  }
}

function chaveConta(email: string): string {
  return `conta:${email.trim().toLowerCase()}`;
}

function chaveIp(ip: string): string {
  return `ip:${ip}`;
}
