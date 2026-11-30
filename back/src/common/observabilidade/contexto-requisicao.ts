import { AsyncLocalStorage } from 'async_hooks';

/** Contexto da requisição em andamento, disponível para os logs sem passar parâmetros adiante. */
export interface ContextoRequisicao {
  requisicaoId: string;
}

export const contextoRequisicao = new AsyncLocalStorage<ContextoRequisicao>();

export function requisicaoIdAtual(): string | undefined {
  return contextoRequisicao.getStore()?.requisicaoId;
}
