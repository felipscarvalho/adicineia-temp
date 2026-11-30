import { Client } from 'pg';

/** Abre uma conexão, executa a ação e fecha a conexão mesmo em caso de erro. */
export async function comCliente<T>(url: string, acao: (cliente: Client) => Promise<T>): Promise<T> {
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  try {
    return await acao(cliente);
  } finally {
    await cliente.end();
  }
}

/** Executa o comando da CLI quando o arquivo é o ponto de entrada, encerrando com código 1 em erro. */
export function executarComoPrincipal(modulo: NodeModule, principal: () => Promise<void>): void {
  if (require.main === modulo) {
    principal().catch((erro: Error) => {
      console.error(erro.message);
      process.exit(1);
    });
  }
}
