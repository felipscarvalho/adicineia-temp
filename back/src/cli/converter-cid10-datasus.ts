/*
 * Converte a tabela de subcategorias da CID-10 publicada pelo DATASUS (CID-10-SUBCATEGORIAS.CSV,
 * ISO-8859-1, separador ";", códigos sem ponto, como "J189") para o formato do importador de
 * vocabulário (UTF-8, colunas codigo e descricao, códigos com ponto, como "J18.9"). Não altera nem
 * completa códigos: só muda codificação, separador e a pontuação da subcategoria (RN02).
 * Uso: npm run vocabulario:converter-cid10 -- --entrada=CID-10-SUBCATEGORIAS.CSV --saida=cid10.csv
 */
import { readFile, writeFile } from 'fs/promises';
import { executarComoPrincipal } from './execucao';

/** "J189" -> "J18.9"; categorias de três caracteres ("A00") ficam como estão. */
export function pontuarCodigo(codigo: string): string {
  const limpo = codigo.trim().toUpperCase();
  if (!/^[A-Z]\d{2}[0-9A-Z]?$/.test(limpo)) {
    throw new Error(`Código fora do padrão da CID-10: "${codigo}".`);
  }
  return limpo.length === 4 ? `${limpo.slice(0, 3)}.${limpo.slice(3)}` : limpo;
}

function campoCsv(valor: string): string {
  return /[",\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}

/** Converte o conteúdo do arquivo do DATASUS; devolve o CSV do importador e o total de códigos. */
export function converterCid10Datasus(conteudo: Buffer): { csv: string; total: number } {
  const linhas = conteudo
    .toString('latin1')
    .split(/\r?\n/)
    .filter((linha) => linha.trim() !== '');
  const cabecalho = linhas[0].split(';').map((c) => c.trim().toUpperCase());
  const indiceCodigo = cabecalho.indexOf('SUBCAT');
  const indiceDescricao = cabecalho.indexOf('DESCRICAO');
  if (indiceCodigo < 0 || indiceDescricao < 0) {
    throw new Error('Arquivo sem as colunas SUBCAT e DESCRICAO da tabela de subcategorias do DATASUS.');
  }
  const saida = ['codigo,descricao'];
  for (const linha of linhas.slice(1)) {
    const campos = linha.split(';');
    saida.push(`${pontuarCodigo(campos[indiceCodigo])},${campoCsv(campos[indiceDescricao].trim())}`);
  }
  return { csv: `${saida.join('\n')}\n`, total: saida.length - 1 };
}

function argumento(nome: string): string | undefined {
  const prefixo = `--${nome}=`;
  return process.argv.find((a) => a.startsWith(prefixo))?.slice(prefixo.length);
}

async function principal(): Promise<void> {
  const entrada = argumento('entrada');
  const saida = argumento('saida');
  if (!entrada || !saida) {
    throw new Error('Informe --entrada=<CID-10-SUBCATEGORIAS.CSV> e --saida=<cid10.csv>.');
  }
  const { csv, total } = converterCid10Datasus(await readFile(entrada));
  await writeFile(saida, csv, 'utf8');
  console.log(`${total} códigos convertidos para ${saida}.`);
}

executarComoPrincipal(module, principal);
