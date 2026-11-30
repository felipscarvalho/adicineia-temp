# Ensaio de compatibilidade de interface e saídas (CTN007, RNF007, BK05)

Executado em 30/11/2026 com `npm run test:e2e` e `sh e2e/conferir_saidas.sh` (em `front/`), contra a
API compilada e o PostgreSQL 16 de homologação.

## Versões

| Item | Versão |
|------|--------|
| Chromium | 143.0 (Playwright 1.57, build 1200) |
| Firefox | 144.0.2 (Playwright 1.57, build 1497) |
| Resolução | 1366 × 768 nos dois navegadores |
| Leitor de planilha | LibreOffice Calc 7.4.7.2 (Debian 12, em contêiner) |
| Leitor de PDF | pdftotext (poppler) 26.x |

## Fluxo nos dois navegadores

O mesmo roteiro (`e2e/fluxo_completo.spec.ts`) percorre T00–T07 com os três perfis:

1. Importação do CSV.
2. Uma regra de cada dimensão.
3. Conjunto associado ao dataset.
4. Simulação conferida com o gabarito.
5. Confirmação do tratamento.
6. Diagnóstico com exportação em XLSX e PDF.
7. Extrato de auditoria em PDF.
8. Logout.

| Navegador | Resultado |
|-----------|-----------|
| Chromium | Aprovado (23 s) |
| Firefox | Aprovado (27 s) |

Antes de cada clique, o Playwright exige que o controle esteja visível, estável, habilitado e sem
outro elemento por cima. Por isso, a aprovação também indica que os controles usados no fluxo não
ficam cortados nem sobrepostos em 1366 × 768. Rolagem interna em tabelas é permitida pela RNF007.

## Saídas abertas em leitores desktop

| Arquivo | Leitor | Conferido | Chromium | Firefox |
|---------|--------|-----------|----------|---------|
| `diagnostico.xlsx` | LibreOffice Calc | Duas abas abrem; unicidade 91,67 (22/24), completude 87,50 (21/24), validade 87,50 (21/24), cobertura completa, versão 1, regras | 6/6 | 6/6 |
| `diagnostico.pdf` | pdftotext | Os três percentuais e a versão avaliada | 4/4 | 4/4 |
| `extrato-auditoria.pdf` | pdftotext | Operação, versões v1 → v2, linhas removidas | 4/4 | 4/4 |

Os valores são os mesmos da tela e do gabarito `atendimentos.gabarito.json`. A tela usa a vírgula
decimal (91,67%) e os arquivos exportados usam o ponto (91.67), sem diferença de valor. As células do
XLSX chegaram ao LibreOffice como valores, sem fórmulas, como exige a RNF005.

## Achado: Checkbox do React Aria no Firefox automatizado

No Firefox do Playwright, clicar com o mouse no Checkbox de confirmação do tratamento (componente
base do Untitled UI, sobre `react-aria-components`) não marca a caixa, e o botão "Aplicar
tratamento" continua desabilitado. O teclado (Tab até a caixa e Espaço) marca normalmente.

O defeito foi reproduzido numa página isolada:

| Elemento | Clique do mouse | Teclado |
|----------|-----------------|---------|
| Checkbox do Untitled UI | não marca | marca |
| `Checkbox` puro do `react-aria-components` (1.5.0, 1.21.1 e 1.22.1) | não marca | marca |
| `<input type="checkbox">` nativo | marca | marca |

Como o comportamento aparece até numa versão da biblioteca de 2024, a hipótese mais provável é uma
particularidade do Firefox controlado pelo Playwright, e não um defeito novo. Por isso, no Firefox o
roteiro marca a confirmação pelo teclado e confere que ela ficou marcada. O Chromium continua usando
o clique no texto.

## Pendências desta verificação

| Item | Motivo |
|------|--------|
| Clique do mouse na confirmação do tratamento num Firefox instalado (fora do Playwright) | Confirma se o achado acima afeta usuários reais. Se afetar, a correção exige alterar o Checkbox base, que está congelado e precisa de autorização |
| Abertura do XLSX no Microsoft Excel | Não há Excel no ambiente; o LibreOffice Calc atende ao critério "Excel ou LibreOffice" do CTN007 |
| Inspeção visual das telas em 1366 × 768 pela equipe | Complementa a verificação automática de controles cortados ou sobrepostos; faz parte do walkthrough do CTN004 |
