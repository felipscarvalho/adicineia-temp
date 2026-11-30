/*
 * CTN003 (complemento) — limitação de tentativas de autenticação (P3, L06/BK09).
 */
import { PapelUsuario } from "../../back/src/auth/papel-usuario";
import {
  ClienteApi,
  ContextoTeste,
  criarAplicacao,
  criarContas,
  EMAILS,
  SENHA_PADRAO,
} from "./suporte/aplicacao";

const VARIAVEIS = {
  LOGIN_MAX_FALHAS_CONTA: "3",
  LOGIN_MAX_FALHAS_IP: "50",
  LOGIN_BLOQUEIO_MINUTOS: "15",
};

describe("CTN003 — limitação de tentativas de autenticação", () => {
  let contexto: ContextoTeste;

  beforeAll(async () => {
    contexto = await criarAplicacao(VARIAVEIS);
    await criarContas(contexto);
  });

  afterAll(async () => {
    await contexto.encerrar();
    for (const nome of Object.keys(VARIAVEIS)) {
      delete process.env[nome];
    }
  });

  it("responde 429 com Retry-After após o limite, mesmo com a senha correta", async () => {
    const email = EMAILS[PapelUsuario.GESTOR];
    for (let i = 0; i < 3; i++) {
      const falha = await new ClienteApi(contexto.app).entrar(
        email,
        "senha-errada",
      );
      expect(falha.status).toBe(401);
    }
    const bloqueada = await new ClienteApi(contexto.app).entrar(
      email,
      SENHA_PADRAO,
    );
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body.erro).toBe("MUITAS_TENTATIVAS");
    expect(Number(bloqueada.headers["retry-after"])).toBeGreaterThan(0);
    expect(bloqueada.headers["set-cookie"]).toBeUndefined();
  });

  it("não bloqueia outra conta legítima", async () => {
    const resposta = await new ClienteApi(contexto.app).entrar(
      EMAILS[PapelUsuario.ANALISTA],
      SENHA_PADRAO,
    );
    expect(resposta.status).toBe(200);
  });

  it("uma entrada correta antes do limite zera as falhas da conta", async () => {
    const email = EMAILS[PapelUsuario.EQUIPE_TECNICA];
    for (let i = 0; i < 2; i++) {
      await new ClienteApi(contexto.app).entrar(email, "senha-errada");
    }
    expect(
      (await new ClienteApi(contexto.app).entrar(email, SENHA_PADRAO)).status,
    ).toBe(200);
    for (let i = 0; i < 2; i++) {
      await new ClienteApi(contexto.app).entrar(email, "senha-errada");
    }
    expect(
      (await new ClienteApi(contexto.app).entrar(email, SENHA_PADRAO)).status,
    ).toBe(200);
  });
});
