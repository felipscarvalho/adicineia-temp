# Ensaio CTN006 — extensão do catálogo por operador (RNF006)

Atende ao L05 e ao BK06 do P3: acrescentar um operador de validação alterando só o módulo de regras
e seu registro, e executar a regressão CT001–CT007.

| Item | Registro |
|------|----------|
| Branch | `ensaio/ctn006-operador`, integrada à `main` no merge `5828b05` (30/11/2026) |
| Commit do ensaio | `55db788` |
| Base | `ed82ae3` (main em 30/11/2026) |
| Operador | `COMECA_COM` ("começa com"), só para colunas de texto, com uma constante |
| Ambiente | Linux x86_64, Node.js 24.13, PostgreSQL 16 (contêiner de homologação), Chromium 143 do Playwright |

## Arquivos alterados

| Arquivo | Natureza |
|---------|----------|
| `back/src/rules/motor/registro-operadores.ts` | Código de produção: única mudança, 10 linhas no registro |
| `back/src/rules/motor/registro-operadores.spec.ts` | Teste: lista exata do catálogo e casos do novo operador |
| `back/src/rules/catalogo.spec.ts` | Teste: lista exata publicada em `GET /api/catalogo` |
| `tests/integracao/ctn006-extensao-operador.e2e-spec.ts` | Teste: catálogo, validação (422 em tipo indevido) e simulação pela API |

Nenhum arquivo de autenticação, importação, simulação, tratamento, auditoria, diagnóstico, banco ou
interface foi alterado. A tela T03 recebe o operador pelo catálogo do backend, sem mudança no front.

## Resultado da regressão

| Verificação | Resultado |
|-------------|-----------|
| Lint e tipos do back | Sem erros |
| Testes unitários do back (`npm run test:cov`) | 371/371, com a cobertura mínima atendida |
| Integração (`npm run test:integracao`), incluindo CT001–CT007 | 16 arquivos, 112/112 |
| Testes do front (`npx vitest run`) | 107/107 |
| Ponta a ponta pela interface (`npm run test:e2e`) | 1/1 |

Na primeira execução, o teste que fixa o catálogo da P1, seção 8.3, falhou ao encontrar o operador
novo. É o comportamento esperado: o catálogo é fechado, e incluir um operador exige atualizar esse
teste de forma consciente. Depois da atualização, toda a regressão passou.

## Conclusão

O ponto de extensão do ADR-002 se confirma: um operador novo exige mudar o registro e os testes do
próprio módulo de regras, sem tocar nos demais módulos nem nos contratos de saída.

Por decisão da equipe, a branch foi integrada à `main`. Com isso, o catálogo publicado passa a ter o
operador `COMECA_COM` ("começa com", só para texto) além dos operadores da P1, seção 8.3. Essa
ampliação precisa ser registrada como mudança de requisito no P4, ou revertida com
`git revert -m 1 5828b05` se a equipe preferir manter o catálogo da P1 sem acréscimos. Depois do
merge, a `main` passou em toda a verificação: 376 testes unitários, 112 de integração e 107 do front.
