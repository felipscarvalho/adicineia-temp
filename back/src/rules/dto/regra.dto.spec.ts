import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AtualizarConjuntoDto, CriarConjuntoDto, CriarRegraDto } from './regra.dto';

async function erros<T extends object>(classe: new () => T, dados: object): Promise<string[]> {
  const resultado = await validate(plainToInstance(classe, dados));
  return resultado.flatMap((e) => Object.values(e.constraints ?? {}));
}

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';

describe('DTOs de regras e conjuntos (RF002)', () => {
  it('apara o nome e exige nome não vazio e configuração em objeto', async () => {
    const dto = plainToInstance(CriarRegraDto, { nome: '  Sexo informado  ', configuracao: {} });
    expect(dto.nome).toBe('Sexo informado');
    expect(await erros(CriarRegraDto, { nome: '   ', configuracao: {} })).toContain(
      'Informe o nome da regra.',
    );
    expect(await erros(CriarRegraDto, { nome: 'x', configuracao: 'SELECT 1' })).toContain(
      'Informe a configuração da regra.',
    );
  });

  it('aceita conjunto com regras distintas em UUID', async () => {
    expect(await erros(CriarConjuntoDto, { nome: 'Conjunto', regras: [UUID_A, UUID_B] })).toEqual([]);
  });

  it('rejeita regra repetida, identificador inválido e mais de 100 regras', async () => {
    expect(await erros(CriarConjuntoDto, { nome: 'C', regras: [UUID_A, UUID_A] })).toContain(
      'A mesma regra foi incluída mais de uma vez.',
    );
    expect(
      (await erros(CriarConjuntoDto, { nome: 'C', regras: ['1; DROP TABLE regra'] })).length,
    ).toBeGreaterThan(0);
    const muitas = Array.from(
      { length: 101 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    expect((await erros(CriarConjuntoDto, { nome: 'C', regras: muitas })).length).toBeGreaterThan(0);
  });

  it('permite atualização parcial do conjunto', async () => {
    expect(await erros(AtualizarConjuntoDto, {})).toEqual([]);
    expect(await erros(AtualizarConjuntoDto, { regras: [UUID_B] })).toEqual([]);
  });
});
