import { StreamableFile } from '@nestjs/common';
import { AuditoriaController } from './auditoria.controller';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaController (UC-06)', () => {
  const servico = {
    listarDatasetsAuditados: jest.fn().mockResolvedValue([]),
    listarExtratos: jest.fn().mockResolvedValue([]),
    obterExtrato: jest.fn().mockResolvedValue({ id: 'e1' }),
    exportarPdf: jest
      .fn()
      .mockResolvedValue({ conteudo: Buffer.from('%PDF-1.7'), nomeArquivo: 'extrato-auditoria-e1.pdf' }),
  };
  const controller = new AuditoriaController(servico as unknown as AuditoriaService);

  it('consulta datasets auditados, extratos por dataset e o extrato paginado', async () => {
    await controller.datasets();
    await controller.listar({ datasetId: 'd1' });
    await controller.obter('e1', { pagina: 2, tamanho: 25 } as never);
    expect(servico.listarExtratos).toHaveBeenCalledWith('d1');
    expect(servico.obterExtrato).toHaveBeenCalledWith('e1', 2, 25);
  });

  it('exporta o PDF como anexo com tipo e tamanho', async () => {
    const arquivo = await controller.exportarPdf('e1');
    expect(arquivo).toBeInstanceOf(StreamableFile);
    const cabecalhos = arquivo.getHeaders();
    expect(cabecalhos.type).toBe('application/pdf');
    expect(cabecalhos.disposition).toBe('attachment; filename="extrato-auditoria-e1.pdf"');
    expect(cabecalhos.length).toBe(8);
  });

  it('não expõe rotas de edição ou remoção de extratos', () => {
    const metodos = Object.getOwnPropertyNames(AuditoriaController.prototype);
    expect(metodos.sort()).toEqual(['constructor', 'datasets', 'exportarPdf', 'listar', 'obter']);
  });
});
