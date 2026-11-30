/*
 * CTN006 (RNF006) — ensaio em branch: o operador COMECA_COM, acrescentado só ao registro de
 * operadores, aparece no catálogo, é aceito na configuração de regras e executado na simulação.
 */
import { PapelUsuario } from "../../back/src/auth/papel-usuario";
import {
  ClienteApi,
  ContextoTeste,
  criarAplicacao,
  criarContas,
} from "./suporte/aplicacao";
import { simularEAguardar } from "./suporte/cenarios";
import { importarCsv } from "./suporte/datasets";
import { criarConjunto, criarRegra } from "./suporte/regras";

describe("CTN006 — operador acrescentado pelo registro", () => {
  let contexto: ContextoTeste;
  let analista: ClienteApi;

  beforeAll(async () => {
    contexto = await criarAplicacao();
    await criarContas(contexto);
    analista = await ClienteApi.autenticado(
      contexto.app,
      PapelUsuario.ANALISTA,
    );
  });

  afterAll(() => contexto.encerrar());

  it("publica o operador no catálogo usado pela interface", async () => {
    const catalogo = await analista.get("/api/catalogo");
    expect(catalogo.body.operadores).toContainEqual(
      expect.objectContaining({ codigo: "COMECA_COM", tipos: ["TEXTO"] }),
    );
  });

  it("valida e simula uma regra com o novo operador", async () => {
    const importado = await importarCsv(
      analista,
      "id,cid\n1,J18.9\n2,I10\n3,\n4,J45\n",
      { nome: "CIDs respiratórios" },
    );
    expect(importado.status).toBe(201);
    const regraId = await criarRegra(analista, "CID do capítulo J", {
      dimensao: "VALIDADE",
      combinador: "E",
      condicoes: [
        { coluna: "cid", tipo: "TEXTO", operador: "COMECA_COM", valor: "J" },
      ],
    });
    const conjuntoId = await criarConjunto(analista, "Capítulo J", [regraId]);
    await analista.put(
      `/api/conjuntos/${conjuntoId}/datasets/${importado.body.id}`,
    );
    const { simulacao } = await simularEAguardar(
      analista,
      importado.body.versaoAtual.id,
      conjuntoId,
    );
    expect(simulacao.status).toBe("CONCLUIDA");
    expect(simulacao.resultados[0].linhasVioladas).toEqual([2, 3]);
  });

  it("rejeita o operador em coluna de tipo não previsto", async () => {
    const resposta = await analista.post("/api/regras").send({
      nome: "Uso indevido",
      configuracao: {
        dimensao: "VALIDADE",
        combinador: "E",
        condicoes: [
          {
            coluna: "idade",
            tipo: "DECIMAL",
            operador: "COMECA_COM",
            valor: "1",
          },
        ],
      },
    });
    expect(resposta.status).toBe(422);
  });
});
