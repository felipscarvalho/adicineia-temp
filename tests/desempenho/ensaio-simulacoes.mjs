/*
 * Ensaio de desempenho e capacidade do pool de simulações (P3, BK03/L08/DA01).
 *
 * Pela API real: importa um CSV sintético no limite de registros da P1 (100.000), cria uma regra de
 * cada dimensão (com ações de tratamento), associa o conjunto e dispara rodadas de simulações
 * simultâneas. Para cada simulação registra a duração desde o aceite (inclui a espera na fila) e o
 * status final; durante cada rodada amostra CPU e memória do contêiner da API.
 *
 * Uso (pilha de produção local, ver docs/ensaio-desempenho.md):
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 node tests/desempenho/ensaio-simulacoes.mjs \
 *     --url=https://127.0.0.1:8443 --email=analista@dataqualisus.local --senha=... \
 *     --rodadas=1,2,4,8 --registros=100000 --conteiner=dataqualisus-back-1
 */
import { spawn } from 'node:child_process';

const argumentos = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [chave, ...valor] = a.replace(/^--/, '').split('=');
    return [chave, valor.join('=')];
  }),
);
const URL_BASE = argumentos.url ?? 'https://127.0.0.1:8443';
const RODADAS = (argumentos.rodadas ?? '1,2,4,8').split(',').map(Number);
const REGISTROS = Number(argumentos.registros ?? 100_000);
const CONTEINER = argumentos.conteiner;
/** Caracteres extras por linha para aproximar o arquivo do limite de 10.000.000 bytes. */
const PREENCHIMENTO = Number(argumentos.preenchimento ?? 0);

let cookie = '';
let csrf = '';

async function chamar(metodo, caminho, corpo, cabecalhos = {}) {
  const resposta = await fetch(`${URL_BASE}${caminho}`, {
    method: metodo,
    headers: { Cookie: cookie, 'X-CSRF-Token': csrf, ...cabecalhos },
    body: corpo,
  });
  const texto = await resposta.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!resposta.ok) {
    throw new Error(`${metodo} ${caminho}: ${resposta.status} ${texto.slice(0, 300)}`);
  }
  return { resposta, dados };
}

const json = (metodo, caminho, corpo) =>
  chamar(metodo, caminho, JSON.stringify(corpo), { 'Content-Type': 'application/json' });

/** CSV sintético: ~5% de idades fora da faixa, ~5% de sexo ausente, ~2% de ids repetidos. */
function gerarCsv(registros) {
  const linhas = ['id;data;sexo;idade;municipio;observacao'];
  for (let i = 1; i <= registros; i++) {
    const id = i % 50 === 0 ? `P${i - 1}` : `P${i}`;
    const sexo = i % 20 === 0 ? '' : i % 2 ? 'F' : 'M';
    const idade = i % 21 === 0 ? '130' : String(i % 100);
    const extra = PREENCHIMENTO ? ` ${'x'.repeat(PREENCHIMENTO)}` : '';
    linhas.push(`${id};2025-0${(i % 9) + 1}-1${i % 9};${sexo};${idade};Municipio ${i % 75};  registro ${i}${extra}  `);
  }
  return Buffer.from(`${linhas.join('\n')}\n`);
}

/** Lê o fluxo contínuo do docker stats (uma amostra por segundo) enquanto a rodada acontece. */
function iniciarMedicao(conteiner) {
  const amostras = [];
  if (!conteiner) return { amostras, parar: () => undefined };
  const processo = spawn('docker', ['stats', '--format', '{{.CPUPerc}};{{.MemUsage}}', conteiner]);
  processo.stdout.on('data', (bloco) => {
    // eslint-disable-next-line no-control-regex
    for (const linha of bloco.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, '\n').split('\n')) {
      const [cpu, memoria] = linha.trim().split(';');
      if (!memoria) continue;
      const usada = memoria.split('/')[0];
      const valor = parseFloat(usada);
      const mib = /GiB/.test(usada) ? valor * 1024 : /KiB/.test(usada) ? valor / 1024 : valor;
      if (Number.isFinite(valor)) amostras.push({ cpu: parseFloat(cpu), memoriaMiB: mib });
    }
  });
  return { amostras, parar: () => processo.kill() };
}

