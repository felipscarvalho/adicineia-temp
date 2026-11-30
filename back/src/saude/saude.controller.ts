import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { Publica } from '../auth/decoradores';
import { DatabaseService } from '../database/database.service';

export interface EstadoSaude {
  status: 'ok' | 'indisponivel';
  banco: 'disponivel' | 'indisponivel';
  instante: string;
}

/**
 * Verificação de disponibilidade da API e do banco (P3, seção 11 e L03): HTTP 200 com o banco
 * respondendo e HTTP 503 quando `SELECT 1` falha, para que orquestrador e CI detectem a queda.
 */
@Publica()
@Controller('saude')
export class SaudeController {
  constructor(private readonly banco: DatabaseService) {}

  @Get()
  async verificar(@Res({ passthrough: true }) resposta: Response): Promise<EstadoSaude> {
    const instante = new Date().toISOString();
    try {
      await this.banco.consultar('SELECT 1');
      return { status: 'ok', banco: 'disponivel', instante };
    } catch {
      resposta.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { status: 'indisponivel', banco: 'indisponivel', instante };
    }
  }
}
