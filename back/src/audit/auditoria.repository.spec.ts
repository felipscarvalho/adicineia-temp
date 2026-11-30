import { DatabaseService, Executor } from '../database/database.service';
import { AuditoriaRepository } from './auditoria.repository';

function bancoFalso() {
  return {
    consultar: jest.fn().mockResolvedValue([]),
    consultarUm: jest.fn().mockResolvedValue({ id: 'e1', instante_utc: new Date() }),
  };
}

describe('AuditoriaRepository (RF006, RN03)', () => {
  const tx = {} as Executor;

  it('insere o extrato de tratamento na transação recebida, somando linhas afetadas', async () => {
    const banco = bancoFalso();
    const repo = new AuditoriaRepository(banco as unknown as DatabaseService);
    await repo.inserirExtrato(
      {
        simulacaoId: 's1',
        datasetId: 'd1',
        usuarioId: 'u1',
        versaoEntradaId: 'v1',
        versaoSaidaId: 'v2',
        conjuntoId: 'c1',
        conjuntoRevisao: 1,
        revisoesRegras: [{ regraId: 'r1', revisao: 1 }],
        acoesAplicadas: [],
        totalLinhasAlteradas: 3,
        totalLinhasRemovidas: 2,
      } as never,
      tx,
    );
    const [sql, parametros, executor] = banco.consultarUm.mock.calls[0];
    expect(sql).toMatch(/INSERT INTO extrato_auditoria/);
    expect(sql).toMatch(/'TRATAMENTO'/);
    expect(parametros.slice(-3)).toEqual([3, 2, 5]);
    expect(executor).toBe(tx);
  });

  it('grava as alterações em lotes de 5.000 linhas', async () => {
    const banco = bancoFalso();
    const repo = new AuditoriaRepository(banco as unknown as DatabaseService);
    const alteracoes = Array.from({ length: 12_001 }, (_, i) => ({
      linha: i + 1,
      tipo: 'ALTERACAO',
      regraId: 'r1',
      regraRevisao: 1,
      acao: 'APARAR_ESPACOS',
      coluna: 'nome',
      valorAnterior: ' a',
      valorNovo: 'a',
      linhaRepresentante: null,
    }));
    await repo.inserirAlteracoes('e1', alteracoes as never, tx);
    expect(banco.consultar).toHaveBeenCalledTimes(3);
    const tamanhos = banco.consultar.mock.calls.map((c) => (c[1][1] as number[]).length);
    expect(tamanhos).toEqual([5000, 5000, 2001]);
    expect(banco.consultar.mock.calls[2][1][1][0]).toBe(10_001);
  });

  it('não emite UPDATE nem DELETE em nenhuma operação', async () => {
    const banco = bancoFalso();
    const repo = new AuditoriaRepository(banco as unknown as DatabaseService);
    await repo.buscarExtrato('e1');
    await repo.listarPorDataset('d1');
    await repo.listarAlteracoes('e1', 0, 50);
    await repo.listarDatasetsAuditados();
    const sqls = [...banco.consultar.mock.calls, ...banco.consultarUm.mock.calls].map((c) => c[0] as string);
    for (const sql of sqls) {
      expect(sql).not.toMatch(/\b(UPDATE|DELETE|TRUNCATE)\b/);
    }
  });

  it('pagina e converte as alterações para o formato da API', async () => {
    const banco = bancoFalso();
    banco.consultar.mockResolvedValueOnce([
      {
        linha: 6,
        tipo: 'REMOCAO',
        regra_id: 'r2',
        regra_revisao: 1,
        acao: 'REMOVER_REPETICOES',
        coluna: null,
        valor_anterior: null,
        valor_novo: null,
        linha_representante: 2,
      },
    ]);
    const repo = new AuditoriaRepository(banco as unknown as DatabaseService);
    await expect(repo.listarAlteracoes('e1', 50, 25)).resolves.toEqual([
      {
        linha: 6,
        tipo: 'REMOCAO',
        regraId: 'r2',
        regraRevisao: 1,
        acao: 'REMOVER_REPETICOES',
        coluna: null,
        valorAnterior: null,
        valorNovo: null,
        linhaRepresentante: 2,
      },
    ]);
    expect(banco.consultar.mock.calls[0][1]).toEqual(['e1', 50, 25]);
  });
});
