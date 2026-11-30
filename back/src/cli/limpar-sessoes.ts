/*
 * Limpeza de sessões expiradas ou encerradas (P3, L01/BK08). A validação já as ignora; a rotina só
 * evita que a tabela sessao cresça sem limite. Usa o dono do esquema (DATABASE_URL_MIGRACAO),
 * porque o papel dataqualisus_app não tem DELETE em sessao (ADR-006).
 * Uso: npm run sessoes:limpar [-- --retencao-horas=24]
 */
import 'dotenv/config';
import { Client, ClientBase } from 'pg';

/** Remove sessões expiradas ou encerradas há mais de `retencaoHoras`; devolve quantas saíram. */
export async function limparSessoes(cliente: ClientBase, retencaoHoras: number): Promise<number> {
  if (!Number.isInteger(retencaoHoras) || retencaoHoras < 0) {
    throw new Error('Retenção inválida: informe um número inteiro de horas maior ou igual a 0.');
  }
  const resultado = await cliente.query(
    `DELETE FROM sessao
      WHERE expira_em < now() - make_interval(hours => $1)
         OR encerrada_em < now() - make_interval(hours => $1)`,
    [retencaoHoras],
  );
  return resultado.rowCount ?? 0;
}

export function lerRetencaoHoras(argumentos: string[]): number {
  const argumento = argumentos.find((a) => a.startsWith('--retencao-horas='));
  return argumento ? Number(argumento.split('=')[1]) : 24;
}

async function principal(): Promise<void> {
  const url = process.env.DATABASE_URL_MIGRACAO ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Defina DATABASE_URL_MIGRACAO (dono do esquema).');
  }
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  try {
    const removidas = await limparSessoes(cliente, lerRetencaoHoras(process.argv));
    console.log(`Sessões expiradas ou encerradas removidas: ${removidas}.`);
  } finally {
    await cliente.end();
  }
}

if (require.main === module) {
  principal().catch((erro: Error) => {
    console.error(erro.message);
    process.exit(1);
  });
}
