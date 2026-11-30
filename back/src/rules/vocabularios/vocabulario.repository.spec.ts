import { DatabaseService, Executor } from '../../database/database.service';
import { VocabularioController } from './vocabulario.controller';
import { VocabularioRepository } from './vocabulario.repository';
import { VocabularioService } from './vocabulario.service';

describe('VocabularioRepository e VocabularioController (ADR-009)', () => {
  function bancoFalso() {
    return {
      consultar: jest.fn().mockResolvedValue([]),
      consultarUm: jest.fn().mockResolvedValue({ id: 'v1' }),
    };
  }

  it('importa os códigos em lotes de 5.000 na transação do importador', async () => {
    const banco = bancoFalso();
    const repo = new VocabularioRepository(banco as unknown as DatabaseService);
    const tx = {} as Executor;
    const codigos = Array.from({ length: 7_000 }, (_, i) => ({ codigo: `A${i}`, descricao: `d${i}` }));
    await repo.inserir(
      {
        metadados: { nome: 'CID-10', origem: 'DATASUS', versao: '2008', licenca: 'uso público' },
        hashArquivo: 'abc',
        codigos,
      } as never,
      tx,
    );
    expect(banco.consultarUm.mock.calls[0][1]).toEqual([
      'CID-10',
      'DATASUS',
      '2008',
      'uso público',
      'abc',
      7000,
    ]);
    expect(banco.consultar.mock.calls.map((c) => (c[1][1] as string[]).length)).toEqual([5000, 2000]);
    expect(banco.consultar.mock.calls.every((c) => c[2] === tx)).toBe(true);
  });

  it('informa se o código pertence ao vocabulário', async () => {
    const banco = bancoFalso();
    banco.consultarUm.mockResolvedValueOnce({ '?column?': 1 }).mockResolvedValueOnce(null);
    const repo = new VocabularioRepository(banco as unknown as DatabaseService);
    await expect(repo.contem('v1', 'A00')).resolves.toBe(true);
    await expect(repo.contem('v1', 'ZZZ')).resolves.toBe(false);
  });

  it('lista, busca por ids e devolve os códigos', async () => {
    const banco = bancoFalso();
    banco.consultar
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ codigo: 'A00' }]);
    const repo = new VocabularioRepository(banco as unknown as DatabaseService);
    await repo.listar();
    await repo.buscarPorIds(['v1', 'v2']);
    await expect(repo.listarCodigos('v1')).resolves.toEqual(['A00']);
    await repo.buscarPorId('v1');
    expect(banco.consultar.mock.calls[1][1]).toEqual([['v1', 'v2']]);
  });

  it('o controller só consulta (não há importação pela API)', async () => {
    const servico = {
      listarDisponiveis: jest.fn().mockResolvedValue([]),
      obter: jest.fn().mockResolvedValue({ id: 'v1' }),
    };
    const controller = new VocabularioController(servico as unknown as VocabularioService);
    await controller.listar();
    await controller.obter('v1');
    expect(servico.obter).toHaveBeenCalledWith('v1');
    expect(Object.getOwnPropertyNames(VocabularioController.prototype).sort()).toEqual([
      'constructor',
      'listar',
      'obter',
    ]);
  });
});
