# Medições de qualidade do backend (BK14, DA07, DA08)

Comando: `cd back && npm run qualidade` (complexidade ciclomática pela regra `complexity` do ESLint e
duplicação pelo jscpd, sem os arquivos de teste) e `npm run test:cov` (cobertura dos testes
unitários). O comando falha se alguma função passar de complexidade 15 ou se a duplicação passar de
3%. Esses limites são a proposta inicial e podem ser revistos pela equipe.

## Linha de base (início do P4) e resultado

| Indicador | Linha de base | Atual |
|-----------|---------------|-------|
| Cobertura unitária: linhas | 73,56% | 82,06% |
| Cobertura unitária: ramos | 57,44% | 65,41% |
| Cobertura unitária: funções | 62,10% | 77,67% |
| Cobertura unitária do módulo `rules` (linhas) | 76,9% | 93,5% |
| Cobertura unitária do módulo `audit` (linhas) | 47,9% | 100% |
| Complexidade ciclomática média por função | 2,01 | 1,99 |
| Complexidade máxima | 34 | 14 |
| Funções acima de 15 | 3 | 0 |
| Duplicação (blocos de 50+ tokens) | 0,55% (3 clones) | 0,38% (2 clones) |

## Pontos tratados

| Ponto | Antes | Tratamento |
|-------|-------|------------|
| Validação de cada condição em `validacao-configuracao.ts` | 34 | Separada em `validarCondicao` e `validarParametroCondicao`, com uma função por tipo de parâmetro (constante, lista, vocabulário) |
| `validarAcao` | 22 | Parâmetros `caixa` e `valor` validados em funções próprias |
| `prepararVocabulario` | 19 | Metadados e extração dos códigos em funções próprias |
| Conexão e encerramento repetidos nos comandos da CLI | clone de 12 linhas | `cli/execucao.ts` (`comCliente`, `executarComoPrincipal`) |

As mensagens de erro e a ordem das validações não mudaram; os testes unitários e de integração do
catálogo de regras seguem aprovados.

## Pontos restantes

| Ponto | Situação |
|-------|----------|
| `FiltroExcecoes.catch` (13), `validarConfiguracaoRegra` (12), `normalizarMetadados` (12), `carregarConfiguracao` (11) | Acima de 10, abaixo do limite; são sequências de verificações independentes |
| Clone em `dataset.service.ts` (13 linhas) | Leitura e validação do CSV repetida entre importação e nova versão |
| Clone em `dto/regra.dto.ts` (15 linhas) | Decoradores de validação de criação e atualização, declarativos por desenho |
