import { prepararVocabulario } from '../rules/vocabularios/importador-vocabulario';
import { converterCid10Datasus, pontuarCodigo } from './converter-cid10-datasus';

describe('converter-cid10-datasus (BK02)', () => {
  it('pontua subcategorias de quatro caracteres e mantém categorias de três', () => {
    expect(pontuarCodigo('J189')).toBe('J18.9');
    expect(pontuarCodigo('a000')).toBe('A00.0');
    expect(pontuarCodigo('I10')).toBe('I10');
  });

  it('rejeita códigos fora do padrão, sem tentar corrigi-los', () => {
    expect(() => pontuarCodigo('J18.9')).toThrow('fora do padrão');
    expect(() => pontuarCodigo('123')).toThrow('fora do padrão');
  });

  it('converte de ISO-8859-1 com ";" para UTF-8 com "," e escapa descrições', () => {
    const entrada = Buffer.from(
      'SUBCAT;CLASSIF;RESTRSEXO;CAUSAOBITO;DESCRICAO;DESCRABREV;REFER;EXCLUIDOS;\r\n' +
        'A000;;;;Cólera devida a Vibrio cholerae 01, biótipo cholerae;A00.0 Colera;;;\r\n' +
        'J189;;;;Pneumonia não especificada;J18.9 Pneumonia NE;;;\r\n',
      'latin1',
    );
    const { csv, total } = converterCid10Datasus(entrada);
    expect(total).toBe(2);
    expect(csv).toBe(
      'codigo,descricao\nA00.0,"Cólera devida a Vibrio cholerae 01, biótipo cholerae"\nJ18.9,Pneumonia não especificada\n',
    );
  });

  it('exige as colunas SUBCAT e DESCRICAO', () => {
    expect(() => converterCid10Datasus(Buffer.from('codigo;nome\nA00;x\n'))).toThrow('SUBCAT e DESCRICAO');
  });

  it('gera um arquivo aceito pelo importador de vocabulário', async () => {
    const { csv } = converterCid10Datasus(
      Buffer.from(
        'SUBCAT;DESCRICAO\nA000;Cólera devida a Vibrio cholerae 01, biótipo cholerae\nJ189;Pneumonia "atípica"\n',
        'latin1',
      ),
    );
    const preparado = await prepararVocabulario(Buffer.from(csv), {
      nome: 'CID-10',
      origem: 'teste',
      versao: 'teste',
      licenca: 'teste',
    });
    expect(preparado.codigos).toEqual([
      { codigo: 'A00.0', descricao: 'Cólera devida a Vibrio cholerae 01, biótipo cholerae' },
      { codigo: 'J18.9', descricao: 'Pneumonia "atípica"' },
    ]);
  });
});
