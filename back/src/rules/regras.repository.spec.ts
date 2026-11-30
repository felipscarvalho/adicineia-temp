import { DatabaseService, Executor } from '../database/database.service';
import { DimensaoQualidade } from './motor/tipos';
import { RegrasRepository } from './regras.repository';

function bancoFalso() {
  return {
    consultar: jest.fn().mockResolvedValue([]),
    consultarUm: jest.fn().mockResolvedValue(null),
  };
}

describe('RegrasRepository (ADR-005)', () => {
  const tx = {} as Executor;
  const dadosRegra = {
    nome: 'Idade',
    descricao: '',
    dimensao: DimensaoQualidade.VALIDADE,
    configuracao: { dimensao: DimensaoQualidade.VALIDADE } as never,
    usuarioId: 'u1',
  };

  it('cria a regra com a revisão 1 na mesma transação, com SQL parametrizado', async () => {
    const banco = bancoFalso();
    banco.consultarUm.mockResolvedValueOnce({ id: 'r1' });
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    await expect(repo.inserirRegra(dadosRegra, tx)).resolves.toBe('r1');
    const [sql, parametros, executor] = banco.consultar.mock.calls[0];
    expect(sql).toMatch(/INSERT INTO regra_revisao/);
    expect(parametros.slice(0, 2)).toEqual(['r1', 1]);
    expect(parametros[5]).toBe(JSON.stringify(dadosRegra.configuracao));
    expect(executor).toBe(tx);
  });

  it('cria a próxima revisão com o número devolvido pelo UPDATE', async () => {
    const banco = bancoFalso();
    banco.consultarUm.mockResolvedValueOnce({ revisao_atual: 3 });
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    await expect(repo.revisarRegra('r1', dadosRegra, tx)).resolves.toBe(3);
    expect(banco.consultar.mock.calls[0][1].slice(0, 2)).toEqual(['r1', 3]);
  });

  it('bloqueia a linha somente quando pedido', async () => {
    const banco = bancoFalso();
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    await repo.buscarRegra('r1');
    await repo.buscarRegra('r1', tx, true);
    await repo.buscarConjunto('c1', tx, true);
    expect(banco.consultarUm.mock.calls[0][0]).not.toMatch(/FOR UPDATE/);
    expect(banco.consultarUm.mock.calls[1][0]).toMatch(/FOR UPDATE OF r$/);
    expect(banco.consultarUm.mock.calls[2][0]).toMatch(/FOR UPDATE OF c$/);
  });

  it('exclui regra e conjunto apenas logicamente', async () => {
    const banco = bancoFalso();
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    await repo.excluirRegra('r1', tx);
    await repo.excluirConjunto('c1', tx);
    for (const [sql] of banco.consultar.mock.calls) {
      expect(sql).toMatch(/^UPDATE .* SET situacao = 'EXCLUIDO_LOGICAMENTE'/);
      expect(sql).not.toMatch(/DELETE/);
    }
  });

  it('cria conjunto com revisão de criação e revisa com motivo', async () => {
    const banco = bancoFalso();
    banco.consultarUm.mockResolvedValueOnce({ id: 'c1' }).mockResolvedValueOnce({ revisao_atual: 2 });
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    const itens = [{ regraId: 'r1', revisao: 1, ordem: 1 }] as never;
    await repo.inserirConjunto({ nome: 'C', descricao: '', itens, usuarioId: 'u1' }, tx);
    await repo.revisarConjunto(
      'c1',
      { nome: 'C', descricao: '', itens, motivo: 'EDICAO', usuarioId: 'u1' },
      tx,
    );
    expect(banco.consultar.mock.calls[0][1][5]).toBe('CRIACAO');
    expect(banco.consultar.mock.calls[1][1].slice(0, 2)).toEqual(['c1', 2]);
    expect(banco.consultar.mock.calls[1][1][5]).toBe('EDICAO');
  });

  it('agrupa os datasets associados por conjunto e informa desassociação', async () => {
    const banco = bancoFalso();
    banco.consultar
      .mockResolvedValueOnce([
        { conjunto_id: 'c1', dataset_id: 'd1' },
        { conjunto_id: 'c1', dataset_id: 'd2' },
        { conjunto_id: 'c2', dataset_id: 'd1' },
      ])
      .mockResolvedValueOnce([{ conjunto_id: 'c1' }])
      .mockResolvedValueOnce([]);
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    const mapa = await repo.datasetsAssociados(['c1', 'c2']);
    expect(mapa.get('c1')).toEqual(['d1', 'd2']);
    expect(mapa.get('c2')).toEqual(['d1']);
    await expect(repo.desassociar('c1', 'd1')).resolves.toBe(true);
    await expect(repo.desassociar('c1', 'd9')).resolves.toBe(false);
  });

  it('consulta associação, listas ativas, revisões e conjuntos que contêm a regra', async () => {
    const banco = bancoFalso();
    banco.consultarUm.mockResolvedValueOnce({ '?column?': 1 }).mockResolvedValueOnce(null);
    const repo = new RegrasRepository(banco as unknown as DatabaseService);
    await expect(repo.estaAssociado('c1', 'd1')).resolves.toBe(true);
    await expect(repo.estaAssociado('c1', 'd2')).resolves.toBe(false);
    await repo.associar('c1', 'd1', 'u1');
    await repo.listarRegrasAtivas();
    await repo.listarConjuntosAtivos();
    await repo.buscarRegras(['r1'], tx);
    await repo.listarRevisoesRegra('r1');
    await repo.listarRevisoesConjunto('c1');
    await repo.buscarRevisaoConjunto('c1', 2, tx);
    await repo.buscarRevisoesRegra([{ regraId: 'r1', revisao: 2 }], tx);
    await repo.listarConjuntosComRegra('r1', tx);
    const sqls = banco.consultar.mock.calls.map((c) => c[0] as string);
    expect(sqls[0]).toMatch(/ON CONFLICT \(conjunto_id, dataset_id\) DO NOTHING/);
    expect(sqls.some((s) => /situacao = 'ATIVO' ORDER BY r.nome/.test(s))).toBe(true);
    const comRegra = banco.consultar.mock.calls.at(-1)!;
    expect(comRegra[0]).toMatch(/cr.itens @> \$1::jsonb/);
    expect(comRegra[1]).toEqual([JSON.stringify([{ regraId: 'r1' }])]);
    const pares = banco.consultar.mock.calls.at(-2)!;
    expect(pares[1]).toEqual([['r1'], [2]]);
  });
});
