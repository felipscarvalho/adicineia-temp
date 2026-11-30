import { ClientBase } from 'pg';
import { lerRetencaoHoras, limparSessoes } from './limpar-sessoes';

describe('limpar-sessoes (P3, L01)', () => {
  it('usa 24 h de retenção por padrão e lê --retencao-horas', () => {
    expect(lerRetencaoHoras(['node', 'x'])).toBe(24);
    expect(lerRetencaoHoras(['node', 'x', '--retencao-horas=0'])).toBe(0);
  });

  it('rejeita retenção inválida antes de consultar o banco', async () => {
    const cliente = { query: jest.fn() } as unknown as ClientBase;
    await expect(limparSessoes(cliente, -1)).rejects.toThrow('Retenção inválida');
    await expect(limparSessoes(cliente, Number.NaN)).rejects.toThrow('Retenção inválida');
    expect(cliente.query).not.toHaveBeenCalled();
  });

  it('remove só sessões expiradas ou encerradas além da retenção, com parâmetro', async () => {
    const cliente = { query: jest.fn().mockResolvedValue({ rowCount: 3 }) } as unknown as ClientBase;
    await expect(limparSessoes(cliente, 24)).resolves.toBe(3);
    const [sql, parametros] = (cliente.query as jest.Mock).mock.calls[0];
    expect(sql).toMatch(/DELETE FROM sessao/);
    expect(sql).toMatch(/expira_em < now\(\)/);
    expect(sql).toMatch(/encerrada_em < now\(\)/);
    expect(parametros).toEqual([24]);
  });
});