async function rodada(concorrentes, versaoId, conjuntoId) {
  const { amostras, parar } = iniciarMedicao(CONTEINER);
  // Espera a primeira amostra para registrar o consumo em repouso antes do disparo.
  await new Promise((r) => setTimeout(r, CONTEINER ? 2500 : 0));
  const repouso = amostras.at(-1)?.memoriaMiB ?? null;
  const inicio = Date.now();
  const aceites = await Promise.all(
    Array.from({ length: concorrentes }, () => json('POST', '/api/simulacoes', { versaoId, conjuntoId })),
  );
  const finais = await Promise.all(
    aceites.map(async ({ dados }) => {
      for (;;) {
        const { dados: atual } = await chamar('GET', `/api/simulacoes/${dados.id}`);
        if (atual.status !== 'EM_EXECUCAO') return atual;
        await new Promise((r) => setTimeout(r, 250));
      }
    }),
  );
  const paredeMs = Date.now() - inicio;
  await new Promise((r) => setTimeout(r, CONTEINER ? 1500 : 0));
  parar();
  const duracoes = finais.map((s) => new Date(s.concluidaEm).getTime() - new Date(s.aceitaEm).getTime());
  return {
    concorrentes,
    paredeMs,
    memoriaRepousoMiB: repouso,
    duracoesMs: duracoes.sort((a, b) => a - b),
    status: finais.reduce((acc, s) => ({ ...acc, [s.status]: (acc[s.status] ?? 0) + 1 }), {}),
    cpuMaxima: amostras.length ? Math.max(...amostras.map((a) => a.cpu)) : null,
    memoriaMaximaMiB: amostras.length ? Math.max(...amostras.map((a) => a.memoriaMiB)) : null,
  };
}

async function principal() {
  const entrada = await fetch(`${URL_BASE}/api/auth/entrar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: argumentos.email, senha: argumentos.senha }),
  });
  if (!entrada.ok) throw new Error(`Login falhou: ${entrada.status}`);
  cookie = entrada.headers.getSetCookie()[0].split(';')[0];
  csrf = (await entrada.json()).csrfToken;

  const csv = gerarCsv(REGISTROS);
  const formulario = new FormData();
  formulario.set('nome', `Ensaio de desempenho ${REGISTROS}`);
  formulario.set('separador', 'PONTO_E_VIRGULA');
  formulario.set('arquivo', new Blob([csv], { type: 'text/csv' }), 'ensaio.csv');
  const inicioImportacao = Date.now();
  const { dados: dataset } = await chamar('POST', '/api/datasets', formulario);
  const importacaoMs = Date.now() - inicioImportacao;

  const regras = [
    { nome: 'Ensaio: id sem repetição', configuracao: { dimensao: 'UNICIDADE', colunas: [{ nome: 'id', tipo: 'TEXTO' }], acao: { tipo: 'REMOVER_REPETICOES' } } },
    {
      nome: 'Ensaio: sexo informado',
      configuracao: {
        dimensao: 'COMPLETUDE',
        colunas: [{ nome: 'sexo', tipo: 'TEXTO' }],
        acao: { tipo: 'PREENCHER_VAZIO', coluna: 'sexo', valor: 'NAO_INFORMADO' },
      },
    },
    {
      nome: 'Ensaio: idade de 0 a 120',
      configuracao: {
        dimensao: 'VALIDADE',
        combinador: 'E',
        condicoes: [
          { coluna: 'idade', tipo: 'DECIMAL', operador: 'MAIOR_IGUAL', valor: '0' },
          { coluna: 'idade', tipo: 'DECIMAL', operador: 'MENOR_IGUAL', valor: '120' },
        ],
      },
    },
    {
      nome: 'Ensaio: observação sem espaços nas pontas',
      configuracao: {
        dimensao: 'VALIDADE',
        combinador: 'E',
        condicoes: [{ coluna: 'observacao', tipo: 'TEXTO', operador: 'NAO_VAZIO' }],
        acao: { tipo: 'APARAR_ESPACOS', coluna: 'observacao' },
      },
    },
  ];
  const ids = [];
  for (const regra of regras) {
    ids.push((await json('POST', '/api/regras', regra)).dados.id);
  }
  const { dados: conjunto } = await json('POST', '/api/conjuntos', { nome: `Ensaio ${Date.now()}`, regras: ids });
  await chamar('PUT', `/api/conjuntos/${conjunto.id}/datasets/${dataset.id}`);

  const resultados = [];
  for (const concorrentes of RODADAS) {
    resultados.push(await rodada(concorrentes, dataset.versaoAtual.id, conjunto.id));
  }
  console.log(
    JSON.stringify(
      { registros: REGISTROS, bytes: csv.length, importacaoMs, rodadas: resultados, instante: new Date().toISOString() },
      null,
      2,
    ),
  );
}

principal().catch((erro) => {
  console.error(erro.message);
  process.exit(1);
});
