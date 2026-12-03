/*
 * Importa um vocabulário oficial versionado (ADR-009). Executado pela equipe de desenvolvimento.
 * Uso:
 *   npm run vocabulario:importar -- --arquivo=cid10.csv --nome=CID-10 --origem="..." \
 *     --versao="2008" --licenca="..." [--separador=;] [--coluna-codigo=codigo] [--coluna-descricao=descricao]
 *     [--se-ausente]   (não falha quando o mesmo nome/versão já foi importado)
 */
import 'dotenv/config';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { readFile } from 'fs/promises';
import { ConflitoEstado } from '../common/erros/erro-negocio';
import { ConfiguracaoModule } from '../config/configuracao.module';
import { DatabaseModule } from '../database/database.module';
import { VocabularioRepository } from '../rules/vocabularios/vocabulario.repository';
import { VocabularioService } from '../rules/vocabularios/vocabulario.service';

@Module({
  imports: [ConfiguracaoModule, DatabaseModule],
  providers: [VocabularioService, VocabularioRepository],
})
class ImportacaoVocabularioModule {}

function argumento(nome: string): string | undefined {
  const prefixo = `--${nome}=`;
  return process.argv.find((a) => a.startsWith(prefixo))?.slice(prefixo.length);
}

function jaImportado(erro: unknown): boolean {
  return (
    erro instanceof ConflitoEstado &&
    (erro.getResponse() as { erro?: string }).erro === 'VOCABULARIO_JA_IMPORTADO'
  );
}

async function principal(): Promise<void> {
  const arquivo = argumento('arquivo');
  if (!arquivo) {
    throw new Error('Informe --arquivo=<caminho do CSV do vocabulário>.');
  }
  const separador = argumento('separador') === ';' ? ';' : ',';
  const contexto = await NestFactory.createApplicationContext(ImportacaoVocabularioModule, {
    logger: ['error'],
  });
  try {
    const vocabulario = await contexto.get(VocabularioService).importar(
      await readFile(arquivo),
      {
        nome: argumento('nome') ?? '',
        origem: argumento('origem') ?? '',
        versao: argumento('versao') ?? '',
        licenca: argumento('licenca') ?? '',
      },
      { separador, colunaCodigo: argumento('coluna-codigo'), colunaDescricao: argumento('coluna-descricao') },
    );
    console.log(
      `Vocabulário importado: ${vocabulario.nome} ${vocabulario.versao} (${vocabulario.totalCodigos} códigos, id ${vocabulario.id})`,
    );
  } catch (erro) {
    // Na implantação a importação roda a cada subida: a mesma versão já importada não é erro.
    if (process.argv.includes('--se-ausente') && jaImportado(erro)) {
      console.log(((erro as ConflitoEstado).getResponse() as { mensagem: string }).mensagem);
      return;
    }
    throw erro;
  } finally {
    await contexto.close();
  }
}

principal().catch((erro: Error) => {
  console.error(erro.message);
  process.exit(1);
});
