import { descreverCatalogo } from './catalogo';

describe('descreverCatalogo (P1, seção 8.3)', () => {
  const catalogo = descreverCatalogo();

  it('publica só as três dimensões, os três tipos e os combinadores E/OU', () => {
    expect(catalogo.dimensoes).toEqual(['UNICIDADE', 'COMPLETUDE', 'VALIDADE']);
    expect(catalogo.tiposColuna).toEqual(['TEXTO', 'DECIMAL', 'DATA']);
    expect(catalogo.combinadores).toEqual(['E', 'OU']);
    expect(catalogo.limiteCondicoes).toBe(5);
  });

  it('lista exatamente os operadores do catálogo fechado', () => {
    expect(catalogo.operadores.map((o) => o.codigo).sort()).toEqual(
      [
        'COMECA_COM',
        'DIFERENTE',
        'IGUAL',
        'MAIOR',
        'MAIOR_IGUAL',
        'MENOR',
        'MENOR_IGUAL',
        'NAO_VAZIO',
        'PERTENCE_LISTA',
        'PERTENCE_VOCABULARIO',
        'VAZIO',
      ].sort(),
    );
  });

  it('restringe comparações de ordem a números e datas', () => {
    for (const codigo of ['MAIOR', 'MAIOR_IGUAL', 'MENOR', 'MENOR_IGUAL']) {
      const operador = catalogo.operadores.find((o) => o.codigo === codigo);
      expect(operador?.tipos).not.toContain('TEXTO');
    }
  });

  it('lista as quatro ações de tratamento', () => {
    expect(catalogo.acoes.map((a) => a.tipo)).toEqual([
      'APARAR_ESPACOS',
      'CONVERTER_CAIXA',
      'PREENCHER_VAZIO',
      'REMOVER_REPETICOES',
    ]);
    for (const acao of catalogo.acoes) {
      expect(acao.rotulo).toEqual(expect.any(String));
      expect(acao.dimensoes.length).toBeGreaterThan(0);
    }
  });
});
