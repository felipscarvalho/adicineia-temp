/*
 * Medição de qualidade estrutural do backend (P3, BK14/DA08): complexidade ciclomática por função
 * (regra complexity do ESLint) e duplicação de código (jscpd). Os testes ficam de fora.
 *
 * Uso: npm run qualidade [-- --limite-complexidade=10 --limite-duplicacao=3]
 * Sai com código 1 se alguma função passar do limite de complexidade ou a duplicação passar do limite.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ESLint } from 'eslint';

const argumento = (nome, padrao) => {
  const achado = process.argv.find((a) => a.startsWith(`--${nome}=`));
  return achado ? Number(achado.split('=')[1]) : padrao;
};
const limiteComplexidade = argumento('limite-complexidade', 15);
const limiteDuplicacao = argumento('limite-duplicacao', 3);
const raiz = path.resolve(import.meta.dirname, '..');

// Complexidade: com máximo 0, o ESLint informa a complexidade de todas as funções.
const eslint = new ESLint({
  cwd: raiz,
  overrideConfig: { rules: { complexity: ['warn', { max: 0 }] } },
  ignorePatterns: ['src/**/*.spec.ts', 'src/**/__testes__/**'],
});
const resultados = await eslint.lintFiles(['src/**/*.ts']);
const funcoes = [];
for (const arquivo of resultados) {
  for (const mensagem of arquivo.messages) {
    if (mensagem.ruleId !== 'complexity') continue;
    const valor = Number(/complexity of (\d+)/.exec(mensagem.message)?.[1]);
    const nome = /^(.*?) has a complexity/.exec(mensagem.message)?.[1] ?? 'função';
    funcoes.push({ arquivo: path.relative(raiz, arquivo.filePath), linha: mensagem.line, nome, valor });
  }
}
funcoes.sort((a, b) => b.valor - a.valor);
const soma = funcoes.reduce((total, f) => total + f.valor, 0);
const acima = funcoes.filter((f) => f.valor > limiteComplexidade);

// Duplicação: blocos de ao menos 50 tokens repetidos.
const saida = mkdtempSync(path.join(tmpdir(), 'jscpd-'));
execFileSync(
  path.join(raiz, 'node_modules', '.bin', 'jscpd'),
  ['src', '--min-tokens', '50', '--ignore', '**/*.spec.ts,**/__testes__/**', '--reporters', 'json', '--output', saida, '--silent'],
  { cwd: raiz, stdio: 'ignore' },
);
const relatorio = JSON.parse(readFileSync(path.join(saida, 'jscpd-report.json'), 'utf8'));
rmSync(saida, { recursive: true, force: true });
const total = relatorio.statistics.total;

console.log('Complexidade ciclomática (src, sem testes)');
console.log(`  funções: ${funcoes.length}; média: ${(soma / funcoes.length).toFixed(2)}; máxima: ${funcoes[0]?.valor ?? 0}`);
console.log(`  acima de 10: ${funcoes.filter((f) => f.valor > 10).length}; acima do limite (${limiteComplexidade}): ${acima.length}`);
for (const f of funcoes.slice(0, 5)) {
  console.log(`  ${String(f.valor).padStart(3)}  ${f.arquivo}:${f.linha}  ${f.nome}`);
}
console.log('Duplicação (jscpd, blocos de 50+ tokens)');
console.log(`  linhas duplicadas: ${total.duplicatedLines} de ${total.lines} (${total.percentage.toFixed(2)}%); clones: ${total.clones}`);
for (const clone of relatorio.duplicates) {
  console.log(`  ${clone.firstFile.name}:${clone.firstFile.start} <-> ${clone.secondFile.name}:${clone.secondFile.start} (${clone.lines} linhas)`);
}

const falhas = [];
if (acima.length) falhas.push(`${acima.length} função(ões) com complexidade acima de ${limiteComplexidade}`);
if (total.percentage > limiteDuplicacao) falhas.push(`duplicação acima de ${limiteDuplicacao}%`);
if (falhas.length) {
  console.error(`Limites excedidos: ${falhas.join('; ')}.`);
  process.exit(1);
}
