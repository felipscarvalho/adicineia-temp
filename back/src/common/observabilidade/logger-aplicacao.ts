import { ConsoleLogger, LoggerService } from '@nestjs/common';
import { requisicaoIdAtual } from './contexto-requisicao';

export type FormatoLog = 'json' | 'texto';

type Nivel = 'log' | 'error' | 'warn' | 'fatal';

/**
 * Logger da API (P3, DA10). Em `json`, cada evento é uma linha JSON com instante, nível, contexto,
 * mensagem e o identificador da requisição em andamento, para correlação com o nginx. Em `texto`,
 * usa o formato legível do Nest, acrescentando o identificador quando houver.
 *
 * Nada de corpo de requisição, senha ou conteúdo de dataset entra nos logs (ADR-006).
 */
export class LoggerAplicacao implements LoggerService {
  private readonly console = new ConsoleLogger();

  constructor(
    private readonly formato: FormatoLog,
    private readonly escrever: (linha: string) => void = (linha) => process.stdout.write(linha),
  ) {}

  log(mensagem: unknown, contexto?: string): void {
    this.emitir('log', mensagem, contexto);
  }

  error(mensagem: unknown, rastro?: string, contexto?: string): void {
    // O Nest passa (mensagem, contexto) quando não há pilha; só usa o rastro se for de fato pilha.
    const ehPilha = typeof rastro === 'string' && rastro.includes('\n');
    this.emitir('error', mensagem, ehPilha ? contexto : (contexto ?? rastro), ehPilha ? rastro : undefined);
  }

  warn(mensagem: unknown, contexto?: string): void {
    this.emitir('warn', mensagem, contexto);
  }

  /** Depuração fica fora dos logs da API, como antes (níveis error, warn e log). */
  debug(): void {}

  verbose(): void {}

  fatal(mensagem: unknown, contexto?: string): void {
    this.emitir('fatal', mensagem, contexto);
  }

  private emitir(nivel: Nivel, mensagem: unknown, contexto?: string, pilha?: string): void {
    const requisicaoId = requisicaoIdAtual();
    if (this.formato === 'texto') {
      const texto = typeof mensagem === 'string' ? mensagem : JSON.stringify(mensagem);
      const linha = requisicaoId ? `[${requisicaoId}] ${texto}` : texto;
      if (nivel === 'error') {
        this.console.error(linha, pilha, contexto);
      } else {
        this.console[nivel](linha, contexto);
      }
      return;
    }
    const campos =
      typeof mensagem === 'object' && mensagem !== null
        ? (mensagem as Record<string, unknown>)
        : { mensagem };
    const evento = {
      instante: new Date().toISOString(),
      nivel,
      contexto,
      ...(requisicaoId ? { requisicaoId } : {}),
      ...campos,
      ...(pilha ? { pilha } : {}),
    };
    this.escrever(`${JSON.stringify(evento)}\n`);
  }
}
