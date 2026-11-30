import { HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { SaudeController } from './saude.controller';

describe('SaudeController (P3, L03)', () => {
  function resposta(): Response & { codigo?: number } {
    const r = { status: jest.fn() } as unknown as Response & { codigo?: number };
    (r.status as jest.Mock).mockImplementation((codigo: number) => {
      r.codigo = codigo;
      return r;
    });
    return r;
  }

  it('responde ok com o banco disponível, sem alterar o status 200', async () => {
    const banco = {
      consultar: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as DatabaseService;
    const r = resposta();
    await expect(new SaudeController(banco).verificar(r)).resolves.toMatchObject({
      status: 'ok',
      banco: 'disponivel',
    });
    expect(r.status).not.toHaveBeenCalled();
  });

  it('responde 503 quando SELECT 1 falha', async () => {
    const banco = {
      consultar: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    } as unknown as DatabaseService;
    const r = resposta();
    await expect(new SaudeController(banco).verificar(r)).resolves.toMatchObject({
      status: 'indisponivel',
      banco: 'indisponivel',
    });
    expect(r.codigo).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
