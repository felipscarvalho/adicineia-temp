/*
 * Disponibilidade e correlação (P3, L03/DA10/BK07): GET /api/saude devolve 200 com o banco no ar e
 * 503 quando o banco está inacessível; toda resposta traz X-Request-Id.
 */
import request from "supertest";
import { ContextoTeste, criarAplicacao } from "./suporte/aplicacao";

describe("GET /api/saude", () => {
  describe("com o banco disponível", () => {
    let contexto: ContextoTeste;

    beforeAll(async () => {
      contexto = await criarAplicacao();
    });

    afterAll(() => contexto.encerrar());

    it("responde 200 e gera o identificador da requisição", async () => {
      const resposta = await request(contexto.app.getHttpServer()).get(
        "/api/saude",
      );
      expect(resposta.status).toBe(200);
      expect(resposta.body).toMatchObject({
        status: "ok",
        banco: "disponivel",
      });
      expect(resposta.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    });

    it("reaproveita o X-Request-Id repassado pelo proxy", async () => {
      const resposta = await request(contexto.app.getHttpServer())
        .get("/api/saude")
        .set("X-Request-Id", "nginx-0123456789abcdef");
      expect(resposta.headers["x-request-id"]).toBe("nginx-0123456789abcdef");
    });
  });

  describe("quando o banco cai depois da subida da API", () => {
    let contexto: ContextoTeste;

    beforeAll(async () => {
      contexto = await criarAplicacao();
    });

    afterAll(async () => {
      jest.restoreAllMocks();
      await contexto.encerrar();
    });

    it("responde 503 enquanto o banco recusa conexões e 200 quando ele volta", async () => {
      // A API exige o banco para subir; a queda relevante para o orquestrador é a posterior.
      const consulta = jest
        .spyOn(contexto.banco.pool, "query")
        .mockRejectedValue(
          Object.assign(new Error("connect ECONNREFUSED"), {
            code: "ECONNREFUSED",
          }) as never,
        );
      const fora = await request(contexto.app.getHttpServer()).get(
        "/api/saude",
      );
      expect(fora.status).toBe(503);
      expect(fora.body).toMatchObject({
        status: "indisponivel",
        banco: "indisponivel",
      });
      consulta.mockRestore();
      const deVolta = await request(contexto.app.getHttpServer()).get(
        "/api/saude",
      );
      expect(deVolta.status).toBe(200);
    });
  });
});
