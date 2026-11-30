import { contextoRequisicao } from './contexto-requisicao';
import { LoggerAplicacao } from './logger-aplicacao';
import { identificadorRequisicao } from './middleware-requisicao';

describe('observabilidade (P3, DA10)', () => {
  describe('identificadorRequisicao', () => {
    it('reaproveita o identificador válido repassado pelo nginx', () => {
      expect(identificadorRequisicao('3f2a9c1d7e4b5a60')).toBe('3f2a9c1d7e4b5a60');
    });

    it('gera um UUID quando o cabeçalho falta ou traz caracteres inválidos', () => {
      const uuid = /^[0-9a-f-]{36}$/;
      expect(identificadorRequisicao(undefined)).toMatch(uuid);
      expect(identificadorRequisicao('abc\n{"nivel":"falso"}')).toMatch(uuid);
      expect(identificadorRequisicao('curto')).toMatch(uuid);
    });
  });

  describe('LoggerAplicacao em JSON', () => {
    function capturar(): { linhas: string[]; logger: LoggerAplicacao } {
      const linhas: string[] = [];
      return { linhas, logger: new LoggerAplicacao('json', (linha) => linhas.push(linha)) };
    }

    it('emite uma linha JSON com nível, contexto e o identificador da requisição em andamento', () => {
      const { linhas, logger } = capturar();
      contextoRequisicao.run({ requisicaoId: 'req-12345678' }, () => logger.warn('aviso', 'Teste'));
      expect(linhas).toHaveLength(1);
      expect(linhas[0].endsWith('\n')).toBe(true);
      expect(JSON.parse(linhas[0])).toMatchObject({
        nivel: 'warn',
        contexto: 'Teste',
        mensagem: 'aviso',
        requisicaoId: 'req-12345678',
      });
    });

    it('mescla os campos de um evento estruturado e omite o identificador fora de requisição', () => {
      const { linhas, logger } = capturar();
      logger.log({ evento: 'requisicao', status: 200 }, 'HTTP');
      const evento = JSON.parse(linhas[0]);
      expect(evento).toMatchObject({ nivel: 'log', contexto: 'HTTP', evento: 'requisicao', status: 200 });
      expect(evento.requisicaoId).toBeUndefined();
    });

    it('distingue pilha de contexto nos erros', () => {
      const { linhas, logger } = capturar();
      logger.error('falhou', 'Erro: x\n    at f (a.ts:1:1)', 'Erros');
      logger.error('sem pilha', 'Erros');
      expect(JSON.parse(linhas[0])).toMatchObject({
        contexto: 'Erros',
        pilha: expect.stringContaining('at f'),
      });
      expect(JSON.parse(linhas[1])).toMatchObject({ contexto: 'Erros', mensagem: 'sem pilha' });
      expect(JSON.parse(linhas[1]).pilha).toBeUndefined();
    });

    it('não registra mensagens de depuração', () => {
      const { linhas, logger } = capturar();
      logger.debug();
      logger.verbose();
      expect(linhas).toHaveLength(0);
    });
  });
});
