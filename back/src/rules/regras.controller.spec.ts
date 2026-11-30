import { PapelUsuario, UsuarioAutenticado } from '../auth/papel-usuario';
import { ConjuntoService } from './conjunto.service';
import { RegraService } from './regra.service';
import { RegrasController } from './regras.controller';

describe('RegrasController (UC-02)', () => {
  const usuario: UsuarioAutenticado = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@x.local',
    papel: PapelUsuario.ANALISTA,
    sessaoId: 's1',
    csrfToken: 't',
  };
  const regras = {
    criar: jest.fn().mockResolvedValue({ id: 'r1' }),
    listar: jest.fn().mockResolvedValue([]),
    obter: jest.fn().mockResolvedValue({ id: 'r1' }),
    listarRevisoes: jest.fn().mockResolvedValue([]),
    atualizar: jest.fn().mockResolvedValue({ id: 'r1' }),
    excluir: jest.fn().mockResolvedValue({ id: 'r1' }),
  };
  const conjuntos = {
    criar: jest.fn().mockResolvedValue({ id: 'c1' }),
    listar: jest.fn().mockResolvedValue([]),
    obter: jest.fn().mockResolvedValue({ id: 'c1' }),
    listarRevisoes: jest.fn().mockResolvedValue([]),
    atualizar: jest.fn().mockResolvedValue({ id: 'c1' }),
    excluir: jest.fn().mockResolvedValue({ id: 'c1' }),
    associar: jest.fn().mockResolvedValue({ id: 'c1' }),
    desassociar: jest.fn().mockResolvedValue({ id: 'c1' }),
  };
  const controller = new RegrasController(
    regras as unknown as RegraService,
    conjuntos as unknown as ConjuntoService,
  );

  it('publica o catálogo da seção 8.3', () => {
    expect(controller.catalogo().limiteCondicoes).toBe(5);
  });

  it('repassa as operações de regra com o autor autenticado', async () => {
    const dto = { nome: 'R', configuracao: {} };
    await controller.criarRegra(dto, usuario);
    await controller.atualizarRegra('r1', { nome: 'R2' }, usuario);
    await controller.listarRegras();
    await controller.obterRegra('r1');
    await controller.revisoesRegra('r1');
    await controller.excluirRegra('r1');
    expect(regras.criar).toHaveBeenCalledWith(dto, 'u1');
    expect(regras.atualizar).toHaveBeenCalledWith('r1', { nome: 'R2' }, 'u1');
    expect(regras.obter).toHaveBeenCalledWith('r1');
    expect(regras.listarRevisoes).toHaveBeenCalledWith('r1');
    expect(regras.excluir).toHaveBeenCalledWith('r1');
  });

  it('repassa as operações de conjunto e de associação a datasets', async () => {
    await controller.criarConjunto({ nome: 'C', regras: [] }, usuario);
    await controller.atualizarConjunto('c1', { regras: [] }, usuario);
    await controller.listarConjuntos();
    await controller.obterConjunto('c1');
    await controller.revisoesConjunto('c1');
    await controller.excluirConjunto('c1');
    await controller.associar('c1', 'd1', usuario);
    await controller.desassociar('c1', 'd1');
    expect(conjuntos.criar).toHaveBeenCalledWith({ nome: 'C', regras: [] }, 'u1');
    expect(conjuntos.atualizar).toHaveBeenCalledWith('c1', { regras: [] }, 'u1');
    expect(conjuntos.associar).toHaveBeenCalledWith('c1', 'd1', 'u1');
    expect(conjuntos.desassociar).toHaveBeenCalledWith('c1', 'd1');
    expect(conjuntos.excluir).toHaveBeenCalledWith('c1');
  });
});
