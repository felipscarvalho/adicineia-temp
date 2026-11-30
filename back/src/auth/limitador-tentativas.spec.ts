import { HttpStatus } from '@nestjs/common';
import { carregarConfiguracao } from '../config/configuracao';
import { LimitadorTentativas, MuitasTentativasException } from './limitador-tentativas';

describe('LimitadorTentativas (P3, L06/BK09)', () => {
  let agora: number;
  const configuracao = carregarConfiguracao({
    DATABASE_URL: 'postgres://u:s@localhost/db',
    LOGIN_MAX_FALHAS_CONTA: '3',
    LOGIN_MAX_FALHAS_IP: '5',
    LOGIN_JANELA_MINUTOS: '15',
    LOGIN_BLOQUEIO_MINUTOS: '10',
  });
  const criar = () => new LimitadorTentativas(configuracao, () => agora);

  beforeEach(() => {
    agora = Date.UTC(2026, 10, 30, 12, 0, 0);
  });

  function falhar(limitador: LimitadorTentativas, vezes: number, email = 'a@x.local', ip = '10.0.0.1') {
    for (let i = 0; i < vezes; i++) {
      limitador.registrarFalha(email, ip);
    }
  }

  it('permite tentativas abaixo do limite da conta', () => {
    const limitador = criar();
    falhar(limitador, 2);
    expect(() => limitador.verificar('a@x.local', '10.0.0.1')).not.toThrow();
  });

  it('bloqueia a conta com HTTP 429 ao atingir o limite, mesmo vinda de outro IP', () => {
    const limitador = criar();
    falhar(limitador, 3);
    let erro: unknown;
    try {
      limitador.verificar('A@X.local ', '10.9.9.9');
    } catch (e) {
      erro = e;
    }
    expect(erro).toBeInstanceOf(MuitasTentativasException);
    expect((erro as MuitasTentativasException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect((erro as MuitasTentativasException).segundosRestantes).toBe(600);
  });

  it('libera a conta quando o bloqueio expira', () => {
    const limitador = criar();
    falhar(limitador, 3);
    agora += 10 * 60_000;
    expect(() => limitador.verificar('a@x.local', '10.0.0.1')).not.toThrow();
  });

  it('não acumula falhas fora da janela deslizante', () => {
    const limitador = criar();
    falhar(limitador, 2);
    agora += 16 * 60_000;
    falhar(limitador, 2);
    expect(() => limitador.verificar('a@x.local', '10.0.0.1')).not.toThrow();
  });

  it('bloqueia o IP que tenta várias contas diferentes', () => {
    const limitador = criar();
    for (let i = 0; i < 5; i++) {
      limitador.registrarFalha(`conta${i}@x.local`, '10.0.0.7');
    }
    expect(() => limitador.verificar('outra@x.local', '10.0.0.7')).toThrow(MuitasTentativasException);
    expect(() => limitador.verificar('outra@x.local', '10.0.0.8')).not.toThrow();
  });

  it('não afeta outra conta nem outro IP (sem bloqueio indevido)', () => {
    const limitador = criar();
    falhar(limitador, 3, 'alvo@x.local', '10.0.0.1');
    expect(() => limitador.verificar('legitimo@x.local', '10.0.0.2')).not.toThrow();
  });

  it('zera as falhas da conta após uma entrada bem-sucedida', () => {
    const limitador = criar();
    falhar(limitador, 2);
    limitador.registrarSucesso('a@x.local', '10.0.0.1');
    falhar(limitador, 2);
    expect(() => limitador.verificar('a@x.local', '10.0.0.1')).not.toThrow();
  });
});
