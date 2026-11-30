/*
 * L01/BK08 (P3) — limpeza de sessões: remove expiradas e encerradas além da retenção e preserva as
 * válidas, que continuam autenticando.
 */
import { Client } from "pg";
import { limparSessoes } from "../../back/src/cli/limpar-sessoes";
import { PapelUsuario } from "../../back/src/auth/papel-usuario";
import {
  ClienteApi,
  ContextoTeste,
  criarAplicacao,
  criarContas,
  EMAILS,
  SENHA_PADRAO,
} from "./suporte/aplicacao";

describe("L01 — limpeza de sessões expiradas ou encerradas", () => {
  let contexto: ContextoTeste;

  beforeAll(async () => {
    contexto = await criarAplicacao();
    await criarContas(contexto);
  });

  afterAll(() => contexto.encerrar());

  it("remove sessões vencidas e encerradas e mantém a sessão ativa válida", async () => {
    const ativa = new ClienteApi(contexto.app);
    await ativa.entrar(EMAILS[PapelUsuario.ANALISTA], SENHA_PADRAO);
    const expirada = new ClienteApi(contexto.app);
    await expirada.entrar(EMAILS[PapelUsuario.GESTOR], SENHA_PADRAO);
    const encerrada = new ClienteApi(contexto.app);
    await encerrada.entrar(EMAILS[PapelUsuario.EQUIPE_TECNICA], SENHA_PADRAO);
    await encerrada.post("/api/auth/sair");

    const [{ id: gestorId }] = await contexto.banco.consultar<{ id: string }>(
      "SELECT id FROM usuario WHERE email = $1",
      [EMAILS[PapelUsuario.GESTOR]],
    );
    await contexto.banco.consultar(
      "UPDATE sessao SET expira_em = now() - interval '2 days' WHERE usuario_id = $1",
      [gestorId],
    );
    await contexto.banco.consultar(
      "UPDATE sessao SET encerrada_em = now() - interval '2 days' WHERE encerrada_em IS NOT NULL",
    );

    const cliente = new Client({
      connectionString: process.env.TEST_DATABASE_URL,
    });
    await cliente.connect();
    try {
      expect(await limparSessoes(cliente, 24)).toBe(2);
      expect(await limparSessoes(cliente, 24)).toBe(0);
    } finally {
      await cliente.end();
    }

    const restantes = await contexto.banco.consultar<{ total: string }>(
      "SELECT count(*) AS total FROM sessao",
    );
    expect(Number(restantes[0].total)).toBe(1);
    expect((await ativa.get("/api/auth/sessao")).status).toBe(200);
  });
});
