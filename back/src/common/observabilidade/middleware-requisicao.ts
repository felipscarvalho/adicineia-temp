import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { contextoRequisicao } from './contexto-requisicao';

export const CABECALHO_REQUISICAO_ID = 'X-Request-Id';

/** Aceita o identificador do proxy só se for curto e sem caracteres que quebrem o log. */
const ID_VALIDO = /^[A-Za-z0-9._-]{8,100}$/;

const logger = new Logger('HTTP');

export function identificadorRequisicao(recebido: string | string[] | undefined): string {
  const valor = Array.isArray(recebido) ? recebido[0] : recebido;
  return valor && ID_VALIDO.test(valor) ? valor : randomUUID();
}

/**
 * Correlação por requisição (P3, DA10): reaproveita o X-Request-Id do nginx ou gera um, devolve-o
 * na resposta e registra método, rota (sem query string), status e duração ao final.
 */
export function middlewareRequisicao(requisicao: Request, resposta: Response, proximo: NextFunction): void {
  const requisicaoId = identificadorRequisicao(requisicao.headers['x-request-id']);
  resposta.setHeader(CABECALHO_REQUISICAO_ID, requisicaoId);
  const inicio = process.hrtime.bigint();
  resposta.on('finish', () => {
    const duracaoMs = Number(process.hrtime.bigint() - inicio) / 1e6;
    contextoRequisicao.run({ requisicaoId }, () =>
      logger.log({
        evento: 'requisicao',
        metodo: requisicao.method,
        rota: requisicao.originalUrl.split('?')[0],
        status: resposta.statusCode,
        duracaoMs: Math.round(duracaoMs * 10) / 10,
      }),
    );
  });
  contextoRequisicao.run({ requisicaoId }, proximo);
}
